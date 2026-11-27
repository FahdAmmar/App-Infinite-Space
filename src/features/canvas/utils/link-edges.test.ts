import { describe, expect, it } from 'vitest'
import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { createEdge } from './edge-utils'
import { createGroup, createTextCard } from './node-factory'
import { deriveLinkEdges, isLinkEdge, LINK_EDGE_PREFIX, MAX_LINK_EDGES } from './link-edges'

function text(id: string, title: string, content = '', at = { x: 0, y: 0 }, createdAt = 1): CanvasNode {
  const card = createTextCard(at, createdAt)
  return { ...card, id, data: { ...card.data, title, content } }
}

describe('deriveLinkEdges', () => {
  it('draws one line from the card holding [[Name]] to the card it names', () => {
    const nodes = [text('a', 'Quick capture', 'Builds on [[Onboarding]]', { x: 400, y: 0 }), text('b', 'Onboarding', '', { x: 0, y: 0 })]
    const lines = deriveLinkEdges(nodes, [])
    expect(lines).toHaveLength(1)
    expect(lines[0]).toMatchObject({ id: `${LINK_EDGE_PREFIX}a:b`, type: 'wikilink', source: 'a', target: 'b', selectable: false, deletable: false })
    expect(isLinkEdge(lines[0]!)).toBe(true)
  })

  it('picks handle sides facing the target (target on the left of the source)', () => {
    const nodes = [text('a', 'A', '[[B]]', { x: 800, y: 0 }), text('b', 'B', '', { x: 0, y: 0 })]
    expect(deriveLinkEdges(nodes, [])[0]).toMatchObject({ sourceHandle: 'left', targetHandle: 'right' })
  })

  it('merges repeated links and links written in different cases into a single line', () => {
    const nodes = [text('a', 'A', '[[b]] again [[ B ]]'), text('b', 'B')]
    expect(deriveLinkEdges(nodes, [])).toHaveLength(1)
  })

  it('keeps a line for each direction when two cards name each other', () => {
    const nodes = [text('a', 'A', '[[B]]'), text('b', 'B', '[[A]]')]
    expect(deriveLinkEdges(nodes, []).map((edge) => edge.id).sort()).toEqual([`${LINK_EDGE_PREFIX}a:b`, `${LINK_EDGE_PREFIX}b:a`])
  })

  it('draws nothing for unresolved names, self references, or a pair that already has a real connection', () => {
    const nodes = [text('a', 'A', '[[Missing]] [[A]] [[B]]'), text('b', 'B')]
    const real: CanvasEdge[] = [createEdge('b', 'a', 'left', 'right')]
    expect(deriveLinkEdges(nodes, real)).toEqual([])
    expect(deriveLinkEdges([text('a', 'A', '[[Missing]] [[A]]')], [])).toEqual([])
  })

  it('never draws to or from a group (groups have no handles)', () => {
    const group = createGroup({ x: 0, y: 0 }, 1)
    const named: CanvasNode = { ...group, id: 'g', data: { ...group.data, label: 'Research' } }
    const nodes = [text('a', 'A', '[[Research]]'), named]
    expect(deriveLinkEdges(nodes, [])).toEqual([])
  })

  it('does not modify the nodes or edges it reads', () => {
    const nodes = [text('a', 'A', '[[B]]'), text('b', 'B')]
    const snapshot = JSON.stringify(nodes)
    deriveLinkEdges(nodes, [])
    expect(JSON.stringify(nodes)).toBe(snapshot)
  })

  it('stops at the cap so a huge canvas cannot fill the screen with lines', () => {
    const hub = text('hub', 'Hub')
    const spokes = Array.from({ length: MAX_LINK_EDGES + 20 }, (_, i) => text(`s${i}`, `S${i}`, '[[Hub]]'))
    expect(deriveLinkEdges([hub, ...spokes], [])).toHaveLength(MAX_LINK_EDGES)
  })
})
