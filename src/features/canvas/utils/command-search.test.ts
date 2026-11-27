import { describe, expect, it } from 'vitest'
import { arabicKeywordsFor, withArabicKeywords } from './command-keywords-ar'
import { filterCommands, normalizeSearch } from './command-search'

const commands = [
  { id: 'sticky', title: 'Add sticky note', keywords: ['card'] },
  { id: 'image', title: 'Add image…', keywords: ['picture', 'photo'] },
  { id: 'fit', title: 'Fit all content' },
  { id: 'find', title: 'Find on canvas' },
  { id: 'theme', title: 'Switch to light theme' },
  { id: 'open-notes', title: 'Open workspace: Notes' },
]
const ids = (query: string) => filterCommands(commands, query).map((c) => c.id)

describe('filterCommands', () => {
  it('returns everything in the original order for an empty or blank query', () => {
    expect(ids('')).toEqual(commands.map((c) => c.id))
    expect(ids('   ')).toEqual(commands.map((c) => c.id))
  })

  it('ranks titles that start with the query before titles that merely contain it', () => {
    expect(ids('fi')).toEqual(['fit', 'find'])
    expect(ids('note')).toEqual(['sticky', 'open-notes'])
  })

  it('matches a word inside the title and ignores letter case', () => {
    expect(ids('THEME')).toEqual(['theme'])
    expect(ids('light')).toEqual(['theme'])
  })

  it('matches hidden synonyms but ranks them after title matches', () => {
    expect(ids('picture')).toEqual(['image'])
    expect(ids('card')).toEqual(['sticky'])
  })

  it('requires every word of the query to match', () => {
    expect(ids('add image')).toEqual(['image'])
    expect(ids('add zebra')).toEqual([])
  })

  it('finds a workspace by its name after the colon', () => {
    expect(ids('notes')).toEqual(['open-notes'])
    expect(ids('workspace notes')).toEqual(['open-notes'])
  })

  it('returns nothing when nothing matches', () => {
    expect(ids('qqq')).toEqual([])
  })
})

describe('Arabic search', () => {
  it('normalizes hamza forms, diacritics, tatweel, alef maqsura and ta marbuta', () => {
    expect(normalizeSearch('إضافة')).toBe(normalizeSearch('اضافه'))
    expect(normalizeSearch('غداً')).toBe('غدا')
    expect(normalizeSearch('مـــرحبًا')).toBe('مرحبا')
    expect(normalizeSearch('على')).toBe('علي')
    expect(normalizeSearch('Hello')).toBe('hello')
  })

  it('finds a command by an Arabic synonym even without its English words', () => {
    const list = [{ id: 'add-image', title: 'Add image…' }, { id: 'undo', title: 'Undo' }, { id: 'delete', title: 'Delete selection' }].map(withArabicKeywords)
    expect(filterCommands(list, 'صوره').map((c) => c.id)).toEqual(['add-image'])
    expect(filterCommands(list, 'تراجع').map((c) => c.id)).toEqual(['undo'])
    expect(filterCommands(list, 'حذف').map((c) => c.id)).toEqual(['delete'])
  })

  it('gives generated commands (tags, snippets, workspaces) their own synonyms', () => {
    expect(arabicKeywordsFor('tag-design')).toContain('وسم')
    expect(arabicKeywordsFor('open-abc')).toContain('مساحة')
    expect(arabicKeywordsFor('nothing-known')).toEqual([])
  })

  it('keeps the English keywords working next to the Arabic ones', () => {
    const [command] = [{ id: 'add-image', title: 'Add image…', keywords: ['picture'] }].map(withArabicKeywords)
    expect(filterCommands([command!], 'picture')).toHaveLength(1)
  })
})
