import { describe, expect, it } from 'vitest'
import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { createStickyNote } from './node-factory'
import { DAY_MS } from './review'
import { buildWeeklyReview, weeklySteps } from './weekly-review'

const TODAY = '2026-11-18'
const NOW = Date.UTC(2026, 10, 18, 12)
const card = (id: string, extra: Record<string, unknown> = {}, updatedDaysAgo = 1): CanvasNode => {
  const base = createStickyNote({ x: 0, y: 0 }, 1)
  return { ...base, id, data: { ...base.data, title: id, content: '', tags: [], createdAt: 1, updatedAt: NOW - updatedDaysAgo * DAY_MS, ...extra } } as CanvasNode
}

describe('buildWeeklyReview', () => {
  const nodes = [
    card('late', { dueDate: '2026-11-10' }),
    card('lateDone', { dueDate: '2026-11-10', status: 'done' }, 2),
    card('soon', { dueDate: '2026-11-22' }),
    card('far', { dueDate: '2026-12-30' }),
    card('old', {}, 45),
    card('oldDone', { status: 'done' }, 45),
    card('fresh', { status: 'done' }, 2),
  ]
  const review = buildWeeklyReview(nodes, [{ id: 'e', source: 'late', target: 'soon' } as CanvasEdge], NOW, TODAY)

  it('lists overdue and upcoming cards by due date, skipping finished ones', () => {
    expect(review.overdueIds).toEqual(['late'])
    expect(review.upcomingIds).toEqual(['soon'])
  })

  it('lists forgotten cards, unconnected cards and what was finished this week', () => {
    expect(review.forgottenIds).toEqual(['old'])
    expect(review.unconnectedIds).toEqual(expect.arrayContaining(['far', 'old', 'fresh']))
    expect(review.unconnectedIds).not.toContain('late')
    expect(review.doneThisWeekIds).toEqual(['fresh', 'lateDone'])
  })
})

describe('weeklySteps', () => {
  it('skips empty steps, shows the Inbox only when something waits, and always ends with the summary', () => {
    const empty = { overdueIds: [], upcomingIds: [], forgottenIds: [], unconnectedIds: [], doneThisWeekIds: [] }
    expect(weeklySteps(empty, 0)).toEqual(['summary'])
    expect(weeklySteps({ ...empty, overdueIds: ['a'], forgottenIds: ['b'] }, 3)).toEqual(['inbox', 'overdue', 'forgotten', 'summary'])
  })
})
