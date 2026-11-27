import { describe, expect, it } from 'vitest'
import type { CanvasNode } from '../types/nodes'
import { FIND_MATCH_CLASS, markFindMatches } from './find-marks'
import { createStickyNote } from './node-factory'

const sticky = (id: string, title: string): CanvasNode => {
  const base = createStickyNote({ x: 0, y: 0 }, 1)
  return { ...base, id, data: { ...base.data, title } } as CanvasNode
}

describe('markFindMatches', () => {
  const a = sticky('a', 'Alpha')
  const b = sticky('b', 'Beta')

  it('marks only the matching cards, with new objects, and keeps any class they already had', () => {
    const marked = markFindMatches([{ ...a, className: 'is-dimmed' }, b], new Set(['a']))
    expect(marked[0]?.className).toBe(`is-dimmed ${FIND_MATCH_CLASS}`)
    expect(marked[1]).toBe(b)
  })

  it('returns the same array when nothing matches, so a closed search costs nothing', () => {
    const nodes = [a, b]
    expect(markFindMatches(nodes, new Set())).toBe(nodes)
  })

  it('does not mutate the cards it reads', () => {
    markFindMatches([a], new Set(['a']))
    expect(a.className).toBeUndefined()
  })
})
