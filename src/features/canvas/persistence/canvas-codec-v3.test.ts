import { describe, expect, it } from 'vitest'
import { READABLE_CANVAS_VERSIONS } from '@/services/persistence/storage-adapter'
import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { withDueDate } from '../utils/card-flags'
import { createEdge } from '../utils/edge-utils'
import { createGroup, createStickyNote } from '../utils/node-factory'
import { deserializeCanvas, serializeCanvas } from './canvas-codec'

const viewport = { x: 0, y: 0, zoom: 1 }
const roundTrip = (nodes: CanvasNode[], edges: CanvasEdge[] = []) => deserializeCanvas(JSON.parse(JSON.stringify(serializeCanvas(nodes, edges, viewport))), 5)
const sticky = (id: string) => ({ ...createStickyNote({ x: 0, y: 0 }, 1), id })

describe('schema version 3 fields', () => {
  it('keeps a card due date through save and load', () => {
    const { nodes } = roundTrip([withDueDate(sticky('a'), '2026-12-24', 2)])
    expect(nodes[0]?.data.dueDate).toBe('2026-12-24')
  })

  it('drops an invalid due date instead of inventing one, and stores none by default', () => {
    for (const bad of ['2026-02-31', '24/12/2026', 20261224, null, {}, '']) {
      const raw = { ...serializeCanvas([sticky('a')], [], viewport), nodes: [{ ...serializeCanvas([sticky('a')], [], viewport).nodes[0] as object, data: { ...sticky('a').data, dueDate: bad } }] }
      expect(deserializeCanvas(raw, 5).nodes[0]?.data.dueDate).toBeUndefined()
    }
    expect('dueDate' in (roundTrip([sticky('a')]).nodes[0]?.data ?? {})).toBe(false)
  })

  it('never gives a group a due date', () => {
    const group = { ...createGroup({ x: 0, y: 0 }, 1), id: 'g' }
    const raw = serializeCanvas([group], [], viewport)
    const tampered = { ...raw, nodes: [{ ...(raw.nodes[0] as { data: object }), data: { ...group.data, dueDate: '2026-12-24' } }] }
    expect(deserializeCanvas(tampered, 5).nodes[0]?.data.dueDate).toBeUndefined()
  })

  it('keeps a smart column on a group, including "none" (the to-do column), and ignores junk', () => {
    for (const column of ['none', 'doing', 'done'] as const) {
      const group = { ...createGroup({ x: 0, y: 0 }, 1), id: 'g', data: { ...createGroup({ x: 0, y: 0 }, 1).data, column } }
      expect(roundTrip([group]).nodes[0]?.data).toMatchObject({ column })
    }
    const plain = { ...createGroup({ x: 0, y: 0 }, 1), id: 'g' }
    expect('column' in (roundTrip([plain]).nodes[0]?.data ?? {})).toBe(false)
    const raw = serializeCanvas([plain], [], viewport)
    const junk = { ...raw, nodes: [{ ...(raw.nodes[0] as { data: object }), data: { ...plain.data, column: 'archived' } }] }
    expect('column' in (deserializeCanvas(junk, 5).nodes[0]?.data ?? {})).toBe(false)
  })

  it('keeps the blocks relation on a connection and writes nothing for a plain one', () => {
    const nodes = [sticky('a'), sticky('b')]
    const blocking: CanvasEdge = { ...createEdge('a', 'b', 'right', 'left'), data: { ...createEdge('a', 'b', 'right', 'left').data, relation: 'blocks' } as CanvasEdge['data'] }
    expect(roundTrip(nodes, [blocking]).edges[0]?.data?.relation).toBe('blocks')
    expect('relation' in (roundTrip(nodes, [createEdge('a', 'b', 'right', 'left')]).edges[0]?.data ?? {})).toBe(false)
    const raw = serializeCanvas(nodes, [blocking], viewport)
    const junk = { ...raw, edges: [{ ...(raw.edges[0] as { data: object }), data: { ...blocking.data, relation: 'rules' } }] }
    expect('relation' in (deserializeCanvas(junk, 5).edges[0]?.data ?? {})).toBe(false)
  })

  it('still reads canvases saved by versions 1 and 2 unchanged, and writes version 4', () => {
    expect(READABLE_CANVAS_VERSIONS).toEqual([1, 2, 3, 4])
    for (const schemaVersion of [1, 2] as const) {
      const old = { ...serializeCanvas([sticky('a')], [], viewport), schemaVersion }
      const out = deserializeCanvas(old, 5)
      expect(out.nodes).toHaveLength(1)
      expect(out.discardedCount).toBe(0)
    }
    expect(serializeCanvas([], [], viewport).schemaVersion).toBe(4)
  })
})
