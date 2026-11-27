import { describe, expect, it } from 'vitest'
import type { CanvasNode } from '../types/nodes'
import { withStatus } from './card-flags'
import { createEdge } from './edge-utils'
import { createChecklist, createGroup, createLinkCard, createStickyNote } from './node-factory'
import { buildOutlineMarkdown, outlineFileName } from './outline-export'

const sticky = (id: string, content: string, x: number, y: number, extra: Partial<CanvasNode> = {}): CanvasNode => {
  const base = createStickyNote({ x: 0, y: 0 }, 1)
  return { ...base, id, position: { x, y }, data: { ...base.data, content }, ...extra } as CanvasNode
}

describe('buildOutlineMarkdown', () => {
  it('exports connected cards as a nested list with status markers', () => {
    const nodes = [withStatus(sticky('a', 'Plan', 0, 0), 'done', 2), withStatus(sticky('b', 'Build', 300, 0), 'doing', 2), sticky('c', 'Ship', 600, 0)]
    const edges = [createEdge('a', 'b', 'right', 'left'), createEdge('b', 'c', 'right', 'left')]
    expect(buildOutlineMarkdown('Roadmap', nodes, edges)).toBe(['# Roadmap', '', '- [x] Plan', '  - [ ] Build _(in progress)_', '    - Ship', ''].join('\n'))
  })

  it('makes a section per group and lists loose cards under Ungrouped', () => {
    const group = { ...createGroup({ x: 0, y: 0 }, 1), id: 'g', data: { ...createGroup({ x: 0, y: 0 }, 1).data, label: 'Phase 1' } }
    const nodes = [group, sticky('m', 'Inside', 10, 10, { parentId: 'g' }), sticky('f', 'Outside', 900, 900)]
    const text = buildOutlineMarkdown('Board', nodes, [])
    expect(text).toContain('## Phase 1\n- Inside')
    expect(text).toContain('## Ungrouped\n- Outside')
  })

  it('does not add an Ungrouped heading when there are no groups', () => {
    expect(buildOutlineMarkdown('Board', [sticky('f', 'Only', 0, 0)], [])).toBe('# Board\n\n- Only\n')
  })

  it('writes links, tags and checklist items', () => {
    const link = createLinkCard({ x: 0, y: 0 }, 1)
    const linkNode = { ...link, id: 'l', position: { x: 0, y: 0 }, data: { ...link.data, url: 'https://example.com', title: 'Docs', tags: ['ref'] } } as CanvasNode
    const list = createChecklist({ x: 0, y: 0 }, 1)
    const listNode = { ...list, id: 'k', position: { x: 0, y: 200 }, data: { ...list.data, title: 'Todo', items: [{ id: '1', text: 'one', done: true }, { id: '2', text: 'two', done: false }] } } as CanvasNode
    const text = buildOutlineMarkdown('Mixed', [linkNode, listNode], [])
    expect(text).toContain('- [Docs](https://example.com) #ref')
    expect(text).toContain('- Todo\n  - [x] one\n  - [ ] two')
  })

  it('terminates on cycles and still lists every card once', () => {
    const nodes = [sticky('a', 'A', 0, 0), sticky('b', 'B', 300, 0)]
    const edges = [createEdge('a', 'b', 'right', 'left'), createEdge('b', 'a', 'right', 'left')]
    const lines = buildOutlineMarkdown('Loop', nodes, edges).split('\n').filter((line) => line.includes('- '))
    expect(lines).toHaveLength(2)
  })
})

describe('outlineFileName', () => {
  it('slugs Latin and Arabic names and never leaves path characters', () => {
    expect(outlineFileName('My Plan: v2/final')).toBe('my-plan-v2-final-outline.md')
    expect(outlineFileName('خطة المشروع')).toBe('خطة-المشروع-outline.md')
    expect(outlineFileName('../../etc/passwd')).toBe('etc-passwd-outline.md')
  })

  it('falls back to a default name and caps the length', () => {
    expect(outlineFileName('***')).toBe('workspace-outline.md')
    expect(outlineFileName('a'.repeat(200)).length).toBeLessThanOrEqual(60 + '-outline.md'.length)
  })
})
