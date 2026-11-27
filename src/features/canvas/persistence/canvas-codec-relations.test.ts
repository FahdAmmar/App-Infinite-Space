import { describe, expect, it } from 'vitest'
import { EDGE_RELATIONS } from '../types/edges'
import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { DEFAULT_EDGE_DATA } from '../utils/constants'
import { deserializeCanvas, serializeCanvas } from './canvas-codec'

const sticky = (id: string, x: number): CanvasNode =>
  ({ id, type: 'sticky', position: { x, y: 0 }, data: { text: id, color: 'yellow', createdAt: 1, updatedAt: 1 } }) as unknown as CanvasNode

const edgeWith = (relation: unknown): CanvasEdge =>
  ({ id: 'e1', type: 'connection', source: 'a', target: 'b', sourceHandle: 'right', targetHandle: 'left', data: { ...DEFAULT_EDGE_DATA, relation } }) as unknown as CanvasEdge

const viewport = { x: 0, y: 0, zoom: 1 }

describe('typed connections in the codec', () => {
  it.each(EDGE_RELATIONS)('keeps the %s meaning through save and load', (relation) => {
    const stored = serializeCanvas([sticky('a', 0), sticky('b', 300)], [edgeWith(relation)], viewport)
    const decoded = deserializeCanvas(JSON.parse(JSON.stringify(stored)))
    expect(decoded.edges[0]?.data?.relation).toBe(relation)
  })

  it('drops an unknown or hostile meaning instead of keeping it', () => {
    for (const hostile of ['explodes', '__proto__', 42, null, { toString: 'x' }]) {
      const stored = serializeCanvas([sticky('a', 0), sticky('b', 300)], [edgeWith(hostile)], viewport)
      const decoded = deserializeCanvas(JSON.parse(JSON.stringify(stored)))
      expect(decoded.edges).toHaveLength(1)
      expect(decoded.edges[0]?.data).not.toHaveProperty('relation')
    }
  })

  it('reads an old edge without a meaning as a plain connection', () => {
    const stored = serializeCanvas([sticky('a', 0), sticky('b', 300)], [edgeWith(undefined)], viewport)
    expect(deserializeCanvas(JSON.parse(JSON.stringify(stored))).edges[0]?.data).not.toHaveProperty('relation')
  })
})
