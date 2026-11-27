import { describe, expect, it } from 'vitest'
import { MAX_SAVED_SEARCHES, createSavedSearch, sanitizeSavedSearches } from './saved-searches'

describe('saved searches', () => {
  it('creates a search named after its query, collapsing whitespace', () => {
    const search = createSavedSearch('  status:doing   due:<7d ')
    expect(search).toMatchObject({ name: 'status:doing due:<7d', query: 'status:doing due:<7d' })
    expect(createSavedSearch('   ')).toBeNull()
  })

  it('drops malformed, empty and duplicate-id entries from storage and caps the count', () => {
    const many = Array.from({ length: MAX_SAVED_SEARCHES + 5 }, (_, index) => ({ id: `s${index}`, name: 'n', query: 'q' }))
    expect(sanitizeSavedSearches('nope')).toEqual([])
    expect(sanitizeSavedSearches([null, 5, { id: 1, query: 'x' }, { id: 'a', query: '  ' }, { id: 'ok', query: 'tag:x' }, { id: 'ok', query: 'tag:y' }])).toEqual([{ id: 'ok', name: 'tag:x', query: 'tag:x' }])
    expect(sanitizeSavedSearches(many)).toHaveLength(MAX_SAVED_SEARCHES)
  })

  it('clips over-long names and queries', () => {
    const [clean] = sanitizeSavedSearches([{ id: 'a', name: 'n'.repeat(500), query: 'q'.repeat(500) }])
    expect(clean?.name).toHaveLength(60)
    expect(clean?.query).toHaveLength(200)
  })
})
