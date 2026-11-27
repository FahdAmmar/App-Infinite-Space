import { describe, expect, it } from 'vitest'
import { boundingRect, computeGuides, GUIDE_MAX_CANDIDATES } from './alignment-guides'

const rect = (x: number, y: number, width = 100, height = 60) => ({ x, y, width, height })

describe('computeGuides', () => {
  it('reports nothing when there are no neighbours', () => {
    expect(computeGuides(rect(0, 0), [], 6)).toEqual({ lines: [], dx: 0, dy: 0 })
  })

  it('snaps the left edge to a neighbour within the threshold and draws a vertical line', () => {
    const result = computeGuides(rect(203, 400), [rect(200, 0)], 6)
    expect(result.dx).toBe(-3)
    expect(result.dy).toBe(0)
    const line = result.lines.find((l) => l.axis === 'x' && l.position === 200)
    expect(line).toBeDefined()
    // الخط يمتد من أعلى البطاقتين إلى أسفلهما
    expect(line?.from).toBe(0)
    expect(line?.to).toBe(460)
  })

  it('aligns centres as well as edges', () => {
    // مركز المتحرك 250 ومركز الجار 250 بعد إزاحة 2
    const result = computeGuides(rect(202, 300, 96, 60), [rect(200, 0, 100, 60)], 6)
    expect(Math.abs(result.dx)).toBeLessThanOrEqual(6)
    expect(result.lines.some((l) => l.axis === 'x')).toBe(true)
  })

  it('ignores neighbours outside the threshold', () => {
    const result = computeGuides(rect(0, 0), [rect(500, 500)], 6)
    expect(result.lines).toEqual([])
    expect(result.dx).toBe(0)
    expect(result.dy).toBe(0)
  })

  it('snaps both axes independently', () => {
    const result = computeGuides(rect(104, 203), [rect(100, 200)], 6)
    expect(result.dx).toBe(-4)
    expect(result.dy).toBe(-3)
    expect(result.lines.map((l) => l.axis).sort()).toContain('x')
    expect(result.lines.map((l) => l.axis).sort()).toContain('y')
  })

  it('merges neighbours that share one line into a single longer line', () => {
    const result = computeGuides(rect(100, 150), [rect(100, 0), rect(100, 400)], 6)
    const lines = result.lines.filter((l) => l.axis === 'x' && l.position === 100)
    expect(lines).toHaveLength(1)
    expect(lines[0]?.from).toBe(0)
    expect(lines[0]?.to).toBe(460)
  })

  it('does nothing for a non-positive threshold or an oversized neighbour list', () => {
    expect(computeGuides(rect(0, 0), [rect(0, 100)], 0).lines).toEqual([])
    const many = Array.from({ length: GUIDE_MAX_CANDIDATES + 1 }, (_, i) => rect(i * 300, 0))
    expect(computeGuides(rect(0, 0), many, 6)).toEqual({ lines: [], dx: 0, dy: 0 })
  })
})

describe('boundingRect', () => {
  it('returns null for an empty list', () => {
    expect(boundingRect([])).toBeNull()
  })

  it('covers every rectangle', () => {
    expect(boundingRect([rect(0, 0, 10, 10), rect(20, 30, 10, 10)])).toEqual({ x: 0, y: 0, width: 30, height: 40 })
  })
})
