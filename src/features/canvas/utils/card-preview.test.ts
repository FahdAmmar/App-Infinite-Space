import { describe, expect, it } from 'vitest'
import type { CanvasNode } from '../types/nodes'
import { PREVIEW_SNIPPET_MAX, cardPreview } from './card-preview'
import { createChecklist, createStickyNote } from './node-factory'

describe('cardPreview', () => {
  it('flattens the body, keeps tags, status and due date', () => {
    const base = createStickyNote({ x: 0, y: 0 }, 1)
    const node = { ...base, data: { ...base.data, title: 'Idea', content: 'line one\n\nline   two', tags: ['a', 'b'], status: 'doing', dueDate: '2026-12-01' } } as CanvasNode
    expect(cardPreview(node)).toMatchObject({ title: 'Idea', snippet: 'line one line two', tags: ['a', 'b'], status: 'doing', due: '2026-12-01' })
  })

  it('shortens a long body with an ellipsis within the limit', () => {
    const base = createStickyNote({ x: 0, y: 0 }, 1)
    const long = { ...base, data: { ...base.data, content: 'x'.repeat(500) } } as CanvasNode
    const { snippet } = cardPreview(long)
    expect(snippet).toHaveLength(PREVIEW_SNIPPET_MAX)
    expect(snippet.endsWith('…')).toBe(true)
  })

  it('shows checklist items with their state, and caps tags at four', () => {
    const base = createChecklist({ x: 0, y: 0 }, 1)
    const node = { ...base, data: { ...base.data, tags: ['1', '2', '3', '4', '5'], items: [{ id: 'a', text: 'milk', done: true }, { id: 'b', text: 'eggs', done: false }] } } as CanvasNode
    const preview = cardPreview(node)
    expect(preview.snippet).toBe('✓ milk ○ eggs')
    expect(preview.tags).toHaveLength(4)
  })
})
