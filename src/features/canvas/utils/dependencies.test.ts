import { describe, expect, it } from 'vitest'
import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { withStatus } from './card-flags'
import { blockedIds, criticalPath, hasDependencyLoop, NO_CRITICAL_PATH } from './dependencies'
import { createEdge } from './edge-utils'
import { createGroup, createStickyNote } from './node-factory'

const card = (id: string, y = 0, status: 'none' | 'doing' | 'done' = 'none'): CanvasNode =>
  withStatus({ ...createStickyNote({ x: 0, y: 0 }, 1), id, position: { x: 0, y } }, status, 2)

const blocks = (from: string, to: string): CanvasEdge => ({ ...createEdge(from, to, 'right', 'left'), data: { ...createEdge(from, to, 'right', 'left').data, relation: 'blocks' as const } as CanvasEdge['data'] })
const plain = (from: string, to: string): CanvasEdge => createEdge(from, to, 'right', 'left')

describe('blockedIds', () => {
  it('blocks a card until every blocker is done', () => {
    const nodes = [card('a'), card('b'), card('c', 0, 'done')]
    expect([...blockedIds(nodes, [blocks('a', 'b')])]).toEqual(['b'])
    expect([...blockedIds([card('a', 0, 'done'), card('b')], [blocks('a', 'b')])]).toEqual([])
    expect([...blockedIds([card('a', 0, 'done'), card('c'), card('b')], [blocks('a', 'b'), blocks('c', 'b')])]).toEqual(['b'])
  })

  it('ignores plain connections, groups, finished cards, and self-links', () => {
    const nodes = [card('a'), card('b'), card('d', 0, 'done'), { ...createGroup({ x: 0, y: 0 }, 1), id: 'g' }]
    expect(blockedIds(nodes, [plain('a', 'b')]).size).toBe(0)
    expect(blockedIds(nodes, [blocks('a', 'd')]).size).toBe(0)
    expect(blockedIds(nodes, [blocks('a', 'a'), blocks('g', 'a')]).size).toBe(0)
  })

  it('treats a fully ticked checklist as done and reuses the result for the same arrays', () => {
    const nodes = [card('a'), card('b')]
    const edges = [blocks('a', 'b')]
    expect(blockedIds(nodes, edges)).toBe(blockedIds(nodes, edges))
  })
})

describe('criticalPath', () => {
  it('finds the longest chain of unfinished cards', () => {
    const nodes = [card('a', 0), card('b', 100), card('c', 200), card('d', 300), card('x', 400)]
    const edges = [blocks('a', 'b'), blocks('b', 'c'), blocks('c', 'd'), blocks('a', 'x')]
    const path = criticalPath(nodes, edges)
    expect(path.nodeIds).toEqual(['a', 'b', 'c', 'd'])
    expect(path.edgeIds).toHaveLength(3)
  })

  it('skips finished cards, so the path shrinks as work is done', () => {
    const nodes = [card('a', 0, 'done'), card('b', 100), card('c', 200)]
    expect(criticalPath(nodes, [blocks('a', 'b'), blocks('b', 'c')]).nodeIds).toEqual(['b', 'c'])
  })

  it('returns nothing without a real chain', () => {
    expect(criticalPath([card('a'), card('b')], [plain('a', 'b')])).toBe(NO_CRITICAL_PATH)
    expect(criticalPath([card('a'), card('b', 0, 'done')], [blocks('a', 'b')])).toBe(NO_CRITICAL_PATH)
  })

  it('breaks ties by reading order so the result is stable', () => {
    const nodes = [card('top', 0), card('low', 500), card('end', 900)]
    expect(criticalPath(nodes, [blocks('low', 'end'), blocks('top', 'end')]).nodeIds).toEqual(['top', 'end'])
  })

  it('survives a loop without hanging', () => {
    const nodes = [card('a', 0), card('b', 100), card('c', 200)]
    const edges = [blocks('a', 'b'), blocks('b', 'c'), blocks('c', 'a')]
    expect(hasDependencyLoop(nodes, edges)).toBe(true)
    expect(() => criticalPath(nodes, edges)).not.toThrow()
  })
})

describe('hasDependencyLoop', () => {
  it('is false for a chain and for plain connections', () => {
    const nodes = [card('a'), card('b'), card('c')]
    expect(hasDependencyLoop(nodes, [blocks('a', 'b'), blocks('b', 'c')])).toBe(false)
    expect(hasDependencyLoop(nodes, [plain('a', 'b'), plain('b', 'a')])).toBe(false)
  })
})
