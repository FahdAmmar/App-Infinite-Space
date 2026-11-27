import { describe, expect, it } from 'vitest'
import type { CanvasNode } from '../types/nodes'
import { createChecklist, createShape, createTextCard } from './node-factory'
import {
  applyWikiSuggestion,
  buildNameIndex,
  extractWikiTargets,
  getNodeMentions,
  linkableName,
  normalizeLinkName,
  parseWikiTarget,
  resolveLocalCard,
  resolveWikiTarget,
  suggestCards,
  wikiQueryAt,
} from './wiki-links'

function text(id: string, title: string, content = '', createdAt = 1): CanvasNode {
  const card = createTextCard({ x: 0, y: 0 }, createdAt)
  return { ...card, id, data: { ...card.data, title, content } }
}

describe('extractWikiTargets', () => {
  it('finds every link and ignores empty or broken ones', () => {
    expect(extractWikiTargets('see [[Alpha]] and [[ Beta  ]], not [[]] or [[a\nb]] or [[open')).toEqual(['Alpha', 'Beta'])
  })

  it('does not treat markdown links as wiki links', () => {
    expect(extractWikiTargets('[x](https://a.example) [y]')).toEqual([])
  })
})

describe('parseWikiTarget', () => {
  it('splits workspace and card on the first slash', () => {
    expect(parseWikiTarget('Research / Interview notes')).toEqual({ workspace: 'Research', card: 'Interview notes' })
    expect(parseWikiTarget('Research/A/B')).toEqual({ workspace: 'Research', card: 'A/B' })
  })

  it('keeps a plain name or a lone slash as a card name', () => {
    expect(parseWikiTarget('Alpha')).toEqual({ workspace: null, card: 'Alpha' })
    expect(parseWikiTarget('/Alpha')).toEqual({ workspace: null, card: '/Alpha' })
    expect(parseWikiTarget('Alpha/')).toEqual({ workspace: null, card: 'Alpha/' })
  })
})

describe('name resolution', () => {
  const nodes = [text('b', 'Same name', '', 5), text('a', 'same   NAME', '', 2), text('c', 'Other')]

  it('ignores case and repeated spaces, and the oldest card wins a duplicate name', () => {
    expect(normalizeLinkName('  Same   Name ')).toBe('same name')
    expect(resolveLocalCard(nodes, 'SAME name')).toBe('a')
  })

  it('reuses the index for the same array', () => {
    expect(buildNameIndex(nodes)).toBe(buildNameIndex(nodes))
  })

  it('refuses names that cannot be written as a link', () => {
    const bracket = text('x', 'has [brackets]')
    expect(linkableName(bracket)).toBe('')
    expect(resolveLocalCard([bracket], 'has [brackets]')).toBeNull()
  })

  it('distinguishes local, other-workspace, and missing targets', () => {
    expect(resolveWikiTarget(nodes, 'Other')).toEqual({ kind: 'local', id: 'c' })
    expect(resolveWikiTarget(nodes, 'Plans/Roadmap')).toEqual({ kind: 'workspace', workspace: 'Plans', card: 'Roadmap' })
    expect(resolveWikiTarget(nodes, 'Nothing')).toEqual({ kind: 'missing', name: 'Nothing' })
  })

  it('prefers a local card whose name contains a slash', () => {
    const slashy = text('s', 'A/B')
    expect(resolveWikiTarget([slashy], 'a/b')).toEqual({ kind: 'local', id: 's' })
  })

  it('names shapes and checklists too', () => {
    const shape = { ...createShape({ x: 0, y: 0 }, 1), id: 'sh' }
    shape.data.label = 'Decision'
    const list = { ...createChecklist({ x: 0, y: 0 }, 1), id: 'cl' }
    list.data.title = 'Packing'
    expect(resolveLocalCard([shape, list], 'decision')).toBe('sh')
    expect(resolveLocalCard([shape, list], 'packing')).toBe('cl')
  })
})

describe('getNodeMentions', () => {
  const alpha = text('alpha', 'Alpha', 'plain')
  const beta = text('beta', 'Beta', 'builds on [[alpha]] and [[Gamma]] and [[Plans/Roadmap]] and [[Beta]]')
  const delta = text('delta', 'Delta', '[[Alpha]] again, [[ALPHA]]')
  const nodes = [alpha, beta, delta]

  it('lists the cards that mention a card, once each', () => {
    const { mentionedIn } = getNodeMentions('alpha', nodes)
    expect(mentionedIn.map((entry) => entry.id)).toEqual(['beta', 'delta'])
  })

  it('lists outgoing links with their resolution and skips self-mentions', () => {
    const { mentions } = getNodeMentions('beta', nodes)
    expect(mentions.map((entry) => entry.resolution.kind)).toEqual(['local', 'missing', 'workspace'])
  })

  it('does not credit a card that never was the target', () => {
    expect(getNodeMentions('delta', nodes).mentionedIn).toEqual([])
  })

  it('counts a link written in a checklist item', () => {
    const list = createChecklist({ x: 0, y: 0 }, 1)
    list.data.items = [{ id: 'i', text: 'read [[Alpha]]', done: false }]
    expect(getNodeMentions('alpha', [alpha, { ...list, id: 'cl' }]).mentionedIn.map((entry) => entry.id)).toEqual(['cl'])
  })
})

describe('suggestions while typing', () => {
  const nodes = [text('1', 'Apple pie'), text('2', 'Pineapple'), text('3', 'Banana'), text('4', 'apple pie', '', 9), text('5', '')]

  it('puts names that start with the query first, then names that contain it', () => {
    expect(suggestCards(nodes, 'app', null).map((item) => item.name)).toEqual(['Apple pie', 'Pineapple'])
  })

  it('excludes the current card, empty names and duplicates, and respects the limit', () => {
    expect(suggestCards(nodes, '', '3').map((item) => item.name)).not.toContain('Banana')
    expect(suggestCards(nodes, '', null, 2)).toHaveLength(2)
  })
})

describe('wikiQueryAt and applyWikiSuggestion', () => {
  it('detects an open link before the caret', () => {
    expect(wikiQueryAt('see [[Al', 8)).toEqual({ start: 4, query: 'Al' })
    expect(wikiQueryAt('see [[]] done', 13)).toBeNull()
    expect(wikiQueryAt('no link', 7)).toBeNull()
    expect(wikiQueryAt('[[a\nb', 5)).toBeNull()
  })

  it('completes the link and moves the caret after it', () => {
    expect(applyWikiSuggestion('see [[Al', 8, 4, 'Alpha')).toEqual({ text: 'see [[Alpha]]', caret: 13 })
  })

  it('does not double the closing brackets', () => {
    expect(applyWikiSuggestion('x [[Al]] y', 6, 2, 'Alpha')).toEqual({ text: 'x [[Alpha]] y', caret: 11 })
  })
})
