import { describe, expect, it } from 'vitest'
import type { CanvasNode } from '@/features/canvas/types/nodes'
import { createEdge } from '@/features/canvas/utils/edge-utils'
import { createGroup, createStickyNote } from '@/features/canvas/utils/node-factory'
import { buildCardGraph, cardKey } from './card-graph'
import type { MapWorkspace } from './idea-map'

const note = (id: string, title: string, content = ''): CanvasNode => {
  const base = createStickyNote({ x: 0, y: 0 }, 1)
  return { ...base, id, data: { ...base.data, title, content } } as CanvasNode
}
const workspace = (id: string, name: string, nodes: CanvasNode[], edges: MapWorkspace['edges'] = []): MapWorkspace => ({ id, name, nodes, edges })

describe('buildCardGraph', () => {
  const research = workspace('r', 'Research', [note('r1', 'Sources'), note('r2', 'Method')])
  const book = workspace('b', 'Book', [note('b1', 'Chapter 1', 'see [[Research/Sources]]'), note('b2', 'Chapter 2', 'after [[Chapter 1]]'), note('b3', 'Loose idea')])

  it('draws a line for a cross-workspace link and for a local link, between the right cards', () => {
    const graph = buildCardGraph([research, book])
    const keys = graph.links.map((link) => [link.from, link.to])
    expect(keys).toContainEqual([cardKey('b', 'b1'), cardKey('r', 'r1')])
    expect(keys).toContainEqual([cardKey('b', 'b2'), cardKey('b', 'b1')])
    expect(graph.links.every((link) => link.kind === 'link')).toBe(true)
  })

  it('leaves out cards with no line unless asked, and counts each card\'s lines', () => {
    const graph = buildCardGraph([research, book])
    expect(graph.cards.map((card) => card.nodeId).sort()).toEqual(['b1', 'b2', 'r1'])
    expect(graph.cards.find((card) => card.nodeId === 'b1')?.degree).toBe(2)
    expect(buildCardGraph([research, book], { includeUnlinked: true }).cards).toHaveLength(5)
  })

  it('uses real connections too, and a connection wins over a link between the same two cards', () => {
    const ws = workspace('w', 'W', [note('a', 'A', '[[B]]'), note('b', 'B')], [createEdge('a', 'b', 'right', 'left')])
    const graph = buildCardGraph([ws])
    expect(graph.links).toHaveLength(1)
    expect(graph.links[0]?.kind).toBe('connection')
  })

  it('draws nothing for unresolved links, self links, unknown workspaces or groups', () => {
    const group = createGroup({ x: 0, y: 0 }, 1)
    const frame: CanvasNode = { ...group, id: 'g', data: { ...group.data, label: 'Frame' } }
    const ws = workspace('w', 'W', [note('a', 'A', '[[Missing]] [[A]] [[Nowhere/Card]] [[Frame]]'), frame])
    expect(buildCardGraph([ws]).links).toEqual([])
    expect(buildCardGraph([ws], { includeUnlinked: true }).cards.map((card) => card.nodeId)).toEqual(['a'])
  })

  it('keeps the same card id in two workspaces apart', () => {
    const one = workspace('one', 'One', [note('same', 'Same', '[[Two/Same]]')])
    const two = workspace('two', 'Two', [note('same', 'Same')])
    const graph = buildCardGraph([one, two])
    expect(graph.cards.map((card) => card.key).sort()).toEqual([cardKey('one', 'same'), cardKey('two', 'same')])
  })

  it('keeps the most connected cards when the cap is exceeded and says how many were left out', () => {
    const hub = note('hub', 'Hub')
    const spokes = Array.from({ length: 10 }, (_, i) => note(`s${i}`, `S${i}`, '[[Hub]]'))
    const graph = buildCardGraph([workspace('w', 'W', [hub, ...spokes])], { cap: 4 })
    expect(graph.cards).toHaveLength(4)
    expect(graph.cards[0]?.nodeId).toBe('hub')
    expect(graph.omitted).toBe(7)
    expect(graph.links.every((link) => graph.cards.some((card) => card.key === link.from) && graph.cards.some((card) => card.key === link.to))).toBe(true)
  })

  it('is deterministic', () => {
    expect(JSON.stringify(buildCardGraph([research, book]))).toBe(JSON.stringify(buildCardGraph([research, book])))
  })
})
