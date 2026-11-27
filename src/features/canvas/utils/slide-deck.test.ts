import { describe, expect, it } from 'vitest'
import type { CanvasNode } from '../types/nodes'
import { createChecklist, createStickyNote } from './node-factory'
import { buildSlideDeckHtml, nodeTexts, safeColor, svgToDataUri, type DeckInput } from './slide-deck'

const palette = { bg: '#0a0a0b', surface: '#111113', line: '#28282d', text: '#f4f4f5', muted: '#8f8f99', accent: '#a78bfa' }
const labels = { previous: 'Previous', next: 'Next', showNotes: 'Show notes', hideNotes: 'Hide notes', notes: 'Notes', noNotes: 'No notes', slides: 'Slides' }
const input = (over: Partial<DeckInput> = {}): DeckInput => ({
  title: 'My <deck>',
  lang: 'en',
  dir: 'ltr',
  palette,
  labels,
  slides: [
    { title: 'Intro', notes: 'Say <b>hello</b>', image: svgToDataUri('<svg xmlns="http://www.w3.org/2000/svg"/>'), text: ['Welcome'] },
    { title: 'Plan', notes: '', image: svgToDataUri('<svg xmlns="http://www.w3.org/2000/svg"/>'), text: [] },
  ],
  ...over,
})

describe('buildSlideDeckHtml', () => {
  it('renders one section per slide and only the first is visible at load', () => {
    const html = buildSlideDeckHtml(input())
    expect(html.match(/<section class="slide"/g)).toHaveLength(2)
    expect(html.match(/<section class="slide"[^>]*hidden/g)).toHaveLength(1)
  })

  it('escapes the title, slide titles and notes so user text cannot inject markup', () => {
    const html = buildSlideDeckHtml(input({ slides: [{ title: '"><script>alert(1)</script>', notes: '<img src=x onerror=alert(1)>', image: svgToDataUri('<svg/>'), text: ['<i>x</i>'] }] }))
    expect(html).not.toContain('<script>alert(1)')
    expect(html).not.toContain('<img src=x')
    expect(html).not.toContain('<i>x</i>')
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
    expect(html).toContain('<title>My &lt;deck&gt;</title>')
  })

  it('makes no network requests and loads nothing external', () => {
    const html = buildSlideDeckHtml(input())
    expect(html).not.toMatch(/<script[^>]+src=/i)
    expect(html).not.toMatch(/<link[^>]+href=/i)
    expect(html).not.toMatch(/https?:\/\//i)
    expect(html.match(/<script>/g)).toHaveLength(1)
  })

  it('carries the language and direction for right-to-left decks', () => {
    expect(buildSlideDeckHtml(input({ lang: 'ar', dir: 'rtl' }))).toContain('<html lang="ar" dir="rtl">')
  })

  it('replaces a hostile palette value instead of writing it into the stylesheet', () => {
    const html = buildSlideDeckHtml(input({ palette: { ...palette, bg: 'red;}</style><script>x</script>' } }))
    expect(html).toContain('--bg:#0a0a0b')
    expect(html).not.toContain('</style><script>x')
  })

  it('keeps notes in a hidden element and gives every slide a text outline for screen readers', () => {
    const html = buildSlideDeckHtml(input())
    expect(html).toContain('<div class="notes" hidden>Say &lt;b&gt;hello&lt;/b&gt;</div>')
    expect(html).toContain('<li>Welcome</li>')
  })

  it('has a print layout that shows every slide', () => {
    expect(buildSlideDeckHtml(input())).toContain('@media print')
  })
})

describe('safeColor', () => {
  it('accepts hex and functional colors only', () => {
    expect(safeColor('#a78bfa', 'x')).toBe('#a78bfa')
    expect(safeColor('rgb(10, 20, 30)', 'x')).toBe('rgb(10, 20, 30)')
    expect(safeColor('url(https://evil)', 'fallback')).toBe('fallback')
    expect(safeColor('red', 'fallback')).toBe('fallback')
  })
})

describe('nodeTexts', () => {
  it('collects visible text from cards and skips empty ones and groups', () => {
    const sticky = { ...createStickyNote({ x: 0, y: 0 }, 1), id: 's', data: { ...createStickyNote({ x: 0, y: 0 }, 1).data, title: 'Idea', content: 'Details' } } as CanvasNode
    const empty = { ...createStickyNote({ x: 0, y: 0 }, 1), id: 'e' } as CanvasNode
    const list = createChecklist({ x: 0, y: 0 }, 1)
    const checklist = { ...list, id: 'c', data: { ...list.data, title: 'Todo', items: [{ id: '1', text: 'Ship', done: true }] } } as CanvasNode
    expect(nodeTexts([sticky, empty, checklist])).toEqual(['Idea — Details', 'Todo — ✓ Ship'])
  })
})
