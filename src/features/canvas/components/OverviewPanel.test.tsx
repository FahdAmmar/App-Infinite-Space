// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createCanvasStore } from '@/stores/canvas-store'
import { CanvasStoreContext } from '@/stores/canvas-store-context'
import { click, renderNode, type Rendered } from '@/test-utils/render'
import type { CanvasCommands } from '../hooks/useCanvasCommands'
import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { withDueDate, withStatus } from '../utils/card-flags'
import { addDays, todayKey } from '../utils/due-dates'
import { createEdge } from '../utils/edge-utils'
import { createGroup, createStickyNote } from '../utils/node-factory'
import { OverviewPanel } from './OverviewPanel'

let rendered: Rendered | null = null
afterEach(async () => {
  await rendered?.unmount()
  rendered = null
})

const sticky = (id: string, y: number, parentId?: string): CanvasNode => ({ ...createStickyNote({ x: 0, y: 0 }, 1), id, position: { x: 0, y }, ...(parentId ? { parentId } : {}) })
const group: CanvasNode = { ...createGroup({ x: 0, y: 0 }, 1), id: 'g', data: { ...createGroup({ x: 0, y: 0 }, 1).data, label: 'Launch' } }

const setup = async (nodes: CanvasNode[], edges: CanvasEdge[] = [], open = true) => {
  const store = createCanvasStore({ initialNodes: nodes, initialEdges: edges })
  if (open) store.getState().setOverviewOpen(true)
  const focusNode = vi.fn()
  const centerOnSelection = vi.fn()
  const commands = { focusNode, centerOnSelection } as unknown as CanvasCommands
  rendered = await renderNode(
    <CanvasStoreContext value={store}>
      <OverviewPanel commands={commands} />
    </CanvasStoreContext>,
  )
  return { store, focusNode, centerOnSelection, root: rendered.container }
}

describe('OverviewPanel', () => {
  it('renders nothing while closed', async () => {
    const { root } = await setup([sticky('a', 0)], [], false)
    expect(root.querySelector('aside')).toBeNull()
  })

  it('shows overall progress from the cards that have a status', async () => {
    const { root } = await setup([withStatus(sticky('a', 0), 'done', 2), withStatus(sticky('b', 100), 'doing', 2), sticky('c', 200)])
    expect(root.querySelector('[role="progressbar"][aria-label="Overall progress"]')?.getAttribute('aria-valuenow')).toBe('50')
    expect(root.textContent).toContain('1 of 2 tracked cards done')
  })

  it('invites the user to give cards a status when nothing is tracked yet', async () => {
    const { root } = await setup([sticky('a', 0)])
    expect(root.textContent).toContain('Give cards a status to track progress')
  })

  it('lists each group with its progress and jumps to it on click', async () => {
    const { root, focusNode } = await setup([group, withStatus(sticky('m', 10, 'g'), 'done', 2)])
    const button = root.querySelector<HTMLButtonElement>('section[aria-label="Groups"] button')
    expect(button?.textContent).toContain('Launch')
    expect(button?.textContent).toContain('100%')
    await click(button ?? null)
    expect(focusNode).toHaveBeenCalledWith('g')
  })

  it('offers to select cards without connections and then zooms to them', async () => {
    const { root, store, centerOnSelection } = await setup([sticky('a', 0), sticky('b', 100), sticky('lonely', 200)], [createEdge('a', 'b', 'right', 'left')])
    const button = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((candidate) => candidate.textContent?.includes('no connections'))
    expect(button?.textContent).toContain('1 card has no connections')
    await click(button ?? null)
    expect(store.getState().nodes.filter((node) => node.selected).map((node) => node.id)).toEqual(['lonely'])
    expect(centerOnSelection).toHaveBeenCalled()
  })

  it('says so when the canvas is empty', async () => {
    const { root } = await setup([])
    expect(root.querySelector('[role="status"]')?.textContent).toContain('The canvas is empty')
  })

  it('closes on Escape, and opening it closes the outline (they share one place)', async () => {
    const { root, store } = await setup([sticky('a', 0)])
    await act(async () => {
      root.querySelector('aside')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(store.getState().overviewOpen).toBe(false)
    store.getState().setOutlineOpen(true)
    store.getState().setOverviewOpen(true)
    expect(store.getState().outlineOpen).toBe(false)
    store.getState().setOutlineOpen(true)
    expect(store.getState().overviewOpen).toBe(false)
  })

  const blocks = (from: string, to: string): CanvasEdge => ({ ...createEdge(from, to, 'right', 'left'), data: { ...createEdge(from, to, 'right', 'left').data, relation: 'blocks' } as CanvasEdge['data'] })

  it('lists overdue and soon-due cards under Needs attention and selects them on click', async () => {
    const today = todayKey()
    const { root, store, centerOnSelection } = await setup([withDueDate(sticky('late', 0), addDays(today, -2), 2), withDueDate(sticky('soon', 100), addDays(today, 1), 2), sticky('plain', 200)])
    const section = root.querySelector('section[aria-label="Needs attention"]')
    expect(section?.textContent).toContain('1 card is overdue')
    expect(section?.textContent).toContain('1 card is due within 3 days')
    const overdue = Array.from(section?.querySelectorAll<HTMLButtonElement>('button') ?? []).find((button) => button.textContent?.includes('overdue'))
    await click(overdue ?? null)
    expect(store.getState().nodes.filter((node) => node.selected).map((node) => node.id)).toEqual(['late'])
    expect(centerOnSelection).toHaveBeenCalled()
  })

  it('does not count a finished card as overdue', async () => {
    const { root } = await setup([withStatus(withDueDate(sticky('done', 0), addDays(todayKey(), -5), 2), 'done', 2)])
    expect(root.querySelector('section[aria-label="Needs attention"]')).toBeNull()
  })

  it('reports blocked cards and a dependency loop', async () => {
    const { root } = await setup([sticky('a', 0), sticky('b', 100)], [blocks('a', 'b')])
    expect(root.querySelector('section[aria-label="Needs attention"]')?.textContent).toContain('1 card is blocked')
    await rendered?.unmount()
    const looped = await setup([sticky('a', 0), sticky('b', 100)], [blocks('a', 'b'), blocks('b', 'a')])
    expect(looped.root.textContent).toContain('Some dependencies form a loop')
  })

  it('shows no Needs attention section on a calm canvas', async () => {
    const { root } = await setup([sticky('a', 0), sticky('b', 100)], [createEdge('a', 'b', 'right', 'left')])
    expect(root.querySelector('section[aria-label="Needs attention"]')).toBeNull()
  })
})
