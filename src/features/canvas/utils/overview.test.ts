import { describe, expect, it } from 'vitest'
import type { CanvasNode } from '../types/nodes'
import { withLocked, withStatus } from './card-flags'
import { createEdge } from './edge-utils'
import { createChecklist, createGroup, createStickyNote } from './node-factory'
import { buildOverview } from './overview'

const sticky = (id: string, x: number, y: number, extra: Partial<CanvasNode> = {}): CanvasNode =>
  ({ ...createStickyNote({ x: 0, y: 0 }, 1), id, position: { x, y }, ...extra }) as CanvasNode

describe('buildOverview', () => {
  it('describes an empty canvas', () => {
    const overview = buildOverview([], [])
    expect(overview.cards).toBe(0)
    expect(overview.groups).toEqual([])
    expect(overview.progress.tracked).toBe(0)
    expect(overview.unconnectedIds).toEqual([])
  })

  it('counts statuses, locked cards, checklist items and the busiest tags', () => {
    const tagged = sticky('a', 0, 0)
    const taggedCard = { ...tagged, data: { ...tagged.data, tags: ['launch', 'ui'] } } as CanvasNode
    const list = { ...createChecklist({ x: 0, y: 0 }, 1), id: 'c', position: { x: 0, y: 200 } }
    const checklistCard = { ...list, data: { ...list.data, tags: ['launch'], items: [{ id: '1', text: 'x', done: true }, { id: '2', text: 'y', done: false }] } } as CanvasNode
    const nodes = [
      withStatus(taggedCard, 'done', 2),
      withLocked(withStatus(sticky('b', 300, 0), 'doing', 2), true, 2),
      sticky('d', 600, 0),
      checklistCard,
    ]
    const overview = buildOverview(nodes, [])
    expect(overview.cards).toBe(4)
    expect(overview.status).toEqual({ none: 2, doing: 1, done: 1 })
    expect(overview.locked).toBe(1)
    expect(overview.checklist).toEqual({ done: 1, total: 2 })
    expect(overview.tags[0]).toEqual({ tag: 'launch', count: 2 })
  })

  it('lists unconnected cards and counts connections', () => {
    const nodes = [sticky('a', 0, 0), sticky('b', 300, 0), sticky('lonely', 600, 0)]
    const overview = buildOverview(nodes, [createEdge('a', 'b', 'right', 'left')])
    expect(overview.connections).toBe(1)
    expect(overview.unconnectedIds).toEqual(['lonely'])
  })

  it('reports each group with its own progress, in reading order', () => {
    const lower = { ...createGroup({ x: 0, y: 0 }, 1), id: 'low', position: { x: 0, y: 500 }, data: { ...createGroup({ x: 0, y: 0 }, 1).data, label: 'Later' } }
    const upper = { ...createGroup({ x: 0, y: 0 }, 1), id: 'up', position: { x: 0, y: 0 }, data: { ...createGroup({ x: 0, y: 0 }, 1).data, label: 'Now' } }
    const member = withStatus(sticky('m', 10, 10, { parentId: 'up' }), 'done', 2)
    const overview = buildOverview([lower, upper, member], [])
    expect(overview.groups.map((group) => group.label)).toEqual(['Now', 'Later'])
    expect(overview.groups[0]?.progress.percent).toBe(100)
    expect(overview.groups[1]?.cards).toBe(0)
  })
})
