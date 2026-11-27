import { describe, expect, it } from 'vitest'
import { addDays, dueBadgeText, dueState, daysBetween, formatDue, isValidDueDate, todayKey, weekStart } from './due-dates'

describe('isValidDueDate', () => {
  it('accepts real calendar dates only', () => {
    expect(isValidDueDate('2026-11-07')).toBe(true)
    expect(isValidDueDate('2028-02-29')).toBe(true)
    expect(isValidDueDate('2027-02-29')).toBe(false)
    expect(isValidDueDate('2026-13-01')).toBe(false)
    expect(isValidDueDate('2026-11-31')).toBe(false)
    expect(isValidDueDate('2026-1-7')).toBe(false)
    expect(isValidDueDate('2026-11-07T10:00')).toBe(false)
    expect(isValidDueDate(20261107)).toBe(false)
    expect(isValidDueDate('1969-12-31')).toBe(false)
  })
})

describe('date arithmetic', () => {
  it('adds days across month, year, and leap-day boundaries', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('counts days between dates, even across a daylight-saving change', () => {
    expect(daysBetween('2026-11-07', '2026-11-10')).toBe(3)
    expect(daysBetween('2026-11-10', '2026-11-07')).toBe(-3)
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2)
    expect(daysBetween('2026-10-24', '2026-10-26')).toBe(2)
  })

  it('starts the week on Monday', () => {
    expect(weekStart('2026-11-07')).toBe('2026-11-02') // Saturday
    expect(weekStart('2026-11-02')).toBe('2026-11-02') // Monday
    expect(weekStart('2026-11-08')).toBe('2026-11-02') // Sunday
  })

  it('reads today from the local calendar', () => {
    const noon = new Date(2026, 10, 7, 12, 0, 0).getTime()
    expect(todayKey(noon)).toBe('2026-11-07')
    expect(todayKey(new Date(2026, 10, 7, 23, 59, 59).getTime())).toBe('2026-11-07')
    expect(todayKey(new Date(2026, 10, 8, 0, 0, 1).getTime())).toBe('2026-11-08')
  })
})

describe('dueState', () => {
  const today = '2026-11-07'
  it('classifies by distance from today', () => {
    expect(dueState('2026-11-06', false, today)).toBe('overdue')
    expect(dueState('2026-11-07', false, today)).toBe('today')
    expect(dueState('2026-11-08', false, today)).toBe('soon')
    expect(dueState('2026-11-10', false, today)).toBe('soon')
    expect(dueState('2026-11-11', false, today)).toBe('later')
  })

  it('never calls a finished card late or urgent', () => {
    expect(dueState('2026-01-01', true, today)).toBe('done')
    expect(dueState('2026-11-07', true, today)).toBe('done')
  })
})

describe('formatting', () => {
  const today = '2026-11-07'
  it('uses words for the days around today and short dates otherwise', () => {
    expect(formatDue('2026-11-07', today)).toBe('Today')
    expect(formatDue('2026-11-08', today)).toBe('Tomorrow')
    expect(formatDue('2026-11-06', today)).toBe('Yesterday')
    expect(formatDue('2026-11-20', today)).toBe('Nov 20')
    expect(formatDue('2027-01-05', today)).toBe('Jan 5, 2027')
  })

  it('says overdue in words so lateness never depends on color', () => {
    expect(dueBadgeText('2026-11-01', 'overdue', today)).toBe('Overdue · Nov 1')
    expect(dueBadgeText('2026-11-12', 'later', today)).toBe('Nov 12')
  })
})
