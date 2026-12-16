import { describe, expect, it } from 'vitest'
import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { applyReplay } from './replay'

const card = (id: string, createdAt: number, type = 'text') => ({ id, type, data: { createdAt } }) as CanvasNode

describe('applyReplay', () => {
  const nodes = [card('late', 3), card('frame', 9, 'group'), card('first', 1), card('second', 2)]
  const edges = [{ id: 'a', source: 'first', target: 'second' }, { id: 'b', source: 'second', target: 'late' }] as CanvasEdge[]
  it('hides later cards and their connections, keeping frames', () => {
    const result = applyReplay(nodes, edges, 2)
    expect(result.nodes.filter((node) => node.hidden).map((node) => node.id)).toEqual(['late'])
    expect(result.edges.filter((edge) => edge.hidden).map((edge) => edge.id)).toEqual(['b'])
    expect(nodes.some((node) => node.hidden)).toBe(false)
  })
  it('returns the same arrays when not replaying', () => expect(applyReplay(nodes, edges, null).nodes).toBe(nodes))
})
