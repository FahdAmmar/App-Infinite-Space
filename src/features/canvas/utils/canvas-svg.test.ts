// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import type { CanvasNode } from '../types/nodes'
import { createEdge } from './edge-utils'
import { buildCanvasSvg, isRtlText, wrapText, xmlEscape, type CanvasSvgInput, type ExportPalette } from './canvas-svg'
import { imageFileName, pngScale } from './canvas-export'
import { createChecklist, createGroup, createImageCard, createLinkCard, createShape, createStickyNote, createTextCard, createVideo } from './node-factory'

const palette: ExportPalette = { bg: '#101010', surface: '#202020', line: '#303030', text: '#f0f0f0', muted: '#909090', accent: '#a78bfa' }
const base = (nodes: CanvasNode[], overrides: Partial<CanvasSvgInput> = {}): CanvasSvgInput => ({
  title: 'Board',
  nodes,
  edges: [],
  images: new Map(),
  palette,
  resolveColor: (value) => (value.startsWith('var(') ? '#abcdef' : value),
  measureText: (text, px) => text.length * px * 0.5,
  ...overrides,
})
const parse = (svg: string) => new DOMParser().parseFromString(svg, 'image/svg+xml')

describe('xmlEscape / isRtlText', () => {
  it('escapes markup and removes characters XML forbids', () => {
    expect(xmlEscape('<a href="x">&\'</a>\u0001')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&apos;&lt;/a&gt;')
  })

  it('treats text starting with an Arabic letter as right-to-left', () => {
    expect(isRtlText('مرحباً Hello')).toBe(true)
    expect(isRtlText('Hello مرحباً')).toBe(false)
    expect(isRtlText('123 …')).toBe(false)
  })
})

describe('wrapText', () => {
  const measure = (text: string) => text.length * 10
  it('wraps on word boundaries and keeps explicit line breaks', () => {
    expect(wrapText('aaa bbb ccc', 70, measure)).toEqual(['aaa bbb', 'ccc'])
    expect(wrapText('one\ntwo', 500, measure)).toEqual(['one', 'two'])
  })

  it('breaks a word longer than the line', () => {
    expect(wrapText('abcdefghij', 40, measure)).toEqual(['abcd', 'efgh', 'ij'])
  })
})

describe('buildCanvasSvg', () => {
  it('refuses an empty canvas', () => {
    expect(() => buildCanvasSvg(base([]))).toThrow()
  })

  it('produces well-formed XML sized to the content plus padding', () => {
    const sticky = createStickyNote({ x: 0, y: 0 }, 1)
    const { svg, width, height } = buildCanvasSvg(base([sticky]))
    expect(parse(svg).querySelector('parsererror')).toBeNull()
    expect(width).toBe(232 + 96)
    expect(height).toBe(208 + 96)
  })

  it('draws every card type with its text', () => {
    const sticky = createStickyNote({ x: 0, y: 0 }, 1)
    sticky.data.title = 'Sticky title'
    sticky.data.content = 'Sticky body'
    const text = createTextCard({ x: 400, y: 0 }, 1)
    text.data.content = 'Text body'
    const link = createLinkCard({ x: 800, y: 0 }, 1)
    link.data.url = 'https://example.com/page'
    link.data.title = 'Link title'
    const checklist = createChecklist({ x: 0, y: 400 }, 1)
    checklist.data.items = [
      { id: 'a', text: 'First task', done: false },
      { id: 'b', text: 'Second task', done: true },
    ]
    const shape = createShape({ x: 400, y: 400 }, 1, 'diamond')
    shape.data.label = 'Decision'
    const video = createVideo({ x: 800, y: 400 }, 1)
    video.data.title = 'Talk'
    const { svg } = buildCanvasSvg(base([sticky, text, link, checklist, shape, video]))
    for (const expected of ['Sticky title', 'Sticky body', 'Text body', 'Link title', 'example.com', 'First task', 'Second task', 'Decision', 'Talk']) {
      expect(svg).toContain(expected)
    }
    expect(svg).toContain('<polygon')
    expect(svg).toContain('line-through')
  })

  it('never lets user text break out of the markup', () => {
    const note = createStickyNote({ x: 0, y: 0 }, 1)
    note.data.content = '<script>alert(1)</script><image href="x" onerror="boom">'
    const { svg } = buildCanvasSvg(base([note], { title: '</title><script>x</script>' }))
    expect(svg).not.toContain('<script')
    expect(svg).not.toContain('onerror="boom"')
    expect(parse(svg).querySelector('parsererror')).toBeNull()
  })

  it('aligns Arabic text to the right edge', () => {
    const note = createStickyNote({ x: 0, y: 0 }, 1)
    note.data.content = 'فكرة أولى'
    const { svg } = buildCanvasSvg(base([note]))
    expect(svg).toContain('direction="rtl"')
    expect(svg).toContain('text-anchor="end"')
  })

  it('draws groups underneath the cards they frame', () => {
    const group = createGroup({ x: 0, y: 0 }, 1)
    group.data.label = 'Frame'
    const note = createStickyNote({ x: 0, y: 0 }, 1)
    note.data.content = 'Inside'
    const { svg } = buildCanvasSvg(base([note, group]))
    expect(svg.indexOf('Frame')).toBeLessThan(svg.indexOf('Inside'))
  })

  it('draws connections with arrows, dashes and a label, skipping dangling ones', () => {
    const a = createStickyNote({ x: 0, y: 0 }, 1)
    const b = createStickyNote({ x: 600, y: 0 }, 1)
    const edge = createEdge(a.id, b.id, 'right', 'left', { label: 'leads to', lineStyle: 'dashed', arrow: 'both', color: 'blue' })
    const dangling = createEdge(a.id, 'missing', 'right', 'left')
    const { svg } = buildCanvasSvg(base([a, b], { edges: [edge, dangling] }))
    expect(svg).toContain('leads to')
    expect(svg).toContain('marker-end')
    expect(svg).toContain('marker-start')
    expect(svg).toContain('stroke-dasharray="9 7"')
    expect((svg.match(/<path d="M/g) ?? []).length).toBeGreaterThanOrEqual(1)
    expect(parse(svg).querySelector('parsererror')).toBeNull()
  })

  it('uses a gradient only when the colour has two ends', () => {
    const a = createStickyNote({ x: 0, y: 0 }, 1)
    const b = createStickyNote({ x: 600, y: 0 }, 1)
    const gradient = buildCanvasSvg(base([a, b], { edges: [createEdge(a.id, b.id, 'right', 'left', { color: 'gradient' })], resolveColor: (value) => (value === 'var(--edge-from)' ? '#111111' : '#222222') }))
    expect(gradient.svg).toContain('linearGradient')
    const solid = buildCanvasSvg(base([a, b], { edges: [createEdge(a.id, b.id, 'right', 'left', { color: 'blue' })] }))
    expect(solid.svg).not.toContain('linearGradient')
  })

  it('embeds available pictures and marks missing ones', () => {
    const image = createImageCard({ x: 0, y: 0 }, 1, { imageId: 'img-1', fileName: 'a.png', naturalWidth: 400, naturalHeight: 200, width: 280 })
    const withPicture = buildCanvasSvg(base([image], { images: new Map([['img-1', 'data:image/png;base64,AAAA']]) }))
    expect(withPicture.svg).toContain('href="data:image/png;base64,AAAA"')
    expect(withPicture.height).toBe(140 + 96) // الارتفاع من نسبة الأبعاد: 280 × 200/400
    const without = buildCanvasSvg(base([image]))
    expect(without.svg).toContain('Image unavailable')
  })

  it('truncates text that does not fit its card with an ellipsis', () => {
    const note = createStickyNote({ x: 0, y: 0 }, 1)
    note.data.content = Array.from({ length: 80 }, (_, index) => `word${index}`).join(' ')
    expect(buildCanvasSvg(base([note])).svg).toContain('…')
  })
})

describe('export helpers', () => {
  it('builds safe file names and keeps Arabic', () => {
    expect(imageFileName('Plan: v1/2?', 'png')).toBe('Plan v1 2.png')
    expect(imageFileName('أفكار المشروع', 'svg')).toBe('أفكار المشروع.svg')
    expect(imageFileName('   ', 'svg')).toBe('infinitespace.svg')
  })

  it('doubles resolution normally and shrinks huge canvases under the caps', () => {
    expect(pngScale(1000, 800)).toBe(2)
    const huge = pngScale(20_000, 20_000)
    expect(huge).toBeLessThan(1)
    expect(20_000 * huge * 20_000 * huge).toBeLessThanOrEqual(40_000_000 * 1.001)
    expect(20_000 * huge).toBeLessThanOrEqual(8192)
  })
})
