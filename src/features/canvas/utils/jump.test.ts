import { afterEach, describe, expect, it, vi } from 'vitest'
import { createCanvasStore } from '@/stores/canvas-store'
import { createStickyNote } from './node-factory'
import { createGroup } from './node-factory'
import { isCollapsedGroup } from './group-collapse'
import { jumpToCard, navigateBack, navigateForward, type FlowLike } from './jump'

function setup() {
  const view = { x: 0, y: 0, zoom: 1 }
  const flow: FlowLike = {
    getViewport: () => ({ ...view }),
    // «القفز» يحرّك الكاميرا فعلاً كي يختلف المكان قبل القفز وبعده
    fitView: vi.fn(() => {
      view.x -= 500
      return true
    }),
    setViewport: vi.fn((next) => {
      Object.assign(view, next)
      return true
    }),
  }
  const a = { ...createStickyNote({ x: 0, y: 0 }, 1), id: 'a', selected: true }
  const b = { ...createStickyNote({ x: 900, y: 0 }, 1), id: 'b' }
  const store = createCanvasStore({ initialNodes: [a, b] })
  return { flow, store, view }
}

describe('jumpToCard / navigateBack', () => {
  it('records the place you left, selects the target, and Back restores view and selection', () => {
    const { flow, store, view } = setup()
    jumpToCard(flow, store, 'b')
    expect(store.getState().nodes.filter((node) => node.selected).map((node) => node.id)).toEqual(['b'])
    expect(view.x).toBe(-500)
    expect(navigateBack(flow, store)).toBe(true)
    expect(view.x).toBe(0)
    expect(store.getState().nodes.filter((node) => node.selected).map((node) => node.id)).toEqual(['a'])
    expect(navigateBack(flow, store)).toBe(false)
    expect(navigateForward(flow, store)).toBe(true)
    expect(store.getState().nodes.filter((node) => node.selected).map((node) => node.id)).toEqual(['b'])
  })

  it('does not record a jump when record is false', () => {
    const { flow, store } = setup()
    jumpToCard(flow, store, 'b', 300, false)
    expect(store.getState().nav.back).toHaveLength(0)
  })

  it('skips a selection that was deleted after the jump was recorded', () => {
    const { flow, store } = setup()
    jumpToCard(flow, store, 'b')
    store.getState().removeNodes(['a'])
    expect(navigateBack(flow, store)).toBe(true)
    expect(store.getState().nodes.some((node) => node.selected)).toBe(false)
  })
})

describe('jumping into a collapsed group', () => {
  afterEach(() => vi.useRealTimers())

  function collapsedSetup() {
    const { flow, view } = setup()
    const g = { ...createGroup({ x: 0, y: 0 }, 1), id: 'g' }
    const inside = { ...createStickyNote({ x: 0, y: 0 }, 1), id: 'inside', parentId: 'g' }
    const store = createCanvasStore({ initialNodes: [g, inside] })
    store.getState().setGroupsCollapsed(['g'], true)
    return { flow, store, view }
  }

  it('opens the group first and frames the card only after it had a chance to render', () => {
    vi.useFakeTimers()
    const { flow, store } = collapsedSetup()
    jumpToCard(flow, store, 'inside')
    expect(isCollapsedGroup(store.getState().nodes.find((n) => n.id === 'g')!)).toBe(false)
    expect(store.getState().nodes.find((n) => n.id === 'inside')?.selected).toBe(true)
    expect(flow.fitView).not.toHaveBeenCalled()
    vi.advanceTimersByTime(200)
    expect(flow.fitView).toHaveBeenCalledTimes(1)
  })

  it('frames a visible card immediately, as before', () => {
    const { flow, store } = setup()
    jumpToCard(flow, store, 'b')
    expect(flow.fitView).toHaveBeenCalledTimes(1)
  })
})
