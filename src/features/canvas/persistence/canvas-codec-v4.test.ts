import { describe, expect, it } from 'vitest'
import type { CanvasNode, GroupContainer } from '../types/nodes'
import type { Viewpoint } from '../types/viewpoints'
import { VIEWPOINT_LIMITS } from '../utils/constants'
import { COLLAPSED_GROUP_HEIGHT, setGroupsCollapsed } from '../utils/group-collapse'
import { createGroup } from '../utils/node-factory'
import { deserializeCanvas, sanitizeViewpoints, serializeCanvas } from './canvas-codec'

const viewport = { x: 0, y: 0, zoom: 1 }
const group = (id: string): GroupContainer => ({ ...createGroup({ x: 0, y: 0 }, 1), id, position: { x: 0, y: 0 }, width: 600, height: 400 })
const json = (value: unknown) => JSON.parse(JSON.stringify(value)) as ReturnType<typeof serializeCanvas>
const view = (id: string, name = 'Overview'): Viewpoint => ({ id, name, x: 10, y: -20, zoom: 0.5 })

describe('collapsed groups in schema version 4', () => {
  it('survives a save and reload with its size and state', () => {
    const nodes = setGroupsCollapsed([group('g')], new Set(['g']), true, 3)
    const back = deserializeCanvas(json(serializeCanvas(nodes, [], viewport)), 5).nodes[0] as GroupContainer
    expect(back.data.collapsed).toBe(true)
    expect(back.data.expandedHeight).toBe(400)
    expect(back.height).toBe(COLLAPSED_GROUP_HEIGHT)
  })

  it('keeps the bar height even though it is below the normal minimum', () => {
    const nodes = setGroupsCollapsed([group('g')], new Set(['g']), true)
    expect((deserializeCanvas(json(serializeCanvas(nodes, [], viewport)), 5).nodes[0] as GroupContainer).height).toBe(COLLAPSED_GROUP_HEIGHT)
  })

  it('treats a group with no collapsed field as open (old files)', () => {
    const back = deserializeCanvas(json(serializeCanvas([group('g')], [], viewport)), 5).nodes[0] as GroupContainer
    expect(back.data.collapsed).toBeUndefined()
    expect(back.height).toBe(400)
  })

  it('opens a group whose collapsed state cannot be restored instead of trapping it as a bar', () => {
    for (const expandedHeight of [undefined, 'tall', Number.NaN, null]) {
      const stored = json(serializeCanvas([group('g')], [], viewport))
      const raw = stored.nodes[0] as { data: Record<string, unknown>; height: number }
      raw.data.collapsed = true
      raw.data.expandedHeight = expandedHeight
      raw.height = COLLAPSED_GROUP_HEIGHT
      const back = deserializeCanvas(stored, 5).nodes[0] as GroupContainer
      expect(back.data.collapsed).toBeUndefined()
      expect(back.data.expandedHeight).toBeUndefined()
      expect(back.height).toBeGreaterThanOrEqual(180) // الحد الأدنى لارتفاع المجموعة المفتوحة
    }
  })

  it('clamps an absurd expanded height into the allowed range', () => {
    const stored = json(serializeCanvas([group('g')], [], viewport))
    const raw = stored.nodes[0] as { data: Record<string, unknown> }
    raw.data.collapsed = true
    raw.data.expandedHeight = 9_999_999
    const back = deserializeCanvas(stored, 5).nodes[0] as GroupContainer
    expect(back.data.expandedHeight).toBeLessThan(9_999_999)
  })

  it('ignores a collapsed flag that is not exactly true', () => {
    const stored = json(serializeCanvas([group('g')], [], viewport))
    const raw = stored.nodes[0] as { data: Record<string, unknown> }
    raw.data.collapsed = 'true'
    raw.data.expandedHeight = 300
    expect((deserializeCanvas(stored, 5).nodes[0] as GroupContainer).data.collapsed).toBeUndefined()
  })
})

describe('saved views in schema version 4', () => {
  it('round-trips through JSON', () => {
    const views = [view('a', 'Overview'), view('b', 'العنوان')]
    const back = deserializeCanvas(json(serializeCanvas([], [], viewport, views)), 5)
    expect(back.viewpoints).toEqual(views)
    expect(back.discardedCount).toBe(0)
  })

  it('writes nothing when there are no views (older shape stays the same)', () => {
    expect('viewpoints' in serializeCanvas([], [], viewport)).toBe(false)
    expect('viewpoints' in serializeCanvas([], [], viewport, [])).toBe(false)
    expect(deserializeCanvas(serializeCanvas([], [], viewport), 5).viewpoints).toEqual([])
  })

  it('reads canvases saved before views existed', () => {
    const old = { ...serializeCanvas([], [], viewport), schemaVersion: 3 as const }
    expect(deserializeCanvas(old, 5).viewpoints).toEqual([])
  })

  it('drops damaged entries, counts them, and keeps the good ones', () => {
    const stored = json(serializeCanvas([], [], viewport))
    stored.viewpoints = [view('ok'), null, 'x', { id: '', name: 'n', x: 0, y: 0, zoom: 1 }, { id: 'nan', name: 'n', x: Number.NaN, y: 0, zoom: 1 }, { id: 'str', name: 'n', x: '0', y: 0, zoom: 1 }, view('ok')]
    const back = deserializeCanvas(stored, 5)
    expect(back.viewpoints.map((v) => v.id)).toEqual(['ok'])
    expect(back.discardedCount).toBe(6)
  })

  it('ignores a views field that is not a list', () => {
    for (const bad of ['views', 5, {}, true]) {
      const stored = json(serializeCanvas([], [], viewport))
      ;(stored as { viewpoints?: unknown }).viewpoints = bad
      expect(deserializeCanvas(stored, 5).viewpoints).toEqual([])
    }
  })

  it('clamps names and numbers into range', () => {
    const { viewpoints } = sanitizeViewpoints([{ id: 'a', name: `  ${'x'.repeat(500)}  `, x: 1e12, y: -1e12, zoom: 500 }])
    expect(viewpoints[0]?.name.length).toBeLessThanOrEqual(VIEWPOINT_LIMITS.nameMaxLength)
    expect(Math.abs(viewpoints[0]?.x ?? 0)).toBeLessThan(1e12)
    expect(Math.abs(viewpoints[0]?.y ?? 0)).toBeLessThan(1e12)
    expect(viewpoints[0]?.zoom).toBeLessThan(500)
  })

  it('keeps at most the allowed number and counts the rest as damaged', () => {
    const many = Array.from({ length: VIEWPOINT_LIMITS.max + 5 }, (_, i) => view(`v${i}`))
    const result = sanitizeViewpoints(many)
    expect(result.viewpoints).toHaveLength(VIEWPOINT_LIMITS.max)
    expect(result.discarded).toBe(5)
  })

  it('never lets an object with prototype tricks through as a view', () => {
    const hostile = JSON.parse('{"__proto__":{"polluted":true},"id":"p","name":"n","x":1,"y":2,"zoom":1}')
    const { viewpoints } = sanitizeViewpoints([hostile])
    expect(viewpoints[0]).toEqual({ id: 'p', name: 'n', x: 1, y: 2, zoom: 1 })
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })
})

describe('mixed canvases', () => {
  it('keeps nodes intact when only the views are damaged', () => {
    const nodes: CanvasNode[] = [group('g')]
    const stored = json(serializeCanvas(nodes, [], viewport))
    stored.viewpoints = [42]
    const back = deserializeCanvas(stored, 5)
    expect(back.nodes).toHaveLength(1)
    expect(back.discardedCount).toBe(1)
  })
})
