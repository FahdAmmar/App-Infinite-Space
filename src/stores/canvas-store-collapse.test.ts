import { describe, expect, it } from 'vitest'
import type { CanvasNode, GroupContainer } from '@/features/canvas/types/nodes'
import { COLLAPSED_GROUP_HEIGHT, isCollapsedGroup } from '@/features/canvas/utils/group-collapse'
import { createGroup, createStickyNote } from '@/features/canvas/utils/node-factory'
import { createCanvasStore } from './canvas-store'

const group = (id: string, x = 0): GroupContainer => ({ ...createGroup({ x: 0, y: 0 }, 1), id, position: { x, y: 0 }, width: 600, height: 400 })
const sticky = (id: string, x: number, y: number, parentId?: string): CanvasNode => ({ ...createStickyNote({ x: 0, y: 0 }, 1), id, position: { x, y }, ...(parentId ? { parentId } : {}) })
const find = (nodes: readonly CanvasNode[], id: string) => nodes.find((node) => node.id === id) as CanvasNode
const withBoard = () => createCanvasStore({ initialNodes: [group('g'), sticky('a', 40, 80, 'g'), sticky('b', 300, 200, 'g'), sticky('c', 900, 100)] })

describe('group collapse actions', () => {
  it('collapses, expands, and each is a single undo step', () => {
    const store = withBoard()
    store.getState().setGroupsCollapsed(['g'], true)
    expect(isCollapsedGroup(find(store.getState().nodes, 'g'))).toBe(true)
    expect((find(store.getState().nodes, 'g') as GroupContainer).height).toBe(COLLAPSED_GROUP_HEIGHT)
    expect(store.getState().undo()).toBe(true)
    expect(isCollapsedGroup(find(store.getState().nodes, 'g'))).toBe(false)
    expect((find(store.getState().nodes, 'g') as GroupContainer).height).toBe(400)
    expect(store.getState().redo()).toBe(true)
    expect(isCollapsedGroup(find(store.getState().nodes, 'g'))).toBe(true)
  })

  it('leaves the state object alone when nothing would change', () => {
    const store = withBoard()
    const before = store.getState().nodes
    store.getState().setGroupsCollapsed(['g'], false)
    store.getState().setAllGroupsCollapsed(false)
    expect(store.getState().nodes).toBe(before)
  })

  it('collapses and expands all groups at once', () => {
    const store = createCanvasStore({ initialNodes: [group('g1'), group('g2', 800)] })
    store.getState().setAllGroupsCollapsed(true)
    expect(store.getState().nodes.every(isCollapsedGroup)).toBe(true)
    store.getState().setAllGroupsCollapsed(false)
    expect(store.getState().nodes.some(isCollapsedGroup)).toBe(false)
  })

  it('select-all skips cards hidden inside collapsed groups', () => {
    const store = withBoard()
    store.getState().setGroupsCollapsed(['g'], true)
    store.getState().selectAll()
    const selected = store.getState().nodes.filter((node) => node.selected).map((node) => node.id).sort()
    expect(selected).toEqual(['c', 'g'])
  })

  it('select-all still takes everything when nothing is collapsed', () => {
    const store = withBoard()
    store.getState().selectAll()
    expect(store.getState().nodes.every((node) => node.selected)).toBe(true)
  })

  it('a collapsed group keeps its bar height when resized from the panel', () => {
    const store = withBoard()
    store.getState().setGroupsCollapsed(['g'], true)
    store.getState().resizeNode('g', { width: 800, height: 700 })
    const g = find(store.getState().nodes, 'g') as GroupContainer
    expect(g.width).toBe(800)
    expect(g.height).toBe(COLLAPSED_GROUP_HEIGHT)
    store.getState().setGroupsCollapsed(['g'], false)
    expect((find(store.getState().nodes, 'g') as GroupContainer).height).toBe(400)
  })

  it('revealNode opens only the group that hides the card', () => {
    const store = createCanvasStore({ initialNodes: [group('g1'), group('g2', 800), sticky('a', 10, 10, 'g1'), sticky('b', 10, 10, 'g2')] })
    store.getState().setAllGroupsCollapsed(true)
    expect(store.getState().revealNode('a')).toBe(true)
    expect(isCollapsedGroup(find(store.getState().nodes, 'g1'))).toBe(false)
    expect(isCollapsedGroup(find(store.getState().nodes, 'g2'))).toBe(true)
    expect(store.getState().revealNode('a')).toBe(false)
  })

  it('moving a collapsed group carries its hidden members along', () => {
    const store = withBoard()
    store.getState().setGroupsCollapsed(['g'], true)
    store.getState().moveNodes([{ id: 'g', position: { x: 500, y: 500 } }])
    const a = find(store.getState().nodes, 'a')
    expect(a.parentId).toBe('g')
    expect(a.position).toEqual({ x: 40, y: 80 }) // نسبية للأب: تتحرك معه
  })

  it('deleting a collapsed group frees its cards where they were', () => {
    const store = withBoard()
    store.getState().setGroupsCollapsed(['g'], true)
    store.getState().removeNodes(['g'])
    const a = find(store.getState().nodes, 'a')
    expect(a.parentId).toBeUndefined()
    expect(a.position).toEqual({ x: 40, y: 80 })
  })
})

describe('saved views in the store', () => {
  it('starts from the loaded views', () => {
    const store = createCanvasStore({ initialViewpoints: [{ id: 'x', name: 'Loaded', x: 0, y: 0, zoom: 1 }] })
    expect(store.getState().viewpoints).toHaveLength(1)
  })

  it('replaces the list and stays out of the undo history', () => {
    const store = createCanvasStore()
    store.getState().setViewpoints([{ id: 'n', name: 'new', x: 1, y: 2, zoom: 0.5 }])
    expect(store.getState().viewpoints).toHaveLength(1)
    expect(store.getState().canUndo).toBe(false)
    expect(store.getState().undo()).toBe(false)
    expect(store.getState().viewpoints).toHaveLength(1)
  })
})
