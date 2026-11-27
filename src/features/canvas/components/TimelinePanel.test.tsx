// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createCanvasStore } from '@/stores/canvas-store'
import { CanvasStoreContext } from '@/stores/canvas-store-context'
import { click, renderNode, type Rendered } from '@/test-utils/render'
import type { CanvasCommands } from '../hooks/useCanvasCommands'
import type { CanvasNode } from '../types/nodes'
import { withDueDate, withStatus } from '../utils/card-flags'
import { addDays, todayKey } from '../utils/due-dates'
import { createStickyNote } from '../utils/node-factory'
import { TimelinePanel } from './TimelinePanel'

let rendered: Rendered | null = null
afterEach(async () => {
  await rendered?.unmount()
  rendered = null
})

const card = (id: string, text: string, due: string | null, status: 'none' | 'done' = 'none'): CanvasNode => {
  const base = createStickyNote({ x: 0, y: 0 }, 1)
  return withStatus(withDueDate({ ...base, id, data: { ...base.data, content: text } }, due, 2), status, 2)
}

const setup = async (nodes: CanvasNode[], open = true) => {
  const store = createCanvasStore({ initialNodes: nodes })
  if (open) store.getState().setTimelineOpen(true)
  const focusNode = vi.fn()
  rendered = await renderNode(
    <CanvasStoreContext value={store}>
      <TimelinePanel commands={{ focusNode } as unknown as CanvasCommands} />
    </CanvasStoreContext>,
  )
  return { store, focusNode, root: rendered.container }
}

describe('TimelinePanel', () => {
  it('renders nothing while closed', async () => {
    const { root } = await setup([card('a', 'Task', addDays(todayKey(), 1))], false)
    expect(root.querySelector('aside')).toBeNull()
  })

  it('explains how to set a date when no card has one', async () => {
    const { root } = await setup([card('a', 'Task', null)])
    expect(root.querySelector('[role="status"]')?.textContent).toContain('No cards have a due date yet')
    expect(root.textContent).toContain('1 without a date')
  })

  it('shows late work in its own column, in words, and upcoming work in weekly columns', async () => {
    const today = todayKey()
    const { root } = await setup([card('late', 'Pay invoice', addDays(today, -3)), card('soon', 'Write brief', addDays(today, 1)), card('far', 'Ship it', addDays(today, 15))])
    const overdue = root.querySelector('section[aria-label="Overdue"]')
    expect(overdue?.textContent).toContain('Pay invoice')
    expect(overdue?.textContent).toContain('Overdue ·')
    expect(root.querySelector('section[aria-label="This week"]')).not.toBeNull()
    const text = root.textContent ?? ''
    expect(text).toContain('Write brief')
    expect(text).toContain('Ship it')
  })

  it('does not call a finished card overdue', async () => {
    const { root } = await setup([card('done', 'Old task', addDays(todayKey(), -1), 'done')])
    expect(root.querySelector('section[aria-label="Overdue"]')).toBeNull()
  })

  it('jumps to the card when its row is clicked', async () => {
    const { root, focusNode } = await setup([card('a', 'Write brief', addDays(todayKey(), 0))])
    const row = Array.from(root.querySelectorAll<HTMLButtonElement>('li button')).find((button) => button.textContent?.includes('Write brief'))
    await click(row ?? null)
    expect(focusNode).toHaveBeenCalledWith('a')
  })

  it('closes on Escape', async () => {
    const { root, store } = await setup([card('a', 'Task', null)])
    await act(async () => {
      root.querySelector('aside')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(store.getState().timelineOpen).toBe(false)
  })
})
