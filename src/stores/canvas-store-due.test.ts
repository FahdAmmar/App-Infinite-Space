import { describe, expect, it } from 'vitest'
import type { CanvasNode } from '@/features/canvas/types/nodes'
import { createGroup, createStickyNote } from '@/features/canvas/utils/node-factory'
import { createCanvasStore } from './canvas-store'

const sticky = (id: string): CanvasNode => ({ ...createStickyNote({ x: 0, y: 0 }, 1), id })

describe('setNodesDueDate', () => {
  it('sets and clears a due date and keeps the empty value out of the data', () => {
    const store = createCanvasStore({ initialNodes: [sticky('a')] })
    store.getState().setNodesDueDate(['a'], '2026-12-24')
    expect(store.getState().nodes[0]?.data.dueDate).toBe('2026-12-24')
    store.getState().setNodesDueDate(['a'], null)
    expect('dueDate' in (store.getState().nodes[0]?.data ?? {})).toBe(false)
  })

  it('applies to every id given, ignores groups and unknown ids, and returns the same state when nothing changes', () => {
    const group = { ...createGroup({ x: 0, y: 0 }, 1), id: 'g' }
    const store = createCanvasStore({ initialNodes: [sticky('a'), sticky('b'), group] })
    store.getState().setNodesDueDate(['a', 'b', 'g', 'missing'], '2027-01-05')
    const nodes = store.getState().nodes
    expect(nodes.find((node) => node.id === 'a')?.data.dueDate).toBe('2027-01-05')
    expect(nodes.find((node) => node.id === 'b')?.data.dueDate).toBe('2027-01-05')
    expect(nodes.find((node) => node.id === 'g')?.data.dueDate).toBeUndefined()
    const before = store.getState().nodes
    store.getState().setNodesDueDate(['a', 'b'], '2027-01-05')
    expect(store.getState().nodes).toBe(before)
  })

  it('is one undo step', () => {
    const store = createCanvasStore({ initialNodes: [sticky('a'), sticky('b')] })
    store.getState().setNodesDueDate(['a', 'b'], '2026-12-24')
    store.getState().undo()
    expect(store.getState().nodes.some((node) => node.data.dueDate !== undefined)).toBe(false)
  })
})

describe('smart column drops', () => {
  it('sets the status of a card moved into a bound group, as one undo step', () => {
    const base = createGroup({ x: 0, y: 0 }, 1)
    const done = { ...base, id: 'done', position: { x: 0, y: 0 }, width: 400, height: 400, data: { ...base.data, column: 'done' as const } }
    const card = { ...sticky('c'), position: { x: 5000, y: 5000 }, width: 100, height: 100 }
    const store = createCanvasStore({ initialNodes: [done, card] })
    store.getState().moveNodes([{ id: 'c', position: { x: 50, y: 50 } }])
    const moved = store.getState().nodes.find((node) => node.id === 'c')
    expect(moved?.parentId).toBe('done')
    expect(moved?.data.status).toBe('done')
    store.getState().undo()
    const undone = store.getState().nodes.find((node) => node.id === 'c')
    expect(undone?.parentId).toBeUndefined()
    expect(undone?.data.status).toBeUndefined()
  })
})
