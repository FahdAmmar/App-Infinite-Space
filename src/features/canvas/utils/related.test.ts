import { describe, expect, it } from 'vitest'
import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { createGroup, createStickyNote } from './node-factory'
import { relatedCards, tokenize } from './related'

const card = (id: string, title: string, content = '', tags: string[] = []): CanvasNode => {
  const base = createStickyNote({ x: 0, y: 0 }, 1)
  return { ...base, id, data: { ...base.data, title, content, tags } } as CanvasNode
}

describe('tokenize', () => {
  it('drops short words, stop words and numbers, and folds English plurals', () => {
    expect([...tokenize('The 2 big cats and a dog').keys()].sort()).toEqual(['big', 'cat', 'dog'])
  })

  it('matches Arabic words across the definite article, diacritics and ta marbuta', () => {
    expect([...tokenize('فكرة جديدة').keys()]).toEqual(['فكر', 'جديد'])
    expect([...tokenize('الفكرة الجَدِيدَة').keys()]).toEqual(['فكر', 'جديد'])
  })

  it('keeps the original spelling for display', () => {
    expect(tokenize('Marketing plans').get('plan')).toBe('plans')
  })
})

describe('relatedCards', () => {
  const nodes = [
    card('t', 'Launch marketing plan', 'campaign for the product launch'),
    card('a', 'Marketing budget', 'plan the launch spending'),
    card('b', 'Buy groceries', 'milk eggs bread'),
    card('c', 'Gym schedule', 'weekly training', ['health']),
    card('d', 'Meal prep', 'protein', ['health']),
    card('e', 'Launch checklist', 'product launch day tasks'),
  ]

  it('suggests cards that share meaningful words and ranks closer ones first', () => {
    const result = relatedCards(nodes[0]!, nodes, [])
    expect(result.map((entry) => entry.id)).toEqual(expect.arrayContaining(['a', 'e']))
    expect(result.map((entry) => entry.id)).not.toContain('b')
    expect(result[0]?.sharedWords.length).toBeGreaterThan(0)
  })

  it('suggests cards that share a tag even without shared words', () => {
    const result = relatedCards(nodes[3]!, nodes, [])
    expect(result.find((entry) => entry.id === 'd')?.sharedTags).toEqual(['health'])
  })

  it('leaves out cards already connected, groups and the card itself', () => {
    const edges = [{ id: 'x', source: 't', target: 'a' } as CanvasEdge]
    const withGroup = [...nodes, { ...createGroup({ x: 0, y: 0 }, 1), id: 'g', data: { ...createGroup({ x: 0, y: 0 }, 1).data, label: 'Launch marketing plan' } } as CanvasNode]
    const ids = relatedCards(nodes[0]!, withGroup, edges).map((entry) => entry.id)
    expect(ids).not.toContain('a')
    expect(ids).not.toContain('g')
    expect(ids).not.toContain('t')
  })

  it('finds Arabic related cards and returns nothing for an unrelated card', () => {
    const arabic = [card('1', 'خطة التسويق', 'إطلاق المنتج الجديد'), card('2', 'ميزانية التسويق', 'تكلفة الإطلاق'), card('3', 'قائمة التسوق', 'حليب وخبز')]
    expect(relatedCards(arabic[0]!, arabic, []).map((entry) => entry.id)).toContain('2')
    expect(relatedCards(nodes[1]!, [nodes[1]!, nodes[2]!], [])).toEqual([])
  })
})
