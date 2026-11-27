import { describe, expect, it } from 'vitest'
import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { findMatches } from './find'
import { createStickyNote, createTextCard } from './node-factory'

const TODAY = '2026-11-18'
const note = (id: string, title: string, extra: Record<string, unknown> = {}, tags: string[] = [], y = 0): CanvasNode => {
  const base = createStickyNote({ x: 0, y: 0 }, 1)
  return { ...base, id, position: { x: 0, y }, data: { ...base.data, title, content: '', tags, ...extra } } as CanvasNode
}
const edge = (source: string, target: string): CanvasEdge => ({ id: `${source}-${target}`, source, target } as CanvasEdge)

const nodes = [
  note('a', 'Launch plan', { status: 'doing', dueDate: '2026-11-20' }, ['work'], 0),
  note('b', 'Taxes', { status: 'done', dueDate: '2026-11-01' }, ['home'], 100),
  note('c', 'Overdue thing', { dueDate: '2026-11-10' }, ['work'], 200),
  note('d', 'Far away', { dueDate: '2027-02-01' }, [], 300),
  note('e', 'Loose idea', {}, [], 400),
  { ...createTextCard({ x: 0, y: 0 }, 1), id: 'f', position: { x: 0, y: 500 } } as CanvasNode,
]
const run = (query: string, edges: CanvasEdge[] = []) => findMatches(nodes, query, edges, TODAY)

describe('advanced search', () => {
  it('filters by status', () => {
    expect(run('status:doing')).toEqual(['a'])
    expect(run('status:open')).toEqual(['a', 'c', 'd', 'e', 'f'])
  })

  it('filters by due state and by relative ranges', () => {
    expect(run('due:overdue')).toEqual(['c'])
    expect(run('due:<7d')).toEqual(['a', 'b', 'c'])
    expect(run('due:>7d')).toEqual(['d'])
    expect(run('due:none')).toEqual(['e', 'f'])
    expect(run('due:friday')).toEqual(['a'])
  })

  it('combines filters, words and tags with AND', () => {
    expect(run('tag:work due:<7d')).toEqual(['a', 'c'])
    expect(run('launch status:doing')).toEqual(['a'])
    expect(run('#work status:doing')).toEqual(['a'])
    expect(run('launch status:done')).toEqual([])
  })

  it('negates a filter and understands has:connection', () => {
    const edges = [edge('a', 'b')]
    expect(run('has:connection', edges)).toEqual(['a', 'b'])
    expect(run('-has:connection type:note', edges)).toEqual(['c', 'd', 'e'])
  })

  it('filters by type aliases', () => {
    expect(run('type:text')).toEqual(['f'])
    expect(run('type:note status:done')).toEqual(['b'])
  })

  it('treats an unknown key or value as an ordinary word, never a silent filter', () => {
    expect(run('status:foo')).toEqual([])
    expect(run('colour:red')).toEqual([])
  })

  it('keeps the old plain-text and #tag behaviour untouched', () => {
    expect(run('plan')).toEqual(['a'])
    expect(run('#home')).toEqual(['b'])
  })
})
