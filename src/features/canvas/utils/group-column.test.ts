import { describe, expect, it } from 'vitest'
import type { CanvasNode } from '../types/nodes'
import { getStatus, withStatus } from './card-flags'
import { reconcileMembership } from './group-utils'
import { createGroup, createStickyNote } from './node-factory'

const column = (id: string, x: number, status?: 'none' | 'doing' | 'done'): CanvasNode => {
  const base = createGroup({ x: 0, y: 0 }, 1)
  return { ...base, id, position: { x, y: 0 }, width: 400, height: 400, data: { ...base.data, ...(status ? { column: status } : {}) } } as CanvasNode
}
const card = (id: string, x: number, y = 100): CanvasNode => ({ ...createStickyNote({ x: 0, y: 0 }, 1), id, position: { x, y }, width: 100, height: 100 })

describe('smart columns', () => {
  it('sets the status of a card that enters a bound column', () => {
    const nodes = [column('doing', 0, 'doing'), column('done', 500, 'done'), card('c', 520)]
    const out = reconcileMembership(nodes, new Set(['c']), 9)
    const moved = out.find((node) => node.id === 'c')
    expect(moved?.parentId).toBe('done')
    expect(getStatus(moved as CanvasNode)).toBe('done')
    expect(moved?.data.updatedAt).toBe(9)
  })

  it('treats a "none" column as the to-do column: entering it clears the status', () => {
    const started = withStatus(card('c', 20), 'doing', 2)
    const out = reconcileMembership([column('todo', 0, 'none'), started], new Set(['c']), 9)
    expect(getStatus(out.find((node) => node.id === 'c') as CanvasNode)).toBe('none')
  })

  it('leaves the status alone for an ordinary group and when a card leaves a column', () => {
    const ordinary = reconcileMembership([column('g', 0), withStatus(card('c', 20), 'doing', 2)], new Set(['c']), 9)
    expect(getStatus(ordinary.find((node) => node.id === 'c') as CanvasNode)).toBe('doing')

    const inside = reconcileMembership([column('done', 0, 'done'), card('c', 20)], new Set(['c']), 9)
    const placed = inside.find((node) => node.id === 'c') as CanvasNode
    expect(getStatus(placed)).toBe('done')
    const out = reconcileMembership(inside.map((node) => (node.id === 'c' ? { ...node, position: { x: 2000, y: 2000 } } : node)), new Set(['c']), 10)
    const left = out.find((node) => node.id === 'c') as CanvasNode
    expect(left.parentId).toBeUndefined()
    expect(getStatus(left)).toBe('done')
  })

  it('does nothing when the card was already a member (no status rewrite, same array)', () => {
    const first = reconcileMembership([column('done', 0, 'done'), card('c', 20)], new Set(['c']), 9)
    const again = reconcileMembership(first, new Set(['c']), 99)
    expect(again).toBe(first)
  })
})
