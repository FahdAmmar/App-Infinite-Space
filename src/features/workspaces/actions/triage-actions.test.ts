// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { deserializeCanvas, serializeCanvas } from '@/features/canvas/persistence/canvas-codec'
import type { CanvasEdge } from '@/features/canvas/types/edges'
import type { CanvasNode } from '@/features/canvas/types/nodes'
import { createGroup, createStickyNote } from '@/features/canvas/utils/node-factory'
import { LocalStorageAdapter } from '@/services/persistence/local-storage-adapter'
import type { KeyValueStore } from '@/services/persistence/storage-adapter'
import { createWorkspaceStore } from '@/stores/workspace-store'
import { loadTriageCards, sortInboxCard } from './triage-actions'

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

const input = { name: 'W', description: '', color: 'saffron' as const, icon: 'lightbulb' as const }

async function setup() {
  const base = new LocalStorageAdapter(new FakeStore())
  const workspaces = createWorkspaceStore(base)
  await workspaces.getState().hydrate()
  const inbox = workspaces.getState().createWorkspace({ ...input, name: 'Inbox' })
  const target = workspaces.getState().createWorkspace({ ...input, name: 'Target' })
  let clock = 9000
  const deps = { storage: base, workspaces, now: () => clock++ }
  const note = (id: string, text: string, createdAt: number): CanvasNode => {
    const base = createStickyNote({ x: 0, y: 0 }, createdAt)
    return { ...base, id, data: { ...base.data, title: '', content: text } } as CanvasNode
  }
  const seed = async (nodes: CanvasNode[], edges: CanvasEdge[] = []) => base.saveCanvas(inbox.id, serializeCanvas(nodes, edges, { x: 0, y: 0, zoom: 1 }))
  const inboxNodes = async () => deserializeCanvas((await base.loadCanvas(inbox.id)).canvas!).nodes
  return { base, workspaces, inbox, target, deps, note, seed, inboxNodes }
}

describe('loadTriageCards', () => {
  it('lists the cards oldest first with a short excerpt, without groups', async () => {
    const { deps, inbox, note, seed } = await setup()
    await seed([note('b', 'second idea', 20), note('a', 'first idea ' + 'x'.repeat(500), 10), { ...createGroup({ x: 0, y: 0 }, 5), id: 'g' } as CanvasNode])
    const result = await loadTriageCards(inbox.id, deps)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.cards.map((card) => card.id)).toEqual(['a', 'b'])
    expect(result.cards[0]?.title.startsWith('first idea')).toBe(true)
    expect((result.cards[0]?.title.length ?? 0) <= 120).toBe(true)
  })

  it('is empty for an Inbox with no canvas yet and fails clearly when unreadable', async () => {
    const { deps, base, inbox } = await setup()
    expect(await loadTriageCards(inbox.id, deps)).toEqual({ ok: true, cards: [] })
    ;(base as unknown as { loadCanvas: unknown }).loadCanvas = async () => ({ canvas: null, unreadable: true })
    expect(await loadTriageCards(inbox.id, deps)).toMatchObject({ ok: false })
  })
})

describe('sortInboxCard', () => {
  it('sends a card to a workspace and removes it from the Inbox, keeping the others', async () => {
    const { deps, base, inbox, target, note, seed, inboxNodes, workspaces } = await setup()
    await seed([note('a', 'one', 1), note('b', 'two', 2)])
    expect(await sortInboxCard(inbox.id, 'a', target.id, deps)).toEqual({ ok: true, count: 1 })
    expect((await inboxNodes()).map((node) => node.id)).toEqual(['b'])
    const moved = deserializeCanvas((await base.loadCanvas(target.id)).canvas!).nodes
    expect(moved).toHaveLength(1)
    expect(moved[0]?.type === 'sticky' && moved[0].data.content).toBe('one')
    expect(workspaces.getState().workspaces.find((w) => w.id === inbox.id)?.nodeCount).toBe(1)
  })

  it('drops connections to a removed card but keeps the rest', async () => {
    const { deps, base, inbox, note, seed } = await setup()
    const edge = (source: string, target: string) => ({ id: `${source}-${target}`, source, target }) as CanvasEdge
    await seed([note('a', 'a', 1), note('b', 'b', 2), note('c', 'c', 3)], [edge('a', 'b'), edge('b', 'c')])
    await sortInboxCard(inbox.id, 'a', null, deps)
    const decoded = deserializeCanvas((await base.loadCanvas(inbox.id)).canvas!)
    expect(decoded.nodes.map((node) => node.id)).toEqual(['b', 'c'])
    expect(decoded.edges.map((e) => e.id)).toEqual(['b-c'])
  })

  it('deletes a card without touching any other workspace', async () => {
    const { deps, base, target, inbox, note, seed, inboxNodes } = await setup()
    await seed([note('a', 'one', 1)])
    expect(await sortInboxCard(inbox.id, 'a', null, deps)).toEqual({ ok: true, count: 1 })
    expect(await inboxNodes()).toHaveLength(0)
    expect((await base.loadCanvas(target.id)).canvas).toBeNull()
  })

  it('keeps the card in the Inbox when the target cannot take it', async () => {
    const { deps, inbox, note, seed, inboxNodes } = await setup()
    await seed([note('a', 'one', 1)])
    const result = await sortInboxCard(inbox.id, 'a', 'missing-workspace', deps)
    expect(result.ok).toBe(false)
    expect(await inboxNodes()).toHaveLength(1)
  })

  it('says so when the card is already gone', async () => {
    const { deps, inbox, target, note, seed } = await setup()
    await seed([note('a', 'one', 1)])
    expect(await sortInboxCard(inbox.id, 'zzz', target.id, deps)).toMatchObject({ ok: false })
  })
})
