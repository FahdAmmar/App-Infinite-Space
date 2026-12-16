import { describe, expect, it } from 'vitest'
import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { buildCalendar } from './ics-export'
import { whatNext } from './what-next'

const card = (id: string, data: object = {}) =>
  ({ id, type: 'text', position: { x: 0, y: 0 }, data: { title: id, content: '', tags: [], createdAt: 0, updatedAt: 0, ...data } }) as CanvasNode

describe('whatNext', () => {
  it('orders by due date and skips done, blocked and untracked cards', () => {
    const nodes = [card('later', { dueDate: '2027-02-01' }), card('soon', { dueDate: '2027-01-01' }), card('done', { status: 'done' }), card('blocked', { status: 'doing' }), card('note')]
    const edges = [{ id: 'e', source: 'soon', target: 'blocked', data: { relation: 'blocks' } }] as CanvasEdge[]
    expect(whatNext(nodes, edges).map((node) => node.id)).toEqual(['soon', 'later'])
  })
})

describe('buildCalendar', () => {
  it('escapes titles and keeps lines within 75 bytes', () => {
    const calendar = buildCalendar([card('a', { dueDate: '2026-12-31', title: `x;y\r\nBEGIN:VEVENT ${'ع'.repeat(100)}` })], 0)
    const lines = calendar!.text.split('\r\n')
    expect(lines.filter((line) => line === 'BEGIN:VEVENT')).toHaveLength(1)
    expect(calendar!.text).toContain('x\\;y\\nBEGIN')
    expect(calendar!.text).toContain('DTEND;VALUE=DATE:20270101')
    expect(lines.every((line) => new TextEncoder().encode(line).length <= 75)).toBe(true)
  })
  it('returns null without dated cards', () => expect(buildCalendar([card('a')], 0)).toBeNull())
})
