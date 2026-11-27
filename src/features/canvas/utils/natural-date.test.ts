import { describe, expect, it } from 'vitest'
import { parseNaturalDate } from './natural-date'

// الأربعاء 18 نوفمبر 2026
const TODAY = '2026-11-18'
const parse = (text: string) => parseNaturalDate(text, TODAY)?.date ?? null

describe('parseNaturalDate: English', () => {
  it('reads today, tomorrow and the day after', () => {
    expect(parse('today')).toBe('2026-11-18')
    expect(parse('Tomorrow')).toBe('2026-11-19')
    expect(parse('day after tomorrow')).toBe('2026-11-20')
  })

  it('reads a weekday as the next one after today, and next as the following week', () => {
    expect(parse('friday')).toBe('2026-11-20')
    expect(parse('wednesday')).toBe('2026-11-25')
    expect(parse('next friday')).toBe('2026-11-27')
    expect(parse('next monday')).toBe('2026-11-23')
    expect(parse('due fri')).toBe('2026-11-20')
  })

  it('reads relative amounts', () => {
    expect(parse('in 3 days')).toBe('2026-11-21')
    expect(parse('in two weeks')).toBe('2026-12-02')
    expect(parse('in a month')).toBe('2026-12-18')
    expect(parse('next week')).toBe('2026-11-23')
    expect(parse('end of month')).toBe('2026-11-30')
  })

  it('clamps month arithmetic to the last day of the target month', () => {
    expect(parseNaturalDate('in 1 month', '2026-01-31')?.date).toBe('2026-02-28')
  })

  it('reads absolute dates and rolls a past day-month into next year', () => {
    expect(parse('2026-12-24')).toBe('2026-12-24')
    expect(parse('Nov 25')).toBe('2026-11-25')
    expect(parse('25 november')).toBe('2026-11-25')
    expect(parse('nov 5')).toBe('2027-11-05')
    expect(parse('2026-02-31')).toBeNull()
  })

  it('finds a date at the end of a sentence, not in the middle', () => {
    expect(parse('call Sara friday')).toBe('2026-11-20')
    expect(parse('march of the penguins')).toBeNull()
    expect(parse('sun tzu')).toBeNull()
    expect(parse('hello')).toBeNull()
    expect(parse('')).toBeNull()
  })
})

describe('parseNaturalDate: Arabic', () => {
  it('reads today and tomorrow with or without diacritics', () => {
    expect(parse('اليوم')).toBe('2026-11-18')
    expect(parse('غداً')).toBe('2026-11-19')
    expect(parse('غدا')).toBe('2026-11-19')
    expect(parse('بعد غد')).toBe('2026-11-20')
  })

  it('reads weekdays and القادم', () => {
    expect(parse('الخميس')).toBe('2026-11-19')
    expect(parse('الجمعة')).toBe('2026-11-20')
    expect(parse('الأحد القادم')).toBe('2026-11-29')
    expect(parse('موعد الأربعاء')).toBe('2026-11-25')
  })

  it('reads relative amounts, including dual forms and Arabic-Indic digits', () => {
    expect(parse('بعد يومين')).toBe('2026-11-20')
    expect(parse('بعد أسبوعين')).toBe('2026-12-02')
    expect(parse('بعد ٣ أيام')).toBe('2026-11-21')
    expect(parse('بعد 2 اسابيع')).toBe('2026-12-02')
    expect(parse('بعد شهر')).toBe('2026-12-18')
    expect(parse('الأسبوع القادم')).toBe('2026-11-23')
  })

  it('reads a month name and finds a date after other words', () => {
    expect(parse('25 نوفمبر')).toBe('2026-11-25')
    expect(parse('قابل سارة الجمعة')).toBe('2026-11-20')
    expect(parse('مرحبا بالعالم')).toBeNull()
  })
})
