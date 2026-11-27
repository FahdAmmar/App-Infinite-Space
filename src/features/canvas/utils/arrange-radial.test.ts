import { describe, expect, it } from 'vitest'
import type { CanvasNode } from '../types/nodes'
import { layoutRadial, resolveOverlaps, type Placement } from './arrange'
import { withLocked } from './card-flags'
import { createEdge } from './edge-utils'
import { getNodeSize } from './group-utils'
import { createStickyNote } from './node-factory'

const sticky = (id: string, x: number, y: number): CanvasNode => ({ ...createStickyNote({ x: 0, y: 0 }, 1), id, position: { x, y }, selected: true })
const link = (from: string, to: string) => createEdge(from, to, 'right', 'left')

function apply(nodes: CanvasNode[], placements: Placement[]): CanvasNode[] {
  const byId = new Map(placements.map((placement) => [placement.id, placement.position]))
  return nodes.map((node) => ({ ...node, position: byId.get(node.id) ?? node.position }))
}

function overlaps(nodes: readonly CanvasNode[]): number {
  let count = 0
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const a = nodes[i] as CanvasNode
      const b = nodes[j] as CanvasNode
      const sa = getNodeSize(a)
      const sb = getNodeSize(b)
      if (a.position.x < b.position.x + sb.width && b.position.x < a.position.x + sa.width && a.position.y < b.position.y + sb.height && b.position.y < a.position.y + sa.height) count += 1
    }
  }
  return count
}

const center = (node: CanvasNode) => {
  const size = getNodeSize(node)
  return { x: node.position.x + size.width / 2, y: node.position.y + size.height / 2 }
}

describe('layoutRadial', () => {
  const ids = ['root', 'a', 'b', 'c', 'd', 'a1', 'a2']
  const nodes = ids.map((id, index) => sticky(id, index * 10, 0))
  const edges = [link('root', 'a'), link('root', 'b'), link('root', 'c'), link('root', 'd'), link('a', 'a1'), link('a', 'a2')]

  it('puts first-level children on one ring around the root', () => {
    const laid = apply(nodes, layoutRadial(nodes, nodes, edges))
    const byId = new Map(laid.map((node) => [node.id, node]))
    const root = center(byId.get('root') as CanvasNode)
    const distances = ['a', 'b', 'c', 'd'].map((id) => {
      const c = center(byId.get(id) as CanvasNode)
      return Math.hypot(c.x - root.x, c.y - root.y)
    })
    expect(Math.max(...distances) - Math.min(...distances)).toBeLessThan(1)
    expect(distances[0]).toBeGreaterThan(0)
  })

  it('places grandchildren farther out than their parent and leaves no card overlapping another', () => {
    const laid = apply(nodes, layoutRadial(nodes, nodes, edges))
    const byId = new Map(laid.map((node) => [node.id, node]))
    const root = center(byId.get('root') as CanvasNode)
    const dist = (id: string) => {
      const c = center(byId.get(id) as CanvasNode)
      return Math.hypot(c.x - root.x, c.y - root.y)
    }
    expect(dist('a1')).toBeGreaterThan(dist('a'))
    expect(overlaps(laid)).toBe(0)
  })

  it('keeps the center of the selection where it was', () => {
    const before = { x: (Math.min(...nodes.map((n) => n.position.x)) + Math.max(...nodes.map((n) => n.position.x + getNodeSize(n).width))) / 2, y: (Math.min(...nodes.map((n) => n.position.y)) + Math.max(...nodes.map((n) => n.position.y + getNodeSize(n).height))) / 2 }
    const laid = apply(nodes, layoutRadial(nodes, nodes, edges))
    const after = { x: (Math.min(...laid.map((n) => n.position.x)) + Math.max(...laid.map((n) => n.position.x + getNodeSize(n).width))) / 2, y: (Math.min(...laid.map((n) => n.position.y)) + Math.max(...laid.map((n) => n.position.y + getNodeSize(n).height))) / 2 }
    expect(after.x).toBeCloseTo(before.x, 5)
    expect(after.y).toBeCloseTo(before.y, 5)
  })

  it('lays several roots side by side without overlap, and survives cycles', () => {
    const forest = ['r1', 'x', 'r2', 'y'].map((id, index) => sticky(id, index * 5, index * 5))
    const result = apply(forest, layoutRadial(forest, forest, [link('r1', 'x'), link('r2', 'y')]))
    expect(overlaps(result)).toBe(0)
    const loop = [sticky('p', 0, 0), sticky('q', 40, 0), sticky('s', 80, 0)]
    const cyclic = layoutRadial(loop, loop, [link('p', 'q'), link('q', 's'), link('s', 'p')])
    expect(cyclic.length).toBeGreaterThan(0)
    expect(overlaps(apply(loop, cyclic))).toBe(0)
  })

  it('does nothing for fewer than two cards', () => {
    expect(layoutRadial([sticky('a', 0, 0)], [sticky('a', 0, 0)], [])).toEqual([])
  })

  it('spreads many children so a crowded ring does not overlap', () => {
    const crowd = [sticky('hub', 0, 0), ...Array.from({ length: 14 }, (_, index) => sticky(`k${index}`, index, index))]
    const fan = crowd.slice(1).map((node) => link('hub', node.id))
    expect(overlaps(apply(crowd, layoutRadial(crowd, crowd, fan)))).toBe(0)
  })
})

describe('resolveOverlaps', () => {
  it('separates stacked cards until none overlap', () => {
    const stack = [sticky('a', 0, 0), sticky('b', 20, 10), sticky('c', 40, 20), sticky('d', 10, 30)]
    expect(overlaps(stack)).toBeGreaterThan(0)
    expect(overlaps(apply(stack, resolveOverlaps(stack, stack)))).toBe(0)
  })

  it('moves nothing when cards are already apart', () => {
    const apart = [sticky('a', 0, 0), sticky('b', 900, 0)]
    expect(resolveOverlaps(apart, apart)).toEqual([])
  })

  it('never moves a locked card and pushes the other one away', () => {
    const fixed = withLocked(sticky('fixed', 0, 0), true, 2)
    const nodes = [fixed, sticky('free', 30, 20)]
    const placements = resolveOverlaps(nodes, nodes)
    expect(placements.find((placement) => placement.id === 'fixed')).toBeUndefined()
    expect(overlaps(apply(nodes, placements))).toBe(0)
  })

  it('does not pull cards that were not selected', () => {
    const outsider = { ...sticky('out', 10, 10), selected: false }
    const picked = [sticky('a', 0, 0), sticky('b', 20, 10)]
    const placements = resolveOverlaps(picked, [...picked, outsider])
    expect(placements.find((placement) => placement.id === 'out')).toBeUndefined()
  })
})
