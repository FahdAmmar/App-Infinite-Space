import { describe, expect, it } from 'vitest'
import { forceLayout } from './force-layout'

const frame = { width: 900, height: 560 }
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)

describe('forceLayout', () => {
  it('returns the same positions for the same input', () => {
    const ids = ['a', 'b', 'c', 'd']
    const links = [{ from: 'a', to: 'b' }, { from: 'b', to: 'c' }]
    expect([...forceLayout(ids, links, frame)]).toEqual([...forceLayout(ids, links, frame)])
  })

  it('keeps every card finite and inside the frame', () => {
    const ids = Array.from({ length: 60 }, (_, i) => `n${i}`)
    const links = ids.slice(1).map((id, i) => ({ from: ids[i] ?? '', to: id }))
    for (const point of forceLayout(ids, links, frame).values()) {
      expect(Number.isFinite(point.x) && Number.isFinite(point.y)).toBe(true)
      expect(point.x).toBeGreaterThanOrEqual(0)
      expect(point.x).toBeLessThanOrEqual(frame.width)
      expect(point.y).toBeGreaterThanOrEqual(0)
      expect(point.y).toBeLessThanOrEqual(frame.height)
    }
  })

  it('places linked cards closer together than unlinked ones', () => {
    const pts = forceLayout(['a', 'b', 'c', 'd'], [{ from: 'a', to: 'b' }, { from: 'c', to: 'd' }], frame)
    const get = (id: string) => pts.get(id)!
    expect(dist(get('a'), get('b'))).toBeLessThan(dist(get('a'), get('c')))
  })

  it('does not stack cards on top of each other', () => {
    const pts = [...forceLayout(['a', 'b', 'c'], [], frame).values()]
    expect(dist(pts[0]!, pts[1]!)).toBeGreaterThan(20)
    expect(dist(pts[1]!, pts[2]!)).toBeGreaterThan(20)
  })

  it('handles zero, one, and links to unknown ids', () => {
    expect(forceLayout([], [], frame).size).toBe(0)
    expect(forceLayout(['solo'], [], frame).get('solo')).toEqual({ x: 450, y: 280 })
    expect(forceLayout(['a', 'b'], [{ from: 'a', to: 'ghost' }], frame).size).toBe(2)
  })
})
