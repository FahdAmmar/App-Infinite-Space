import { describe, expect, it } from 'vitest'
import { MAX_OUTLINE_CARDS, parseOutline, planOutlinePaste } from './outline-import'

const TREE = ['- Launch plan', '  - Design', '    - Logo', '    - Palette', '  - Build', '- Risks'].join('\n')

describe('parseOutline', () => {
  it('reads nested bullets into depths', () => {
    const parsed = parseOutline(TREE)
    expect(parsed?.items.map((item) => [item.text, item.depth])).toEqual([
      ['Launch plan', 0],
      ['Design', 1],
      ['Logo', 2],
      ['Palette', 2],
      ['Build', 1],
      ['Risks', 0],
    ])
  })

  it('accepts tabs, numbered items and any consistent indentation', () => {
    const parsed = parseOutline('1. One\n\t1. Two\n\t\t- Three')
    expect(parsed?.items.map((item) => item.depth)).toEqual([0, 1, 2])
  })

  it('uses headings as levels and nests bullets under them', () => {
    const parsed = parseOutline('# Plan\n## Phase 1\n- Task A\n- Task B\n## Phase 2')
    expect(parsed?.items.map((item) => [item.text, item.depth])).toEqual([
      ['Plan', 0],
      ['Phase 1', 1],
      ['Task A', 2],
      ['Task B', 2],
      ['Phase 2', 1],
    ])
  })

  it('maps task markers to done and never skips a level', () => {
    const parsed = parseOutline('- [x] Ship\n      - [ ] Deep child\n- Next')
    expect(parsed?.items[0]?.done).toBe(true)
    expect(parsed?.items[1]).toMatchObject({ text: 'Deep child', depth: 1, done: false })
  })

  it('joins a wrapped line to the previous item', () => {
    const parsed = parseOutline('- First item\n  - Child that\n    wraps here\n- Second')
    expect(parsed?.items[1]?.text).toBe('Child that wraps here')
  })

  it('declines flat lists, prose, short input and indented code', () => {
    expect(parseOutline('- a\n- b\n- c')).toBeNull() // لا تسلسل هرمي: يبقى المسار القديم
    expect(parseOutline('Just a sentence.\n\nAnother paragraph.')).toBeNull()
    expect(parseOutline('- a\n  - b')).toBeNull()
    expect(parseOutline('function f() {\n  if (x) {\n    run()\n  }\n}')).toBeNull()
  })

  it('caps the number of cards and reports how many were skipped', () => {
    const many = ['- root', ...Array.from({ length: MAX_OUTLINE_CARDS + 9 }, (_, index) => `  - child ${index}`)].join('\n')
    const parsed = parseOutline(many)
    expect(parsed?.items).toHaveLength(MAX_OUTLINE_CARDS)
    expect(parsed?.skipped).toBe(10)
  })
})

describe('planOutlinePaste', () => {
  it('returns null when the text is not a hierarchy', () => {
    expect(planOutlinePaste('hello\n\nworld', { x: 0, y: 0 }, 1)).toBeNull()
  })

  it('creates one card per item joined parent to child, centered on the paste point', () => {
    const plan = planOutlinePaste(TREE, { x: 1000, y: 500 }, 1)
    expect(plan).not.toBeNull()
    if (!plan) return
    expect(plan.nodes).toHaveLength(6)
    expect(plan.edges).toHaveLength(4) // Risks جذر ثانٍ بلا أب
    const ids = new Set(plan.nodes.map((node) => node.id))
    expect(plan.edges.every((edge) => ids.has(edge.source) && ids.has(edge.target))).toBe(true)
    const xs = plan.nodes.map((node) => node.position.x)
    const ys = plan.nodes.map((node) => node.position.y)
    const centerX = (Math.min(...xs) + Math.max(...plan.nodes.map((node) => node.position.x + (node.width ?? 0)))) / 2
    const centerY = (Math.min(...ys) + Math.max(...plan.nodes.map((node) => node.position.y + (node.height ?? 0)))) / 2
    expect(Math.abs(centerX - 1000)).toBeLessThan(2)
    expect(Math.abs(centerY - 500)).toBeLessThan(2)
  })

  it('places children to the right of their parent and does not overlap siblings', () => {
    const plan = planOutlinePaste(TREE, { x: 0, y: 0 }, 1)
    if (!plan) throw new Error('expected a plan')
    const byText = new Map(plan.nodes.map((node) => [node.type === 'sticky' ? node.data.content : '', node]))
    const parent = byText.get('Launch plan')
    const child = byText.get('Design')
    const sibling = byText.get('Build')
    expect((child?.position.x ?? 0) > (parent?.position.x ?? 0)).toBe(true)
    const apart = Math.abs((child?.position.y ?? 0) - (sibling?.position.y ?? 0))
    expect(apart).toBeGreaterThanOrEqual(child?.height ?? 1)
  })

  it('marks task items as done', () => {
    const plan = planOutlinePaste('- [x] Ship\n  - [ ] Verify\n  - [ ] Announce', { x: 0, y: 0 }, 1)
    expect(plan?.nodes[0]?.data.status).toBe('done')
    expect(plan?.nodes[1]?.data.status).toBeUndefined()
  })
})
