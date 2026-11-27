import { describe, expect, it } from 'vitest'
import type { CanvasEdge } from '../types/edges'
import type { CanvasNode, GroupContainer, StickyNote } from '../types/nodes'
import { NODE_SIZES } from './constants'
import {
  COLLAPSED_GROUP_HEIGHT,
  collapsedGroupIds,
  hideCollapsedMembers,
  hideEdgesOfHidden,
  isCollapsedGroup,
  isHiddenMember,
  memberCounts,
  revealNode,
  setAllGroupsCollapsed,
  setGroupsCollapsed,
  withGroupsExpanded,
} from './group-collapse'
import { reconcileAllMembership, reconcileMembership } from './group-utils'
import { createGroup, createStickyNote } from './node-factory'

const group = (id: string, x: number, y: number, width = 600, height = 400): GroupContainer => ({ ...createGroup({ x: 0, y: 0 }, 1), id, position: { x, y }, width, height })
const sticky = (id: string, x: number, y: number, parentId?: string): StickyNote => ({
  ...createStickyNote({ x: 0, y: 0 }, 1),
  id,
  position: { x, y },
  ...(parentId !== undefined ? { parentId } : {}),
})
const edge = (id: string, source: string, target: string): CanvasEdge => ({ id, source, target, type: 'canvas', data: {} }) as unknown as CanvasEdge
const find = (nodes: readonly CanvasNode[], id: string) => nodes.find((n) => n.id === id) as CanvasNode

/** مجموعة g بها بطاقتان داخلها (a, b) وبطاقة حرة c */
const board = (): CanvasNode[] => [group('g', 0, 0, 600, 400), sticky('a', 40, 80, 'g'), sticky('b', 300, 200, 'g'), sticky('c', 900, 100)]

describe('setGroupsCollapsed', () => {
  it('collapses to a bar and remembers the expanded height', () => {
    const next = setGroupsCollapsed(board(), new Set(['g']), true, 50)
    const g = find(next, 'g') as GroupContainer
    expect(isCollapsedGroup(g)).toBe(true)
    expect(g.height).toBe(COLLAPSED_GROUP_HEIGHT)
    expect(g.width).toBe(600)
    expect(g.data.expandedHeight).toBe(400)
    expect(g.data.updatedAt).toBe(50)
  })

  it('restores exactly what it saved when expanded again', () => {
    const original = board()
    const back = setGroupsCollapsed(setGroupsCollapsed(original, new Set(['g']), true, 5), new Set(['g']), false, 9)
    const g = find(back, 'g') as GroupContainer
    expect(g.height).toBe(400)
    expect(g.data.collapsed).toBeUndefined()
    expect(g.data.expandedHeight).toBeUndefined()
    expect('collapsed' in g.data).toBe(false)
  })

  it('keeps members and their relative positions untouched', () => {
    const next = setGroupsCollapsed(board(), new Set(['g']), true)
    expect(find(next, 'a')).toEqual(find(board(), 'a'))
    expect(find(next, 'a').parentId).toBe('g')
  })

  it('returns the same array when nothing changes (no empty undo step)', () => {
    const nodes = board()
    expect(setGroupsCollapsed(nodes, new Set(['g']), false)).toBe(nodes)
    expect(setGroupsCollapsed(nodes, new Set(['missing']), true)).toBe(nodes)
    expect(setGroupsCollapsed(nodes, new Set(['a']), true)).toBe(nodes) // ليست مجموعة
    const collapsed = setGroupsCollapsed(nodes, new Set(['g']), true)
    expect(setGroupsCollapsed(collapsed, new Set(['g']), true)).toBe(collapsed)
  })

  it('uses the measured height when no height is stored', () => {
    const g = { ...group('g', 0, 0), height: undefined, measured: { width: 600, height: 333 } } as GroupContainer
    const next = setGroupsCollapsed([g], new Set(['g']), true)
    expect((next[0] as GroupContainer).data.expandedHeight).toBe(333)
  })

  it('falls back to the default group height when nothing is known', () => {
    const g = { ...group('g', 0, 0), height: undefined } as GroupContainer
    const next = setGroupsCollapsed([g], new Set(['g']), true)
    expect((next[0] as GroupContainer).data.expandedHeight).toBe(NODE_SIZES.group.height)
  })

  it('collapses and expands every group', () => {
    const nodes = [group('g1', 0, 0), group('g2', 800, 0), sticky('c', 5, 5)]
    const collapsed = setAllGroupsCollapsed(nodes, true)
    expect([...collapsedGroupIds(collapsed)].sort()).toEqual(['g1', 'g2'])
    expect(collapsedGroupIds(setAllGroupsCollapsed(collapsed, false)).size).toBe(0)
  })
})

