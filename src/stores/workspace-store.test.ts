// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LocalStorageAdapter } from '@/services/persistence/local-storage-adapter'
import { StorageError, type KeyValueStore, type StorageAdapter } from '@/services/persistence/storage-adapter'
import type { WorkspaceInput } from '@/features/workspaces/types/workspace'
import { createWorkspaceMeta } from '@/features/workspaces/utils/factory'
import { createWorkspaceStore } from './workspace-store'
import { useUiStore } from './ui-store'

class FakeStore implements KeyValueStore {
  data = new Map<string, string>()
  getItem(key: string): string | null {
    return this.data.get(key) ?? null
  }
  setItem(key: string, value: string): void {
    this.data.set(key, value)
  }
  removeItem(key: string): void {
    this.data.delete(key)
  }
}

const input: WorkspaceInput = { name: 'Learning Roadmap', description: 'Plan', color: 'violet', icon: 'compass' }

async function setup() {
  const kv = new FakeStore()
  const adapter = new LocalStorageAdapter(kv)
  const store = createWorkspaceStore(adapter)
  await store.getState().hydrate()
  return { kv, adapter, store }
}

beforeEach(() => {
  useUiStore.setState({ toasts: [] })
})

describe('workspace store', () => {
  it('starts in the loading state and becomes ready after hydration', async () => {
    const store = createWorkspaceStore(new LocalStorageAdapter(new FakeStore()))
    expect(store.getState().status).toBe('loading')
    await store.getState().hydrate()
    expect(store.getState().status).toBe('ready')
  })

  it('creates a workspace, puts it first, and persists it', async () => {
    const { adapter, store } = await setup()
    const a = store.getState().createWorkspace(input)
    const b = store.getState().createWorkspace({ ...input, name: 'Second' })
    await store.getState().flushSaves()

    expect(store.getState().workspaces.map((w) => w.id)).toEqual([b.id, a.id])
    expect((await adapter.loadWorkspaces()).workspaces).toHaveLength(2)
  })

  it('restores saved workspaces on a fresh store (simulated refresh)', async () => {
    const { kv, store } = await setup()
    const created = store.getState().createWorkspace(input)
    await store.getState().flushSaves()

    const reloaded = createWorkspaceStore(new LocalStorageAdapter(kv))
    await reloaded.getState().hydrate()
    expect(reloaded.getState().workspaces[0]).toEqual(created)
  })

  it('rejects invalid input instead of storing it', async () => {
    const { store } = await setup()
    expect(() => store.getState().createWorkspace({ ...input, name: '   ' })).toThrow()
    expect(store.getState().workspaces).toHaveLength(0)
  })

  it('updates fields and bumps updatedAt, but not when nothing changed', async () => {
    const { store } = await setup()
    const created = store.getState().createWorkspace(input)
    vi.spyOn(Date, 'now').mockReturnValue(created.updatedAt + 5000)

    store.getState().updateWorkspace(created.id, { name: 'Renamed', color: 'rose' })
    const updated = store.getState().workspaces[0]
    expect(updated).toMatchObject({ name: 'Renamed', color: 'rose', updatedAt: created.updatedAt + 5000 })

    vi.spyOn(Date, 'now').mockReturnValue(created.updatedAt + 9000)
    store.getState().updateWorkspace(created.id, { name: 'Renamed' })
    expect(store.getState().workspaces[0]?.updatedAt).toBe(created.updatedAt + 5000)
  })

  it('duplicates a workspace including its stored canvas data', async () => {
    const { adapter, store } = await setup()
    const source = store.getState().createWorkspace(input)
    await adapter.saveCanvas(source.id, { schemaVersion: 1, nodes: [{ id: 'n' }], edges: [], viewport: { x: 1, y: 2, zoom: 1 } })

    const copy = await store.getState().duplicateWorkspace(source.id)
    expect(copy?.name).toBe('Learning Roadmap (copy)')
    expect(copy?.id).not.toBe(source.id)
    expect((await adapter.loadCanvas(copy?.id ?? '')).canvas?.nodes).toEqual([{ id: 'n' }])
  })

  it('moves a deleted workspace to the trash and keeps its canvas data', async () => {
    const { adapter, store } = await setup()
    const created = store.getState().createWorkspace(input)
    store.getState().togglePinned(created.id)
    await adapter.saveCanvas(created.id, { schemaVersion: 1, nodes: [], edges: [], viewport: { x: 0, y: 0, zoom: 1 } })

    expect(await store.getState().deleteWorkspace(created.id)).toBe(true)
    expect(store.getState().workspaces).toHaveLength(0)
    expect(store.getState().trashed).toHaveLength(1)
    expect(store.getState().trashed[0]?.pinned).toBeUndefined()
    expect((await adapter.loadCanvas(created.id)).canvas).not.toBeNull()
    // يُحفظ مع القائمة كي يراه تنظيف الصور وتبقى السلة بعد إعادة التحميل
    const saved = (await adapter.loadWorkspaces()).workspaces
    expect(saved).toHaveLength(1)
    expect(saved[0]?.deletedAt).toBeTypeOf('number')
  })

  it('restores a workspace from the trash with its canvas', async () => {
    const { adapter, store } = await setup()
    const created = store.getState().createWorkspace(input)
    await adapter.saveCanvas(created.id, { schemaVersion: 1, nodes: [], edges: [], viewport: { x: 0, y: 0, zoom: 1 } })
    await store.getState().deleteWorkspace(created.id)

    expect(await store.getState().restoreWorkspace(created.id)).toBe(true)
    expect(store.getState().trashed).toHaveLength(0)
    expect(store.getState().workspaces.map((workspace) => workspace.id)).toEqual([created.id])
    expect(store.getState().workspaces[0]?.deletedAt).toBeUndefined()
    expect((await adapter.loadWorkspaces()).workspaces[0]?.deletedAt).toBeUndefined()
  })

  it('purges from the trash for good, removing meta and canvas', async () => {
    const { adapter, store } = await setup()
    const created = store.getState().createWorkspace(input)
    await adapter.saveCanvas(created.id, { schemaVersion: 1, nodes: [], edges: [], viewport: { x: 0, y: 0, zoom: 1 } })
    await store.getState().deleteWorkspace(created.id)

    await store.getState().purgeWorkspace(created.id)
    expect(store.getState().trashed).toHaveLength(0)
    expect((await adapter.loadCanvas(created.id)).canvas).toBeNull()
    expect((await adapter.loadWorkspaces()).workspaces).toHaveLength(0)
  })

  it('does not purge a workspace that is not in the trash', async () => {
    const { adapter, store } = await setup()
    const created = store.getState().createWorkspace(input)
    await adapter.saveCanvas(created.id, { schemaVersion: 1, nodes: [], edges: [], viewport: { x: 0, y: 0, zoom: 1 } })
    await store.getState().purgeWorkspace(created.id)
    expect(store.getState().workspaces).toHaveLength(1)
    expect((await adapter.loadCanvas(created.id)).canvas).not.toBeNull()
  })

  it('empties the whole trash', async () => {
    const { store } = await setup()
    const a = store.getState().createWorkspace(input)
    const b = store.getState().createWorkspace({ ...input, name: 'Other' })
    await store.getState().deleteWorkspace(a.id)
    await store.getState().deleteWorkspace(b.id)
    await store.getState().emptyTrash()
    expect(store.getState().trashed).toHaveLength(0)
  })

  it('keeps a workspace in place when moving it to the trash could not be saved', async () => {
    const adapter = {
      loadWorkspaces: async () => ({ workspaces: [], discardedCount: 0, unreadable: false, backupKey: null }),
      saveWorkspaces: async () => {
        throw new StorageError('unknown', 'nope')
      },
      deleteCanvas: async () => undefined,
      subscribeToExternalChanges: () => () => undefined,
    } as unknown as StorageAdapter
    const store = createWorkspaceStore(adapter)
    await store.getState().hydrate()
    const created = store.getState().createWorkspace(input)
    expect(await store.getState().deleteWorkspace(created.id)).toBe(false)
    expect(store.getState().workspaces).toHaveLength(1)
    expect(store.getState().trashed).toHaveLength(0)
  })

  it('on startup, separates the trash and cleans up only what is past the retention period', async () => {
    const base = new LocalStorageAdapter(new FakeStore())
    const seed = createWorkspaceStore(base)
    await seed.getState().hydrate()
    const keep = seed.getState().createWorkspace(input)
    const fresh = seed.getState().createWorkspace({ ...input, name: 'Fresh' })
    const old = seed.getState().createWorkspace({ ...input, name: 'Old' })
    for (const id of [fresh.id, old.id]) await base.saveCanvas(id, { schemaVersion: 1, nodes: [], edges: [], viewport: { x: 0, y: 0, zoom: 1 } })
    await seed.getState().deleteWorkspace(fresh.id)
    await seed.getState().deleteWorkspace(old.id)
    const day = 24 * 60 * 60 * 1000
    const list = (await base.loadWorkspaces()).workspaces.map((workspace) =>
      workspace.id === old.id ? { ...workspace, deletedAt: Date.now() - 31 * day } : workspace.id === fresh.id ? { ...workspace, deletedAt: Date.now() - 5 * day } : workspace,
    )
    await base.saveWorkspaces(list)

    const store = createWorkspaceStore(base)
    await store.getState().hydrate()
    await store.getState().flushSaves()
    await new Promise((resolve) => setTimeout(resolve, 20))
    await store.getState().flushSaves()
    expect(store.getState().workspaces.map((workspace) => workspace.id)).toEqual([keep.id])
    expect(store.getState().trashed.map((workspace) => workspace.id)).toEqual([fresh.id])
    expect((await base.loadCanvas(old.id)).canvas).toBeNull()
    expect((await base.loadCanvas(fresh.id)).canvas).not.toBeNull()
  })

  it('does not adopt a workspace whose id is already in the trash', async () => {
    const { store } = await setup()
    const created = store.getState().createWorkspace(input)
    await store.getState().deleteWorkspace(created.id)
    expect(await store.getState().adoptWorkspaces([created])).toBe(true)
    expect(store.getState().workspaces).toHaveLength(0)
  })

  it('markOpened sets lastOpenedAt without changing updatedAt', async () => {
    const { store } = await setup()
    const created = store.getState().createWorkspace(input)
    store.getState().markOpened(created.id)
    const opened = store.getState().workspaces[0]
    expect(opened?.lastOpenedAt).not.toBeNull()
    expect(opened?.updatedAt).toBe(created.updatedAt)
  })

  it('shows an error toast when saving fails, and keeps the in-memory change', async () => {
    const failing: StorageAdapter = {
      ...new LocalStorageAdapter(new FakeStore()),
      loadWorkspaces: async () => ({ workspaces: [], discardedCount: 0, unreadable: false, backupKey: null }),
      saveWorkspaces: async () => {
        throw new StorageError('quota', 'full')
      },
      subscribeToExternalChanges: () => () => undefined,
    } as unknown as StorageAdapter
    const store = createWorkspaceStore(failing)
    await store.getState().hydrate()

    store.getState().createWorkspace(input)
    await store.getState().flushSaves()

    expect(store.getState().workspaces).toHaveLength(1)
    expect(useUiStore.getState().toasts[0]).toMatchObject({ kind: 'error' })
    expect(useUiStore.getState().toasts[0]?.message).toMatch(/storage is full/i)
  })

  it('does not delete canvas data when saving the new list failed', async () => {
    const deleteCanvas = vi.fn(async () => undefined)
    const adapter = {
      loadWorkspaces: async () => ({ workspaces: [], discardedCount: 0, unreadable: false, backupKey: null }),
      saveWorkspaces: async () => {
        throw new StorageError('unknown', 'nope')
      },
      copyCanvas: async () => undefined,
      deleteCanvas,
      subscribeToExternalChanges: () => () => undefined,
    } as unknown as StorageAdapter
    const store = createWorkspaceStore(adapter)
    await store.getState().hydrate()
    const created = store.getState().createWorkspace(input)
    await store.getState().deleteWorkspace(created.id)
    expect(deleteCanvas).not.toHaveBeenCalled()
  })

  it('never lets an older save overwrite a newer state (saves run in order, reading latest state)', async () => {
    const writes: string[][] = []
    const adapter = {
      loadWorkspaces: async () => ({ workspaces: [], discardedCount: 0, unreadable: false, backupKey: null }),
      saveWorkspaces: async (list: readonly { name: string }[]) => {
        // الحفظ الأول أبطأ عمداً؛ لو لم يكن الطابور متسلسلاً لانتهى بعد الثاني وكتب حالة قديمة
        await new Promise((resolve) => setTimeout(resolve, writes.length === 0 ? 20 : 0))
        writes.push(list.map((w) => w.name))
      },
      subscribeToExternalChanges: () => () => undefined,
    } as unknown as StorageAdapter
    const store = createWorkspaceStore(adapter)
    await store.getState().hydrate()

    store.getState().createWorkspace({ ...input, name: 'First' })
    store.getState().createWorkspace({ ...input, name: 'Second' })
    await store.getState().flushSaves()

    expect(writes[writes.length - 1]).toEqual(['Second', 'First'])
  })

  it('warns once when storage is not persistent', async () => {
    const store = createWorkspaceStore(new LocalStorageAdapter(new FakeStore()), { persistent: false })
    await store.getState().hydrate()
    expect(useUiStore.getState().toasts.some((t) => /won't be kept/i.test(t.message))).toBe(true)
  })

  it('reports unreadable saved data with a backup notice', async () => {
    const kv = new FakeStore()
    kv.data.set('infinitespace:v1:workspaces', '{corrupt')
    const store = createWorkspaceStore(new LocalStorageAdapter(kv))
    await store.getState().hydrate()
    expect(store.getState().workspaces).toEqual([])
    expect(useUiStore.getState().toasts[0]?.message).toMatch(/backup copy/i)
  })
})

describe('recordCanvasSummary', () => {
  const summary = { nodeCount: 3, preview: [{ kind: 'sticky' as const, x: 0.1, y: 0.1, w: 0.2, h: 0.2 }] }

  it('updates the item count and preview, and persists them', async () => {
    const { adapter, store } = await setup()
    const ws = store.getState().createWorkspace(input)
    store.getState().recordCanvasSummary(ws.id, summary, true)
    await store.getState().flushSaves()
    const stored = (await adapter.loadWorkspaces()).workspaces.find((w) => w.id === ws.id)
    expect(stored?.nodeCount).toBe(3)
    expect(stored?.preview).toEqual(summary.preview)
  })

  it('bumps "last modified" only when the content changed (not for view-only saves)', async () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
      const { store } = await setup()
      const ws = store.getState().createWorkspace(input)
      const created = store.getState().workspaces[0]?.updatedAt ?? 0
      vi.setSystemTime(new Date('2026-01-02T00:00:00Z'))
      store.getState().recordCanvasSummary(ws.id, summary, false)
      expect(store.getState().workspaces[0]?.updatedAt).toBe(created)
      store.getState().recordCanvasSummary(ws.id, summary, true)
      expect(store.getState().workspaces[0]?.updatedAt).toBeGreaterThan(created)
    } finally {
      vi.useRealTimers()
    }
  })

  it('ignores a workspace that no longer exists', async () => {
    const { store } = await setup()
    store.getState().recordCanvasSummary('ghost', summary, true)
    expect(store.getState().workspaces).toHaveLength(0)
  })
})

