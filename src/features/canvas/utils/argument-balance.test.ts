import { describe, expect, it } from 'vitest'
import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { argumentBalance } from './argument-balance'

const nodes = ['claim', 'proof', 'objection', 'reply', 'weak'].map((id) => ({ id, type: 'text' }) as CanvasNode)
const edge = (source: string, target: string, relation: string) => ({ id: `${source}-${target}`, source, target, data: { relation } }) as CanvasEdge

describe('argumentBalance', () => {
  it('counts each side once and puts unanswered objections first', () => {
    const edges = [edge('proof', 'claim', 'supports'), edge('proof', 'claim', 'supports'), edge('objection', 'claim', 'contradicts'), edge('reply', 'objection', 'contradicts'), edge('proof', 'weak', 'blocks')]
    expect(argumentBalance(nodes, edges)).toEqual([
      { id: 'objection', pro: 0, con: 1, unanswered: 1 },
      { id: 'claim', pro: 1, con: 1, unanswered: 0 },
    ])
  })
  it('ignores self links and missing cards', () => expect(argumentBalance(nodes, [edge('claim', 'claim', 'supports'), edge('gone', 'claim', 'supports')])).toEqual([]))
})
