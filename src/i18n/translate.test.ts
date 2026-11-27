import { afterEach, describe, expect, it } from 'vitest'
import { activateLanguage, getLanguage, intlLocale, t, tn } from './translate'

afterEach(() => activateLanguage('en', {}))

describe('t', () => {
  it('returns the English source text when no translation exists', () => {
    expect(t('Never translated')).toBe('Never translated')
  })

  it('fills {name} placeholders and keeps unknown ones visible', () => {
    expect(t('Deleted “{name}”.', { name: 'Plan' })).toBe('Deleted “Plan”.')
    expect(t('Hello {who}', {})).toBe('Hello {who}')
  })

  it('uses the active dictionary and falls back per missing key', () => {
    activateLanguage('ar', { Save: 'حفظ', 'Hello {who}': 'مرحباً {who}' })
    expect(getLanguage()).toBe('ar')
    expect(t('Save')).toBe('حفظ')
    expect(t('Hello {who}', { who: 'سارة' })).toBe('مرحباً سارة')
    expect(t('Cancel')).toBe('Cancel')
  })
})

describe('tn', () => {
  it('picks the singular only for exactly one', () => {
    expect(tn(1, '1 card', '{count} cards')).toBe('1 card')
    expect(tn(0, '1 card', '{count} cards')).toBe('0 cards')
    expect(tn(5, '1 card', '{count} cards')).toBe('5 cards')
  })

  it('passes extra params to both forms', () => {
    expect(tn(2, 'One in “{folder}”.', '{count} in “{folder}”.', { folder: 'A' })).toBe('2 in “A”.')
  })
})

describe('intlLocale', () => {
  it('uses Latin digits in Arabic so numbers match the canvas and zoom readout', () => {
    expect(intlLocale()).toBe('en')
    activateLanguage('ar', {})
    expect(intlLocale()).toBe('ar-u-nu-latn')
    expect(new Intl.NumberFormat(intlLocale()).format(1234)).toMatch(/^1[,٬]234$/)
  })
})