describe('adoptWorkspaces', () => {
  const incoming = (id: string, name: string) => ({ ...createWorkspaceMeta({ ...input, name }, 1), id })

  it('adds the workspaces at the top of the list and saves them', async () => {
    const { store, adapter } = await setup()
    store.getState().createWorkspace(input)
    await store.getState().flushSaves()

    await expect(store.getState().adoptWorkspaces([incoming('imp-1', 'Imported')])).resolves.toBe(true)
    expect(store.getState().workspaces.map((w) => w.id)[0]).toBe('imp-1')
    expect((await adapter.loadWorkspaces()).workspaces.map((w) => w.id)).toContain('imp-1')
  })

  it('ignores workspaces whose id already exists and reports success', async () => {
    const { store } = await setup()
    await store.getState().adoptWorkspaces([incoming('same', 'First')])
    await store.getState().adoptWorkspaces([incoming('same', 'Second')])
    expect(store.getState().workspaces.filter((w) => w.id === 'same')).toHaveLength(1)
    expect(store.getState().workspaces.find((w) => w.id === 'same')?.name).toBe('First')
  })

  it('rolls the list back and reports failure when saving fails', async () => {
    const { store, adapter } = await setup()
    vi.spyOn(adapter, 'saveWorkspaces').mockRejectedValue(new StorageError('quota', 'full'))
    await expect(store.getState().adoptWorkspaces([incoming('imp-2', 'Lost')])).resolves.toBe(false)
    expect(store.getState().workspaces.some((w) => w.id === 'imp-2')).toBe(false)
  })
})

