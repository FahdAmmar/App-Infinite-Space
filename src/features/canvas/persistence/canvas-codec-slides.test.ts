import { describe, expect, it } from 'vitest'
import type { CanvasNode } from '../types/nodes'
import { createGroup } from '../utils/node-factory'
import { SLIDE_NOTES_MAX_LENGTH } from '../utils/constants'
import { deserializeCanvas, serializeCanvas } from './canvas-codec'

const viewport = { x: 0, y: 0, zoom: 1 }
const roundTrip = (data: Record<string, unknown>) => {
  const base = createGroup({ x: 0, y: 0 }, 1)
  const node = { ...base, id: 'g', data: { ...base.data, ...data } } as CanvasNode
  return deserializeCanvas(JSON.parse(JSON.stringify(serializeCanvas([node], [], viewport)))).nodes[0]
}

describe('slide notes and order in the codec', () => {
  it('keeps notes and a manual order through save and load', () => {
    const node = roundTrip({ notes: 'Open with the story', slide: 3 })
    expect(node?.type === 'group' && node.data.notes).toBe('Open with the story')
    expect(node?.type === 'group' && node.data.slide).toBe(3)
  })

  it('truncates oversized notes and drops blank notes', () => {
    const long = roundTrip({ notes: 'x'.repeat(SLIDE_NOTES_MAX_LENGTH + 500) })
    expect(long?.type === 'group' && long.data.notes?.length).toBe(SLIDE_NOTES_MAX_LENGTH)
    expect(roundTrip({ notes: '   ' })?.data).not.toHaveProperty('notes')
  })

  it('drops hostile or out-of-range order values', () => {
    for (const bad of [-1, 1.5, 10_000, '2', null, Number.NaN, Number.POSITIVE_INFINITY, {}]) {
      expect(roundTrip({ slide: bad })?.data).not.toHaveProperty('slide')
    }
  })

  it('reads an old group without notes or order as before', () => {
    const node = roundTrip({})
    expect(node?.data).not.toHaveProperty('notes')
    expect(node?.data).not.toHaveProperty('slide')
  })
})
