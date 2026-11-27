// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { LocalStorageAdapter, parseWorkspacesPayload } from '@/services/persistence/local-storage-adapter'
import type { KeyValueStore } from '@/services/persistence/storage-adapter'
import { createWorkspaceStore } from '@/stores/workspace-store'
import { createWorkspaceMeta } from './factory'
import { sortWorkspaces } from './query'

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

const input = { name: 'A', description: '', color: 'violet', icon: 'compass' } as const
const meta = (name: string, now: number, pinned?: boolean) => ({ ...createWorkspaceMeta({ ...input, name }, now), ...(pinned ? { pinned } : {}) })

describe('pinned workspaces', () => {
  it('sort first whatever the chosen order is, and the order still applies inside each group', () => {
    const list = [meta('old', 1), meta('new', 3), meta('pinned-old', 0, true), meta('pinned-new', 2, true)]
    expect(sortWorkspaces(list, 'modified').map((w) => w.name)).toEqual(['pinned-new', 'pinned-old', 'new', 'old'])
    expect(sortWorkspaces(list, 'name').map((w) => w.name)).toEqual(['pinned-new', 'pinned-old', 'new', 'old'])
  })

  it('toggle on and off without touching the modified time', async () => {
    const store = createWorkspaceStore(new LocalStorageAdapter(new FakeStore()))
    await store.getState().hydrate()
    const created = store.getState().createWorkspace(input)
    const before = store.getState().workspaces[0]!.updatedAt
    store.getState().togglePinned(created.id)
    expect(store.getState().workspaces[0]).toMatchObject({ pinned: true, updatedAt: before })
    store.getState().togglePinned(created.id)
    expect(store.getState().workspaces[0]!.pinned).toBeUndefined()
    store.getState().togglePinned('missing') // لا يفعل شيئاً ولا يلقي خطأ
  })

  it('survive a reload from storage, and old data without the field stays unpinned', async () => {
    const kv = new FakeStore()
    const first = createWorkspaceStore(new LocalStorageAdapter(kv))
    await first.getState().hydrate()
    const kept = first.getState().createWorkspace({ ...input, name: 'Kept' })
    first.getState().togglePinned(kept.id)
    await first.getState().flushSaves()
    const second = createWorkspaceStore(new LocalStorageAdapter(kv))
    await second.getState().hydrate()
    expect(second.getState().workspaces[0]).toMatchObject({ name: 'Kept', pinned: true })

    const legacy = JSON.stringify({ schemaVersion: 1, workspaces: [{ id: 'x', name: 'Old', description: '', color: 'lapis', icon: 'compass', createdAt: 1, updatedAt: 1 }] })
    const parsed = parseWorkspacesPayload(legacy, 5)
    expect(parsed?.workspaces[0]?.pinned).toBeUndefined()
    const junk = JSON.stringify({ schemaVersion: 1, workspaces: [{ id: 'y', name: 'N', pinned: 'yes' }] })
    expect(parseWorkspacesPayload(junk, 5)?.workspaces[0]?.pinned).toBeUndefined()
  })
})
