import { describe, expect, it } from 'vitest'
import type { CanvasNode } from '@/features/canvas/types/nodes'
import { createGroup } from '@/features/canvas/utils/node-factory'
import { orderSlides } from '@/features/canvas/utils/presentation'
import { createCanvasStore } from './canvas-store'

const group = (id: string, x: number): CanvasNode => ({ ...createGroup({ x, y: 0 }, 1), id })

describe('slide order actions', () => {
  it('pins the requested order and the presentation order follows it', () => {
    const store = createCanvasStore({ initialNodes: [group('a', 0), group('b', 800), group('c', 1600)] })
    store.getState().setSlideOrder(['c', 'a', 'b'])
    expect(orderSlides(store.getState().nodes).map((node) => node.id)).toEqual(['c', 'a', 'b'])
  })

  it('is one undo step and returns the same state when nothing changes', () => {
    const store = createCanvasStore({ initialNodes: [group('a', 0), group('b', 800)] })
    store.getState().setSlideOrder(['b', 'a'])
    const before = store.getState().nodes
    store.getState().setSlideOrder(['b', 'a'])
    expect(store.getState().nodes).toBe(before)
    // خطوة واحدة تعيد الترتيب الأصلي (التسجيل في السجل مؤجّل فلا نقرأ canUndo هنا)
    expect(store.getState().undo()).toBe(true)
    expect(orderSlides(store.getState().nodes).map((node) => node.id)).toEqual(['a', 'b'])
  })

  it('resets to reading order and keeps the empty value out of the data', () => {
    const store = createCanvasStore({ initialNodes: [group('a', 0), group('b', 800)] })
    store.getState().setSlideOrder(['b', 'a'])
    store.getState().resetSlideOrder()
    expect(orderSlides(store.getState().nodes).map((node) => node.id)).toEqual(['a', 'b'])
    expect(store.getState().nodes.every((node) => !('slide' in node.data))).toBe(true)
  })
})