describe('hidden members', () => {
  it('knows who is hidden and how many a group holds', () => {
    const nodes = setGroupsCollapsed(board(), new Set(['g']), true)
    const collapsed = collapsedGroupIds(nodes)
    expect(isHiddenMember(find(nodes, 'a'), collapsed)).toBe(true)
    expect(isHiddenMember(find(nodes, 'c'), collapsed)).toBe(false)
    expect(isHiddenMember(find(nodes, 'g'), collapsed)).toBe(false)
    expect(memberCounts(nodes).get('g')).toBe(2)
  })

  it('marks only the members of collapsed groups hidden, without touching the originals', () => {
    const nodes = setGroupsCollapsed(board(), new Set(['g']), true)
    const view = hideCollapsedMembers(nodes)
    expect(find(view, 'a').hidden).toBe(true)
    expect(find(view, 'b').hidden).toBe(true)
    expect(find(view, 'c').hidden).toBeUndefined()
    expect(find(view, 'g').hidden).toBeUndefined()
    expect(find(nodes, 'a').hidden).toBeUndefined()
    // العقد غير المتأثرة تبقى المرجع نفسه (لا إعادة رسم بلا داعٍ)
    expect(find(view, 'c')).toBe(find(nodes, 'c'))
  })

  it('costs nothing when no group is collapsed', () => {
    const nodes = board()
    expect(hideCollapsedMembers(nodes)).toBe(nodes)
    const edges = [edge('e', 'a', 'c')]
    expect(hideEdgesOfHidden(edges, nodes)).toBe(edges)
  })

  it('hides every edge that touches a hidden card, and only those', () => {
    const nodes = setGroupsCollapsed(board(), new Set(['g']), true)
    const edges = [edge('in', 'a', 'b'), edge('across', 'a', 'c'), edge('free', 'c', 'g')]
    const view = hideEdgesOfHidden(edges, nodes)
    expect(view.find((e) => e.id === 'in')?.hidden).toBe(true)
    expect(view.find((e) => e.id === 'across')?.hidden).toBe(true)
    expect(view.find((e) => e.id === 'free')?.hidden).toBeUndefined()
  })
})

describe('revealNode', () => {
  it('opens the collapsed group that holds the card', () => {
    const nodes = setGroupsCollapsed(board(), new Set(['g']), true)
    const result = revealNode(nodes, 'a', 7)
    expect(result.revealed).toBe(true)
    expect(isCollapsedGroup(find(result.nodes, 'g'))).toBe(false)
    expect((find(result.nodes, 'g') as GroupContainer).height).toBe(400)
  })

  it('does nothing for visible cards, free cards, and unknown ids', () => {
    const open = board()
    expect(revealNode(open, 'a')).toEqual({ nodes: open, revealed: false })
    expect(revealNode(open, 'c').revealed).toBe(false)
    expect(revealNode(open, 'nope').revealed).toBe(false)
  })
})

describe('withGroupsExpanded', () => {
  it('shows a collapsed group at its original size without changing the stored nodes', () => {
    const nodes = setGroupsCollapsed(board(), new Set(['g']), true)
    const view = withGroupsExpanded(nodes)
    expect((find(view, 'g') as GroupContainer).height).toBe(400)
    expect(isCollapsedGroup(find(view, 'g'))).toBe(false)
    expect(isCollapsedGroup(find(nodes, 'g'))).toBe(true)
    expect(find(view, 'a')).toBe(find(nodes, 'a'))
  })

  it('returns the same array when nothing is collapsed', () => {
    const nodes = board()
    expect(withGroupsExpanded(nodes)).toBe(nodes)
  })
})

describe('membership is never lost while a group is collapsed', () => {
  it('does not release hidden members when everything is re-evaluated', () => {
    const nodes = setGroupsCollapsed(board(), new Set(['g']), true)
    const after = reconcileAllMembership(nodes)
    expect(find(after, 'a').parentId).toBe('g')
    expect(find(after, 'b').parentId).toBe('g')
    expect(find(after, 'a').position).toEqual({ x: 40, y: 80 })
  })

  it('does not release them when a hidden member is reconciled directly', () => {
    const nodes = setGroupsCollapsed(board(), new Set(['g']), true)
    const after = reconcileMembership(nodes, new Set(['a', 'b']))
    expect(find(after, 'a').parentId).toBe('g')
  })

  it('does not capture a card dropped onto the collapsed bar or the old frame area', () => {
    const nodes = setGroupsCollapsed([group('g', 0, 0, 600, 400), sticky('free', 250, 20)], new Set(['g']), true)
    const after = reconcileMembership(nodes, new Set(['free']))
    expect(find(after, 'free').parentId).toBeUndefined()
  })

  it('still lets an open group capture cards as before', () => {
    const nodes = [group('g', 0, 0, 600, 400), sticky('free', 250, 150)]
    expect(find(reconcileMembership(nodes, new Set(['free'])), 'free').parentId).toBe('g')
  })
})
