// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { UI_STORAGE_KEY } from './language'
import { readSavedLanguage } from './saved-language'

afterEach(() => localStorage.clear())

describe('readSavedLanguage', () => {
  it('defaults to English when nothing is saved', () => {
    expect(readSavedLanguage()).toBe('en')
  })

  it('reads the language from the persisted ui settings', () => {
    localStorage.setItem(UI_STORAGE_KEY, JSON.stringify({ state: { language: 'ar' }, version: 1 }))
    expect(readSavedLanguage()).toBe('ar')
  })

  it('ignores unknown languages and corrupt JSON', () => {
    localStorage.setItem(UI_STORAGE_KEY, JSON.stringify({ state: { language: 'xx' } }))
    expect(readSavedLanguage()).toBe('en')
    localStorage.setItem(UI_STORAGE_KEY, '{not json')
    expect(readSavedLanguage()).toBe('en')
  })
})
