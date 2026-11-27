import { describe, expect, it } from 'vitest'
import type { CanvasNode } from '@/features/canvas/types/nodes'
import { createStickyNote } from '@/features/canvas/utils/node-factory'
import { planTagGroups } from '@/features/canvas/utils/tag-groups'
import { createCanvasStore } from './canvas-store'

const card = (id: string, tags: string[], x: number): CanvasNode => {
  const base = createStickyNote({ x: 0, y: 0 }, 1)
  return { ...base, id, position: { x, y: 0 }, data: { ...base.data, tags } }
}

describe('applyTagGroups', () => {
  it('moves each card into the group of its tag and is one undo step', async () => {
    const store = createCanvasStore({ initialNodes: [card('a', ['x'], 0), card('b', ['y'], 300), card('c', ['x'], 600)] })
    const plan = planTagGroups(store.getState().nodes, null, 5)!
    expect(store.getState().applyTagGroups(plan)).toBe(true)
    const nodes = store.getState().nodes
    const groupX = nodes.find((node) => node.type === 'group' && node.data.label === 'x')
    expect(nodes.filter((node) => node.type === 'group')).toHaveLength(2)
    expect(nodes.find((node) => node.id === 'a')?.parentId).toBe(groupX?.id)
    expect(nodes.find((node) => node.id === 'c')?.parentId).toBe(groupX?.id)
    expect(nodes.find((node) => node.id === 'b')?.parentId).not.toBe(groupX?.id)
    expect(nodes.find((node) => node.id === 'b')?.parentId).toBeDefined()
    await Promise.resolve()
    store.getState().undo()
    expect(store.getState().nodes.filter((node) => node.type === 'group')).toHaveLength(0)
    expect(store.getState().nodes.every((node) => node.parentId === undefined)).toBe(true)
  })

  it('refuses when the groups would pass the canvas limit', () => {
    const store = createCanvasStore({ initialNodes: [card('a', ['x'], 0)], limits: { maxNodes: 1, maxEdges: 10 } })
    const plan = planTagGroups(store.getState().nodes, null, 5)!
    expect(store.getState().applyTagGroups(plan)).toBe(false)
    expect(store.getState().nodes).toHaveLength(1)
  })
})

describe('connectCards', () => {
  it('connects two cards by id without changing the selection, and rejects a duplicate', () => {
    const store = createCanvasStore({ initialNodes: [{ ...card('a', [], 0), selected: true }, card('b', [], 400)] })
    const first = store.getState().connectCards('a', 'b')
    expect(first.ok).toBe(true)
    expect(store.getState().edges).toHaveLength(1)
    expect(store.getState().edges[0]?.selected).toBe(false)
    expect(store.getState().nodes.find((node) => node.id === 'a')?.selected).toBe(true)
    const again = store.getState().connectCards('a', 'b')
    expect(again.ok).toBe(false)
    expect(store.getState().edges).toHaveLength(1)
  })

  it('rejects a self connection and a missing card', () => {
    const store = createCanvasStore({ initialNodes: [card('a', [], 0)] })
    expect(store.getState().connectCards('a', 'a').ok).toBe(false)
    expect(store.getState().connectCards('a', 'zzz').ok).toBe(false)
  })
})
