// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { deserializeCanvas } from '@/features/canvas/persistence/canvas-codec'
import { createStickyNote } from '@/features/canvas/utils/node-factory'
import { LocalStorageAdapter } from '@/services/persistence/local-storage-adapter'
import { StorageError, type KeyValueStore, type StorageAdapter } from '@/services/persistence/storage-adapter'
import { createWorkspaceStore } from '@/stores/workspace-store'
import { captureIdea, firstFreeSlot } from './capture-actions'

class FakeStore implements KeyValueStore {
  data = new Map<string, string>()
  getItem(key: string) {
    return this.data.get(key) ?? null
  }
  setItem(key: string, value: string) {
    this.data.set(key, value)
  }
  removeItem(key: string) {
    this.data.delete(key)
  }
}

async function setup(adapterOverride?: (adapter: StorageAdapter) => StorageAdapter) {
  const base = new LocalStorageAdapter(new FakeStore())
  const storage = adapterOverride ? adapterOverride(base) : base
  const workspaces = createWorkspaceStore(base)
  await workspaces.getState().hydrate()
  let inboxId: string | null = null
  const ui = { getState: () => ({ inboxWorkspaceId: inboxId, setInboxWorkspaceId: (id: string | null) => void (inboxId = id) }) }
  let clock = 1000
  const deps = { storage, workspaces, ui, now: () => clock++ }
  return { deps, base, workspaces, getInbox: () => inboxId }
}

describe('captureIdea', () => {
  it('creates the Inbox on first capture and stores the idea as a sticky note', async () => {
    const { deps, base, workspaces, getInbox } = await setup()
    const result = await captureIdea('  Build a habit tracker  ', deps)
    expect(result).toMatchObject({ ok: true, created: true })
    expect(getInbox()).not.toBeNull()
    const inbox = workspaces.getState().workspaces[0]
    expect(inbox).toMatchObject({ name: 'Inbox', nodeCount: 1 })
    const loaded = await base.loadCanvas(inbox!.id)
    const decoded = deserializeCanvas(loaded.canvas!)
    expect(decoded.nodes).toHaveLength(1)
    expect(decoded.nodes[0]).toMatchObject({ type: 'sticky', data: { content: 'Build a habit tracker' } })
  })

  it('reuses the same Inbox and lays ideas out on a grid without overlap', async () => {
    const { deps, base, workspaces } = await setup()
    for (const idea of ['one', 'two', 'three', 'four', 'five']) await captureIdea(idea, deps)
    expect(workspaces.getState().workspaces).toHaveLength(1)
    const decoded = deserializeCanvas((await base.loadCanvas(workspaces.getState().workspaces[0]!.id)).canvas!)
    expect(decoded.nodes.map((node) => node.data && 'content' in node.data ? node.data.content : '')).toEqual(['one', 'two', 'three', 'four', 'five'])
    const positions = new Set(decoded.nodes.map((node) => `${node.position.x},${node.position.y}`))
    expect(positions.size).toBe(5)
    expect(decoded.nodes[4]!.position.y).toBeGreaterThan(decoded.nodes[0]!.position.y)
  })

  it('creates a new Inbox when the previous one was deleted', async () => {
    const { deps, workspaces } = await setup()
    await captureIdea('first', deps)
    await workspaces.getState().deleteWorkspace(workspaces.getState().workspaces[0]!.id)
    const result = await captureIdea('second', deps)
    expect(result).toMatchObject({ ok: true, created: true })
    expect(workspaces.getState().workspaces).toHaveLength(1)
  })

  it('refuses an empty idea without creating anything', async () => {
    const { deps, workspaces } = await setup()
    expect(await captureIdea('   ', deps)).toMatchObject({ ok: false })
    expect(workspaces.getState().workspaces).toHaveLength(0)
  })

  it('never overwrites an Inbox canvas it cannot read', async () => {
    const { deps } = await setup((adapter) => ({
      ...adapter,
      loadCanvas: async () => ({ canvas: null, unreadable: true, backupKey: null }),
      saveCanvas: vi.fn(),
    }) as unknown as StorageAdapter)
    const result = await captureIdea('keep me', deps)
    expect(result).toMatchObject({ ok: false })
    expect(deps.storage.saveCanvas).not.toHaveBeenCalled()
  })

  it('explains a full browser storage instead of throwing', async () => {
    const { deps } = await setup((adapter) => ({
      ...adapter,
      loadCanvas: adapter.loadCanvas.bind(adapter),
      saveCanvas: async () => {
        throw new StorageError('quota', 'full')
      },
    }) as unknown as StorageAdapter)
    const result = await captureIdea('idea', deps)
    expect(result).toEqual({ ok: false, message: 'Browser storage is full, so the idea wasn\'t saved.' })
  })
})

describe('firstFreeSlot', () => {
  const at = (x: number, y: number) => ({ ...createStickyNote({ x: 0, y: 0 }, 1), position: { x, y } })

  it('starts at the first cell and fills gaps left by removed cards', () => {
    expect(firstFreeSlot([])).toBe(0)
    expect(firstFreeSlot([at(0, 0), at(256, 0), at(768, 0)])).toBe(2)
    expect(firstFreeSlot([at(256, 0), at(512, 0)])).toBe(0)
  })

  it('moves to the next row when a row is full, and ignores group members and far-away cards', () => {
    expect(firstFreeSlot([at(0, 0), at(256, 0), at(512, 0), at(768, 0)])).toBe(4)
    expect(firstFreeSlot([{ ...at(0, 0), parentId: 'g' }, at(5000, 5000)])).toBe(0)
  })

  it('counts a card dragged near a cell as occupying it', () => {
    expect(firstFreeSlot([at(20, 30)])).toBe(1)
  })
})

describe('captureIdea with a due date', () => {
  it('puts the given due date on the new card without changing its text', async () => {
    const { deps, base, workspaces } = await setup()
    await captureIdea('Call Sara Friday', deps, { dueDate: '2026-11-20' })
    const inbox = workspaces.getState().workspaces[0]!
    const decoded = deserializeCanvas((await base.loadCanvas(inbox.id)).canvas!)
    expect(decoded.nodes[0]?.data).toMatchObject({ content: 'Call Sara Friday', dueDate: '2026-11-20' })
  })

  it('stores no due date field when none is given', async () => {
    const { deps, base, workspaces } = await setup()
    await captureIdea('No date here', deps)
    const inbox = workspaces.getState().workspaces[0]!
    const decoded = deserializeCanvas((await base.loadCanvas(inbox.id)).canvas!)
    expect('dueDate' in (decoded.nodes[0]?.data ?? {})).toBe(false)
  })
})
