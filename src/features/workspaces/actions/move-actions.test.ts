// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { deserializeCanvas, serializeCanvas } from '@/features/canvas/persistence/canvas-codec'
import { createGroup, createStickyNote, createTextCard } from '@/features/canvas/utils/node-factory'
import type { CanvasEdge } from '@/features/canvas/types/edges'
import type { CanvasNode } from '@/features/canvas/types/nodes'
import { LocalStorageAdapter } from '@/services/persistence/local-storage-adapter'
import { type KeyValueStore } from '@/services/persistence/storage-adapter'
import { createWorkspaceStore } from '@/stores/workspace-store'
import { appendToWorkspace, buildMoveClipboard } from './move-actions'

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

async function setup() {
  const base = new LocalStorageAdapter(new FakeStore())
  const workspaces = createWorkspaceStore(base)
  await workspaces.getState().hydrate()
  const target = workspaces.getState().createWorkspace({ name: 'Target', description: '', color: 'saffron', icon: 'lightbulb' })
  let clock = 5000
  return { base, workspaces, target, deps: { storage: base, workspaces, now: () => clock++ } }
}

const sticky = (id: string, x: number, y: number, extra: Partial<CanvasNode> = {}): CanvasNode => ({ ...createStickyNote({ x, y }, 1), id, selected: true, ...extra }) as CanvasNode
const edge = (source: string, target: string): CanvasEdge => ({ id: `${source}-${target}`, source, target }) as CanvasEdge

describe('buildMoveClipboard', () => {
  it('takes the selection with its internal connections and leaves locked cards behind', () => {
    const locked = { ...sticky('c', 0, 0), data: { ...sticky('c', 0, 0).data, locked: true } } as CanvasNode
    const nodes = [sticky('a', 0, 0), sticky('b', 300, 0), locked, { ...sticky('z', 600, 0), selected: false } as CanvasNode]
    const { clip, lockedKept } = buildMoveClipboard(nodes, [edge('a', 'b'), edge('b', 'z'), edge('a', 'c')])
    expect(clip?.nodes.map((node) => node.id)).toEqual(['a', 'b'])
    expect(clip?.edges.map((e) => e.id)).toEqual(['a-b'])
    expect(lockedKept).toBe(1)
  })

  it('returns nothing when only locked cards are selected', () => {
    const locked = { ...sticky('c', 0, 0), data: { ...sticky('c', 0, 0).data, locked: true } } as CanvasNode
    expect(buildMoveClipboard([locked], []).clip).toBeNull()
  })
})

describe('appendToWorkspace', () => {
  it('puts cards on an empty workspace at the origin with fresh ids and keeps their connections', async () => {
    const { deps, base, target, workspaces } = await setup()
    const clip = { nodes: [sticky('a', 500, 500), sticky('b', 800, 500)], edges: [edge('a', 'b')] }
    const result = await appendToWorkspace(target.id, clip, deps)
    expect(result).toEqual({ ok: true, count: 2 })
    const decoded = deserializeCanvas((await base.loadCanvas(target.id)).canvas!)
    expect(decoded.nodes).toHaveLength(2)
    expect(decoded.nodes.map((node) => node.id)).not.toContain('a')
    expect(Math.min(...decoded.nodes.map((node) => node.position.x))).toBe(0)
    expect(Math.min(...decoded.nodes.map((node) => node.position.y))).toBe(0)
    expect(decoded.edges).toHaveLength(1)
    expect(workspaces.getState().workspaces.find((w) => w.id === target.id)?.nodeCount).toBe(2)
  })

  it('places them below existing content, aligned to its left edge', async () => {
    const { deps, base, target } = await setup()
    const existing = createTextCard({ x: 0, y: 0 }, 1)
    existing.position = { x: 120, y: 40 }
    await base.saveCanvas(target.id, serializeCanvas([existing], [], { x: 0, y: 0, zoom: 1 }))
    await appendToWorkspace(target.id, { nodes: [sticky('a', 10, 10)], edges: [] }, deps)
    const decoded = deserializeCanvas((await base.loadCanvas(target.id)).canvas!)
    const added = decoded.nodes.find((node) => node.id !== existing.id)!
    expect(added.position.x).toBe(120)
    expect(added.position.y).toBeGreaterThan(existing.position.y + (existing.height ?? 0))
  })

  it('keeps group members inside their moved group', async () => {
    const { deps, base, target } = await setup()
    const group = { ...createGroup({ x: 300, y: 300 }, 1), id: 'g', selected: true } as CanvasNode
    const child = { ...sticky('k', 0, 0), position: { x: 20, y: 20 }, parentId: 'g' } as CanvasNode
    await appendToWorkspace(target.id, { nodes: [group, child], edges: [] }, deps)
    const decoded = deserializeCanvas((await base.loadCanvas(target.id)).canvas!)
    const movedGroup = decoded.nodes.find((node) => node.type === 'group')!
    const movedChild = decoded.nodes.find((node) => node.type === 'sticky')!
    expect(movedChild.parentId).toBe(movedGroup.id)
    expect(movedChild.position).toEqual({ x: 20, y: 20 })
  })

  it('refuses an unknown or unreadable workspace without writing anything', async () => {
    const { deps, base, target } = await setup()
    expect(await appendToWorkspace('missing', { nodes: [sticky('a', 0, 0)], edges: [] }, deps)).toMatchObject({ ok: false })
    ;(base as unknown as { loadCanvas: unknown }).loadCanvas = async () => ({ canvas: null, unreadable: true })
    expect(await appendToWorkspace(target.id, { nodes: [sticky('a', 0, 0)], edges: [] }, deps)).toMatchObject({ ok: false })
  })

  it('reports a storage failure instead of throwing', async () => {
    const { deps, base, target } = await setup()
    ;(base as unknown as { saveCanvas: unknown }).saveCanvas = async () => {
      throw new Error('boom')
    }
    expect(await appendToWorkspace(target.id, { nodes: [sticky('a', 0, 0)], edges: [] }, deps)).toMatchObject({ ok: false })
  })
})
