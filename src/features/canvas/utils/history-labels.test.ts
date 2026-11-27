import { describe, expect, it } from 'vitest'
import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { describeChange } from './history-labels'

const node = (id: string, x = 0, y = 0, extra: Partial<CanvasNode> = {}): CanvasNode =>
  ({ id, type: 'sticky', position: { x, y }, data: { text: id, color: 'yellow' }, ...extra }) as CanvasNode
const edge = (id: string): CanvasEdge => ({ id, source: 'a', target: 'b' }) as CanvasEdge

describe('describeChange', () => {
  it('names adding one or many cards', () => {
    expect(describeChange({ nodes: [], edges: [] }, { nodes: [node('a')], edges: [] })).toBe('Added a card')
    expect(describeChange({ nodes: [], edges: [] }, { nodes: [node('a'), node('b')], edges: [] })).toBe('Added 2 cards')
  })

  it('names a card added together with its connection', () => {
    expect(describeChange({ nodes: [node('a')], edges: [] }, { nodes: [node('a'), node('b')], edges: [edge('e')] })).toBe('Added a connected card')
  })

  it('names deletions before anything else', () => {
    expect(describeChange({ nodes: [node('a'), node('b')], edges: [edge('e')] }, { nodes: [node('a')], edges: [] })).toBe('Deleted a card')
  })

  it('names connection changes', () => {
    const base = [node('a'), node('b')]
    expect(describeChange({ nodes: base, edges: [] }, { nodes: base, edges: [edge('e')] })).toBe('Connected two cards')
    expect(describeChange({ nodes: base, edges: [edge('e')] }, { nodes: base, edges: [] })).toBe('Removed a connection')
  })

  it('distinguishes moving, resizing and editing', () => {
    const a = node('a')
    expect(describeChange({ nodes: [a], edges: [] }, { nodes: [{ ...a, position: { x: 50, y: 0 } }], edges: [] })).toBe('Moved a card')
    expect(describeChange({ nodes: [a], edges: [] }, { nodes: [{ ...a, width: 400 }], edges: [] })).toBe('Resized a card')
    expect(describeChange({ nodes: [a], edges: [] }, { nodes: [{ ...a, data: { text: 'new', color: 'yellow' } } as unknown as CanvasNode], edges: [] })).toBe('Edited a card')
  })

  it('falls back to a generic label when nothing recognisable changed', () => {
    expect(describeChange({ nodes: [], edges: [] }, { nodes: [], edges: [] })).toBe('Changed the canvas')
  })

  it('names collapsing and expanding groups instead of calling them a resize', () => {
    const open = (id: string): CanvasNode => ({ id, type: 'group', position: { x: 0, y: 0 }, width: 600, height: 400, data: { label: id, color: 'neutral' } }) as CanvasNode
    const shut = (id: string): CanvasNode => ({ id, type: 'group', position: { x: 0, y: 0 }, width: 600, height: 44, data: { label: id, color: 'neutral', collapsed: true, expandedHeight: 400 } }) as CanvasNode
    expect(describeChange({ nodes: [open('g')], edges: [] }, { nodes: [shut('g')], edges: [] })).toBe('Collapsed a group')
    expect(describeChange({ nodes: [shut('g')], edges: [] }, { nodes: [open('g')], edges: [] })).toBe('Expanded a group')
    expect(describeChange({ nodes: [open('a'), open('b')], edges: [] }, { nodes: [shut('a'), shut('b')], edges: [] })).toBe('Collapsed 2 groups')
    expect(describeChange({ nodes: [open('a'), shut('b')], edges: [] }, { nodes: [shut('a'), open('b')], edges: [] })).toBe('Collapsed and expanded groups')
  })
})
