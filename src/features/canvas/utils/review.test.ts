import { describe, expect, it } from 'vitest'
import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { createGroup, createTextCard } from './node-factory'
import { buildReview, DAY_MS, daysSince, pickResurface } from './review'

const NOW = 1_000 * DAY_MS

function card(id: string, ageDays: number, extra: Partial<{ title: string; content: string; status: 'none' | 'doing' | 'done' }> = {}): CanvasNode {
  const base = createTextCard({ x: 0, y: 0 }, NOW - ageDays * DAY_MS)
  return { ...base, id, data: { ...base.data, title: extra.title ?? id, content: extra.content ?? '', ...(extra.status ? { status: extra.status } : {}) } }
}

const edge = (source: string, target: string): CanvasEdge => ({ id: `${source}-${target}`, source, target }) as CanvasEdge

describe('buildReview', () => {
  it('lists forgotten cards oldest first and skips fresh, done, and group nodes', () => {
    const group = createGroup({ x: 0, y: 0 }, NOW - 500 * DAY_MS)
    const nodes = [card('new', 2), card('mid', 40), card('old', 200), card('finished', 300, { status: 'done' }), { ...group, id: 'g' }]
    const review = buildReview(nodes, [], NOW, 30)
    expect(review.staleIds).toEqual(['old', 'mid'])
    expect(review.cards).toBe(4)
  })

  it('treats the threshold as inclusive and respects different windows', () => {
    const nodes = [card('edge', 30), card('younger', 29)]
    expect(buildReview(nodes, [], NOW, 30).staleIds).toEqual(['edge'])
    expect(buildReview(nodes, [], NOW, 14).staleIds).toEqual(['edge', 'younger'])
    expect(buildReview(nodes, [], NOW, 90).staleIds).toEqual([])
  })

  it('finds cards without arrows or idea links', () => {
    const nodes = [card('a', 1), card('b', 1), card('c', 1), card('d', 1)]
    expect(buildReview(nodes, [edge('a', 'b')], NOW, 30).loneIds).toEqual(['c', 'd'])
  })

  it('counts [[idea links]] as connections in both directions', () => {
    const nodes = [card('a', 1, { content: 'see [[Target]]' }), card('t', 1, { title: 'Target' }), card('x', 1)]
    expect(buildReview(nodes, [], NOW, 30).loneIds).toEqual(['x'])
  })

  it('does not count a self-link as a connection', () => {
    expect(buildReview([card('a', 1, { title: 'Me', content: '[[Me]]' })], [], NOW, 30).loneIds).toEqual(['a'])
  })
})

describe('pickResurface', () => {
  const summary = { cards: 5, staleIds: ['s1', 's2', 's3', 's4'], loneIds: ['l1'] }

  it('draws from the older half of the forgotten cards', () => {
    expect(pickResurface(summary, () => 0, null)).toBe('s1')
    expect(pickResurface(summary, () => 0.999, null)).toBe('s2')
  })

  it('avoids repeating the previous pick when there are alternatives', () => {
    expect(pickResurface(summary, () => 0, 's1')).toBe('s2')
  })

  it('falls back to unconnected cards, and to nothing when there is nothing', () => {
    expect(pickResurface({ cards: 1, staleIds: [], loneIds: ['l1'] }, () => 0.5, null)).toBe('l1')
    expect(pickResurface({ cards: 0, staleIds: [], loneIds: [] }, () => 0.5, null)).toBeNull()
  })

  it('keeps the only candidate even if it was just shown', () => {
    expect(pickResurface({ cards: 1, staleIds: ['only'], loneIds: [] }, () => 0, 'only')).toBe('only')
  })
})

describe('daysSince', () => {
  it('counts whole days and never goes negative', () => {
    expect(daysSince(NOW - 3.9 * DAY_MS, NOW)).toBe(3)
    expect(daysSince(NOW + DAY_MS, NOW)).toBe(0)
  })
})
