import { describe, expect, it } from 'vitest'
import type { CanvasNode } from '@/features/canvas/types/nodes'
import { createStickyNote } from '@/features/canvas/utils/node-factory'
import { buildIdeaMap, layoutIdeaMap, type MapWorkspace } from './idea-map'

const note = (id: string, title: string, content = ''): CanvasNode => {
  const base = createStickyNote({ x: 0, y: 0 }, 1)
  return { ...base, id, data: { ...base.data, title, content } } as CanvasNode
}
const workspace = (id: string, name: string, nodes: CanvasNode[]): MapWorkspace => ({ id, name, nodes })

describe('buildIdeaMap', () => {
  const research = workspace('r', 'Research', [note('r1', 'Sources'), note('r2', 'Method')])
  const book = workspace('b', 'Book', [note('b1', 'Chapter 1', 'see [[Research/Sources]] and [[Research/Method]]'), note('b2', 'Chapter 2', 'again [[research/Sources]] and [[Research/Missing card]]')])
  const trip = workspace('t', 'Trip', [note('t1', 'Plan', 'local [[Packing]] and [[Nowhere/Thing]]'), note('t2', 'Packing')])

  it('counts links between workspaces, and which of them point at a real card', () => {
    const map = buildIdeaMap([research, book, trip])
    expect(map.edges).toEqual([{ from: 'b', to: 'r', count: 4, resolved: 3 }])
    expect(map.incoming.get('r')).toBe(4)
  })

  it('ignores links inside the same workspace and links to workspaces that do not exist', () => {
    expect(buildIdeaMap([trip]).edges).toEqual([])
  })

  it('ignores a link from a workspace to itself by name', () => {
    const selfish = workspace('s', 'Solo', [note('s1', 'A', '[[Solo/B]]'), note('s2', 'B')])
    expect(buildIdeaMap([selfish]).edges).toEqual([])
  })

  it('sends a link to the first workspace listed when two share a name', () => {
    const twin = workspace('r2', 'Research', [note('x', 'Sources')])
    expect(buildIdeaMap([research, twin, book]).edges[0]?.to).toBe('r')
  })
})

describe('layoutIdeaMap', () => {
  it('places each workspace once on a circle, bigger for more cards, and a single one in the middle', () => {
    const map = buildIdeaMap([])
    const placed = layoutIdeaMap([{ id: 'a', cardCount: 1 }, { id: 'b', cardCount: 10 }, { id: 'c', cardCount: 5 }], map)
    expect(placed).toHaveLength(3)
    expect(placed.find((p) => p.id === 'b')!.radius).toBeGreaterThan(placed.find((p) => p.id === 'a')!.radius)
    expect(layoutIdeaMap([{ id: 'only', cardCount: 3 }], map, 400)[0]).toMatchObject({ x: 200, y: 200 })
  })
})
