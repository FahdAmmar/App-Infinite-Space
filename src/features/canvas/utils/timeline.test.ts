import { describe, expect, it } from 'vitest'
import type { CanvasNode } from '../types/nodes'
import { withDueDate, withStatus } from './card-flags'
import { createChecklist, createGroup, createStickyNote } from './node-factory'
import { buildTimeline, MAX_WEEKS, MIN_WEEKS } from './timeline'

const TODAY = '2026-11-07' // Saturday; this week starts Monday 2026-11-02

const dated = (id: string, due: string | null, status: 'none' | 'doing' | 'done' = 'none', y = 0): CanvasNode =>
  withStatus(withDueDate({ ...createStickyNote({ x: 0, y }, 1), id, position: { x: 0, y } }, due, 2), status, 2)

describe('buildTimeline', () => {
  it('shows at least the current week and the next ones, even with nothing dated', () => {
    const timeline = buildTimeline([dated('a', null)], TODAY)
    expect(timeline.weeks).toHaveLength(MIN_WEEKS)
    expect(timeline.weeks[0]?.start).toBe('2026-11-02')
    expect(timeline.weeks[0]?.isCurrent).toBe(true)
    expect(timeline.undated).toBe(1)
    expect(timeline.weeks.every((week) => week.items.length === 0)).toBe(true)
  })

  it('puts late unfinished cards in their own overdue column, oldest first', () => {
    const timeline = buildTimeline([dated('newer', '2026-11-05', 'none', 0), dated('older', '2026-10-01', 'doing', 100)], TODAY)
    expect(timeline.overdue.map((item) => item.id)).toEqual(['older', 'newer'])
    expect(timeline.overdue.every((item) => item.state === 'overdue')).toBe(true)
  })

  it('places cards in the week of their due date, in date order', () => {
    const timeline = buildTimeline([dated('b', '2026-11-12', 'none', 0), dated('a', '2026-11-08', 'none', 100), dated('c', '2026-11-16', 'none', 200)], TODAY)
    expect(timeline.weeks[0]?.items.map((item) => item.id)).toEqual(['a'])
    expect(timeline.weeks[1]?.items.map((item) => item.id)).toEqual(['b'])
    expect(timeline.weeks[2]?.items.map((item) => item.id)).toEqual(['c'])
  })

  it('widens to the last due date but never past the cap, sending the rest to later', () => {
    const far = buildTimeline([dated('x', '2027-02-01')], TODAY)
    expect(far.weeks.length).toBeGreaterThan(MIN_WEEKS)
    const farther = buildTimeline([dated('y', '2028-01-01')], TODAY)
    expect(farther.weeks).toHaveLength(MAX_WEEKS)
    expect(farther.later.map((item) => item.id)).toEqual(['y'])
  })

  it('keeps cards finished this week visible but counts older finished ones instead', () => {
    const timeline = buildTimeline([dated('now', '2026-11-04', 'done'), dated('old', '2026-10-01', 'done')], TODAY)
    expect(timeline.weeks[0]?.items.map((item) => item.id)).toEqual(['now'])
    expect(timeline.weeks[0]?.items[0]?.state).toBe('done')
    expect(timeline.doneEarlier).toBe(1)
    expect(timeline.overdue).toEqual([])
  })

  it('ignores groups and treats a fully ticked checklist as finished', () => {
    const list = createChecklist({ x: 0, y: 0 }, 1)
    const finished = withDueDate({ ...list, id: 'k', data: { ...list.data, items: [{ id: '1', text: 'x', done: true }] } } as CanvasNode, '2026-10-01', 2)
    const timeline = buildTimeline([{ ...createGroup({ x: 0, y: 0 }, 1), id: 'g' }, finished], TODAY)
    expect(timeline.overdue).toEqual([])
    expect(timeline.doneEarlier).toBe(1)
    expect(timeline.undated).toBe(0)
  })

  it('labels weeks with readable dates', () => {
    expect(buildTimeline([], TODAY).weeks[1]?.label).toBe('Nov 9 – Nov 15')
  })

  it('writes week ranges as plain dates even when a boundary is today or tomorrow', () => {
    const sunday = buildTimeline([], '2026-11-08') // آخر أيام الأسبوع الحالي: اليوم
    expect(sunday.weeks[0]?.label).toBe('Nov 2 – Nov 8')
    const saturday = buildTimeline([], '2026-11-07')
    expect(saturday.weeks[1]?.label).toBe('Nov 9 – Nov 15')
    const monday = buildTimeline([], '2026-11-08')
    expect(monday.weeks[1]?.label).toBe('Nov 9 – Nov 15') // بدايته غداً: لا كلمة Tomorrow
  })
})