describe('snapshots', () => {
  const canvas = (count: number) => ({
    schemaVersion: 1 as const,
    nodes: [],
    edges: [],
    viewport: { x: count, y: 0, zoom: 1 },
  })

  it('saves a hidden copy of the canvas that does not appear among the workspaces', async () => {
    const { adapter, store } = await setup()
    const ws = store.getState().createWorkspace(input)
    await adapter.saveCanvas(ws.id, canvas(1))
    const snapshot = await store.getState().createSnapshot(ws.id, 'Before changes')
    expect(snapshot?.snapshotOf).toBe(ws.id)
    expect(snapshot?.name).toBe('Before changes')
    expect(store.getState().workspaces.map((w) => w.id)).toEqual([ws.id])
    expect(store.getState().snapshots).toHaveLength(1)
    expect((await adapter.loadCanvas(snapshot!.id)).canvas).not.toBeNull()
    // يُحفظ مع القائمة (فيراه تنظيف الصور) ويُفصل عند التحميل
    const saved = (await adapter.loadWorkspaces()).workspaces
    expect(saved.filter((w) => w.snapshotOf !== undefined)).toHaveLength(1)
  })

  it('refuses a snapshot of a workspace that is not active', async () => {
    const { store } = await setup()
    expect(await store.getState().createSnapshot('missing', 'x')).toBeNull()
    const ws = store.getState().createWorkspace(input)
    await store.getState().deleteWorkspace(ws.id)
    expect(await store.getState().createSnapshot(ws.id, 'x')).toBeNull()
  })

  it('keeps only the newest snapshots per workspace', async () => {
    const { adapter, store } = await setup()
    const ws = store.getState().createWorkspace(input)
    await adapter.saveCanvas(ws.id, canvas(1))
    const first = await store.getState().createSnapshot(ws.id, 'first')
    for (let i = 0; i < 10; i++) await store.getState().createSnapshot(ws.id, `s${i}`)
    expect(store.getState().snapshots.filter((s) => s.snapshotOf === ws.id)).toHaveLength(10)
    expect(store.getState().snapshots.some((s) => s.id === first!.id)).toBe(false)
    expect((await adapter.loadCanvas(first!.id)).canvas).toBeNull()
  })

  it('restores a snapshot over the canvas after taking a safety snapshot of the current state', async () => {
    const { adapter, store } = await setup()
    const ws = store.getState().createWorkspace(input)
    await adapter.saveCanvas(ws.id, canvas(1))
    const snapshot = await store.getState().createSnapshot(ws.id, 'old')
    await adapter.saveCanvas(ws.id, canvas(2))
    expect(await store.getState().restoreSnapshot(snapshot!.id, 'Before restore')).toBe(true)
    expect((await adapter.loadCanvas(ws.id)).canvas?.viewport.x).toBe(1)
    const safety = store.getState().snapshots.find((s) => s.name === 'Before restore')
    expect((await adapter.loadCanvas(safety!.id)).canvas?.viewport.x).toBe(2)
  })

  it('does not restore when the workspace is gone or the snapshot is unknown', async () => {
    const { store } = await setup()
    expect(await store.getState().restoreSnapshot('nope', 'x')).toBe(false)
  })

  it('deletes one snapshot with its canvas', async () => {
    const { adapter, store } = await setup()
    const ws = store.getState().createWorkspace(input)
    await adapter.saveCanvas(ws.id, canvas(1))
    const snapshot = await store.getState().createSnapshot(ws.id, 'a')
    await store.getState().deleteSnapshot(snapshot!.id)
    expect(store.getState().snapshots).toHaveLength(0)
    expect((await adapter.loadCanvas(snapshot!.id)).canvas).toBeNull()
  })

  it('removes the snapshots together with a workspace purged from the trash, but not before', async () => {
    const { adapter, store } = await setup()
    const ws = store.getState().createWorkspace(input)
    await adapter.saveCanvas(ws.id, canvas(1))
    const snapshot = await store.getState().createSnapshot(ws.id, 'a')
    await store.getState().deleteWorkspace(ws.id)
    expect(store.getState().snapshots).toHaveLength(1)
    await store.getState().purgeWorkspace(ws.id)
    expect(store.getState().snapshots).toHaveLength(0)
    expect((await adapter.loadCanvas(snapshot!.id)).canvas).toBeNull()
  })

  it('separates snapshots from workspaces and trash on startup', async () => {
    const { adapter, store } = await setup()
    const ws = store.getState().createWorkspace(input)
    await adapter.saveCanvas(ws.id, canvas(1))
    await store.getState().createSnapshot(ws.id, 'a')
    const reloaded = createWorkspaceStore(adapter)
    await reloaded.getState().hydrate()
    expect(reloaded.getState().workspaces.map((w) => w.id)).toEqual([ws.id])
    expect(reloaded.getState().snapshots).toHaveLength(1)
    expect(reloaded.getState().trashed).toHaveLength(0)
  })
})
