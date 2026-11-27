import { describe, expect, it } from 'vitest'
import type { CanvasNode } from '../types/nodes'
import { withStatus } from './card-flags'
import { createChecklist, createGroup, createStickyNote } from './node-factory'
import { EMPTY_PROGRESS, groupProgressMap, summarizeProgress } from './progress'

const sticky = (id: string, status: 'none' | 'doing' | 'done', parentId?: string): CanvasNode => {
  const base = { ...createStickyNote({ x: 0, y: 0 }, 1), id }
  const node = withStatus(base, status, 2)
  return parentId ? { ...node, parentId } : node
}

const checklist = (id: string, done: number, total: number, parentId?: string): CanvasNode => {
  const base = createChecklist({ x: 0, y: 0 }, 1)
  const items = Array.from({ length: total }, (_, index) => ({ id: `${id}-${index}`, text: `item ${index}`, done: index < done }))
  return { ...base, id, data: { ...base.data, items }, ...(parentId ? { parentId } : {}) }
}

describe('summarizeProgress', () => {
  it('ignores cards without a status (free ideas are not part of the plan)', () => {
    expect(summarizeProgress([sticky('a', 'none'), sticky('b', 'none')])).toEqual(EMPTY_PROGRESS)
  })

  it('counts done and doing cards and rounds the percentage', () => {
    const result = summarizeProgress([sticky('a', 'done'), sticky('b', 'doing'), sticky('c', 'doing')])
    expect(result).toEqual({ tracked: 3, done: 1, doing: 2, percent: 33 })
  })

  it('weights a checklist by its finished items', () => {
    const result = summarizeProgress([checklist('c', 1, 4), sticky('a', 'done')])
    expect(result.tracked).toBe(2)
    expect(result.percent).toBe(63) // (0.25 + 1) / 2
    expect(result.doing).toBe(1) // قائمة منجزة جزئياً = جارية
  })

  it('treats a fully checked checklist as done even without a status', () => {
    expect(summarizeProgress([checklist('c', 3, 3)])).toEqual({ tracked: 1, done: 1, doing: 0, percent: 100 })
  })

  it('does not track an empty checklist or a group', () => {
    expect(summarizeProgress([checklist('c', 0, 0), createGroup({ x: 0, y: 0 }, 1)])).toEqual(EMPTY_PROGRESS)
  })
})

describe('groupProgressMap', () => {
  const group = { ...createGroup({ x: 0, y: 0 }, 1), id: 'g' }
  const nodes: CanvasNode[] = [group, sticky('a', 'done', 'g'), sticky('b', 'doing', 'g'), sticky('free', 'done')]

  it('summarizes only the members of each group', () => {
    expect(groupProgressMap(nodes).get('g')).toEqual({ tracked: 2, done: 1, doing: 1, percent: 50 })
  })

  it('has no entry for a group without members and reuses the result for the same array', () => {
    expect(groupProgressMap(nodes).get('missing')).toBeUndefined()
    expect(groupProgressMap(nodes)).toBe(groupProgressMap(nodes))
  })
})
