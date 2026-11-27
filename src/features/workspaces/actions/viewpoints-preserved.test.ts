// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { deserializeCanvas, serializeCanvas } from '@/features/canvas/persistence/canvas-codec'
import type { CanvasNode } from '@/features/canvas/types/nodes'
import type { Viewpoint } from '@/features/canvas/types/viewpoints'
import { createStickyNote } from '@/features/canvas/utils/node-factory'
import { LocalStorageAdapter } from '@/services/persistence/local-storage-adapter'
import type { KeyValueStore } from '@/services/persistence/storage-adapter'
import { salvageCanvas } from '@/services/transfer/backup-restore'
import { createMemoryBackend } from '@/services/transfer/fixtures'
import { exportWorkspace, importWorkspaceText } from '@/services/transfer/workspace-transfer'
import { createWorkspaceMeta } from '@/features/workspaces/utils/factory'
import { createWorkspaceStore } from '@/stores/workspace-store'
import { captureIdea } from './capture-actions'
import { appendToWorkspace, buildMoveClipboard } from './move-actions'
import { loadTriageCards, sortInboxCard } from './triage-actions'

/**
 * المشاهد المحفوظة حقل على مستوى اللوحة، وكل مسار «يقرأ اللوحة ثم يكتبها» يعيد بناءها بـ serializeCanvas.
 * نسيان تمريرها في أي مسار يمسح مشاهد المستخدم بصمت عند أول التقاط أو نقل أو تصدير؛ لذلك لكل مسار اختبار هنا.
 */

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

const views: Viewpoint[] = [
  { id: 'v1', name: 'Overview', x: 5, y: 6, zoom: 0.4 },
  { id: 'v2', name: 'العنوان', x: -300, y: 120, zoom: 1.5 },
]
const camera = { x: 1, y: 2, zoom: 1 }
const input = { name: 'W', description: '', color: 'saffron' as const, icon: 'lightbulb' as const }
const sticky = (id: string, text = 'idea'): CanvasNode => {
  const base = createStickyNote({ x: 0, y: 0 }, 1)
  return { ...base, id, selected: true, data: { ...base.data, title: '', content: text } } as CanvasNode
}

async function setup() {
  const base = new LocalStorageAdapter(new FakeStore())
  const workspaces = createWorkspaceStore(base)
  await workspaces.getState().hydrate()
  let clock = 7000
  return { base, workspaces, now: () => clock++ }
}
const viewsOf = async (storage: LocalStorageAdapter, id: string) => deserializeCanvas((await storage.loadCanvas(id)).canvas!).viewpoints

describe('saved views survive every read-modify-write path', () => {
  it('quick capture into the Inbox', async () => {
    const { base, workspaces, now } = await setup()
    const inbox = workspaces.getState().createWorkspace({ ...input, name: 'Inbox' })
    await base.saveCanvas(inbox.id, serializeCanvas([sticky('a')], [], camera, views))
    let inboxId: string | null = inbox.id
    const ui = { getState: () => ({ inboxWorkspaceId: inboxId, setInboxWorkspaceId: (id: string | null) => void (inboxId = id) }) }
    expect(await captureIdea('a new idea', { storage: base, workspaces, ui, now })).toMatchObject({ ok: true })
    expect(await viewsOf(base, inbox.id)).toEqual(views)
  })

  it('moving cards into another workspace', async () => {
    const { base, workspaces, now } = await setup()
    const target = workspaces.getState().createWorkspace(input)
    await base.saveCanvas(target.id, serializeCanvas([sticky('t')], [], camera, views))
    const { clip } = buildMoveClipboard([sticky('m')], [])
    expect(await appendToWorkspace(target.id, clip!, { storage: base, workspaces, now })).toMatchObject({ ok: true })
    expect(await viewsOf(base, target.id)).toEqual(views)
  })

  it('sorting a card out of the Inbox keeps the Inbox views and the target views', async () => {
    const { base, workspaces, now } = await setup()
    const inbox = workspaces.getState().createWorkspace({ ...input, name: 'Inbox' })
    const target = workspaces.getState().createWorkspace({ ...input, name: 'Target' })
    await base.saveCanvas(inbox.id, serializeCanvas([sticky('a'), sticky('b')], [], camera, views))
    await base.saveCanvas(target.id, serializeCanvas([sticky('t')], [], camera, [views[0] as Viewpoint]))
    const deps = { storage: base, workspaces, now }
    expect((await loadTriageCards(inbox.id, deps)).ok).toBe(true)
    expect(await sortInboxCard(inbox.id, 'a', target.id, deps)).toMatchObject({ ok: true })
    expect(await viewsOf(base, inbox.id)).toEqual(views)
    expect(await viewsOf(base, target.id)).toEqual([views[0]])
  })

  it('deleting a card from the Inbox', async () => {
    const { base, workspaces, now } = await setup()
    const inbox = workspaces.getState().createWorkspace({ ...input, name: 'Inbox' })
    await base.saveCanvas(inbox.id, serializeCanvas([sticky('a'), sticky('b')], [], camera, views))
    expect(await sortInboxCard(inbox.id, 'a', null, { storage: base, workspaces, now })).toMatchObject({ ok: true })
    expect(await viewsOf(base, inbox.id)).toEqual(views)
  })

  it('export to a file and import as a new workspace', async () => {
    const backend = createMemoryBackend()
    const source = createWorkspaceMeta({ name: 'Source', description: '', color: 'rose', icon: 'rocket' }, 1000)
    await backend.storage.saveCanvas(source.id, serializeCanvas([sticky('s1')], [], camera, views))
    const exported = await exportWorkspace(source, { storage: backend.storage, imageStorage: backend.images, now: () => 1_700_000_000_000 })
    const adopted: unknown[] = []
    const result = await importWorkspaceText(await exported.blob.text(), {
      storage: backend.storage,
      imageStorage: backend.images,
      adopt: (list) => {
        adopted.push(...list)
        return Promise.resolve(true)
      },
      existingNames: [],
      now: () => 5000,
    })
    expect(result.skippedItems).toBe(0)
    expect(adopted).toHaveLength(1)
    expect(deserializeCanvas((await backend.storage.loadCanvas(result.workspace.id)).canvas!).viewpoints).toEqual(views)
  })

  it('salvage from a damaged backup', () => {
    const stored = serializeCanvas([sticky('s1')], [], camera, views)
    expect(salvageCanvas(JSON.parse(JSON.stringify(stored)))?.viewpoints).toEqual(views)
  })
})
