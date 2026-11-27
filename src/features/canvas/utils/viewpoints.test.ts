import { describe, expect, it, vi } from 'vitest'
import { createCanvasStore } from '@/stores/canvas-store'
import type { Viewpoint } from '../types/viewpoints'
import { VIEWPOINT_LIMITS } from './constants'
import { navigateBack, type FlowLike } from './jump'
import { addViewpointTo, cleanViewpointName, jumpToViewpoint, removeViewpointFrom, renameViewpointIn } from './viewpoints'

const camera = { x: 10, y: 20, zoom: 0.75 }
const saved = (id: string, name = 'View'): Viewpoint => ({ id, name, ...camera })

describe('addViewpointTo', () => {
  it('saves the given camera under a cleaned name, leaving the input list alone', () => {
    const list: Viewpoint[] = []
    const result = addViewpointTo(list, '  My   overview  ', camera, 'id1')
    expect(result).toEqual({ ok: true, id: 'id1', viewpoints: [{ id: 'id1', name: 'My overview', ...camera }] })
    expect(list).toEqual([])
  })

  it('appends after existing views', () => {
    const result = addViewpointTo([saved('a')], 'b', camera, 'b')
    expect(result.ok && result.viewpoints.map((v) => v.id)).toEqual(['a', 'b'])
  })

  it('creates unique ids when none is given', () => {
    const first = addViewpointTo([], 'a', camera)
    const second = addViewpointTo([], 'a', camera)
    expect(first.ok && second.ok && first.id !== second.id).toBe(true)
  })

  it('refuses an empty name with a readable reason', () => {
    const result = addViewpointTo([], '   ', camera)
    expect(result.ok).toBe(false)
    expect(!result.ok && result.reason.length).toBeGreaterThan(0)
  })

  it('refuses a new view past the limit', () => {
    const full = Array.from({ length: VIEWPOINT_LIMITS.max }, (_, i) => saved(`v${i}`))
    const result = addViewpointTo(full, 'one too many', camera)
    expect(result.ok).toBe(false)
    expect(!result.ok && result.reason).toContain(String(VIEWPOINT_LIMITS.max))
  })

  it('shortens an over-long name', () => {
    expect(cleanViewpointName('x'.repeat(500))).toHaveLength(VIEWPOINT_LIMITS.nameMaxLength)
  })
})

describe('renameViewpointIn / removeViewpointFrom', () => {
  const list = [saved('a', 'First'), saved('b', 'Second')]

  it('renames only the matching view', () => {
    const next = renameViewpointIn(list, 'b', '  Renamed ')
    expect(next.map((v) => v.name)).toEqual(['First', 'Renamed'])
  })

  it('returns the same list when nothing would change', () => {
    expect(renameViewpointIn(list, 'b', '   ')).toBe(list)
    expect(renameViewpointIn(list, 'b', 'Second')).toBe(list)
    expect(renameViewpointIn(list, 'missing', 'x')).toBe(list)
  })

  it('removes a view, and ignores an unknown id', () => {
    expect(removeViewpointFrom(list, 'a').map((v) => v.id)).toEqual(['b'])
    expect(removeViewpointFrom(list, 'missing')).toBe(list)
  })
})

describe('jumpToViewpoint', () => {
  it('moves the camera and records where we came from so Back returns', () => {
    const view = { x: 0, y: 0, zoom: 1 }
    const flow: FlowLike = {
      getViewport: () => ({ ...view }),
      fitView: vi.fn(),
      setViewport: vi.fn((next) => {
        Object.assign(view, next)
        return true
      }),
    }
    const store = createCanvasStore()
    jumpToViewpoint(flow, store, { x: -300, y: 40, zoom: 0.5 })
    expect(view).toEqual({ x: -300, y: 40, zoom: 0.5 })
    expect(navigateBack(flow, store)).toBe(true)
    expect(view).toEqual({ x: 0, y: 0, zoom: 1 })
  })
})
