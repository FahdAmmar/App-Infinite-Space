// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { storage } from '@/services/persistence'
import { useWorkspaceStore } from '@/stores/workspace-store'
import type { WorkspaceMeta } from '@/features/workspaces/types/workspace'
import { renderNode } from '@/test-utils/render'
import { serializeCanvas } from '../persistence/canvas-codec'
import type { CanvasNode } from '../types/nodes'
import { createTextCard } from '../utils/node-factory'
import { clearBacklinkCache, useExternalBacklinks } from './useExternalBacklinks'

function card(id: string, title: string, content = '', createdAt = 1): CanvasNode {
  const base = createTextCard({ x: 0, y: 0 }, createdAt)
  return { ...base, id, data: { ...base.data, title, content } }
}

function meta(id: string, name: string, updatedAt: number): WorkspaceMeta {
  return { id, name, description: '', color: 'lapis', icon: 'folder-kanban', createdAt: 1, updatedAt, lastOpenedAt: null, nodeCount: 0, preview: [] }
}

function stored(nodes: CanvasNode[]) {
  return { canvas: serializeCanvas(nodes, [], { x: 0, y: 0, zoom: 1 }), unreadable: false, backupKey: null }
}

function Probe({ workspaceId, nodeId, nodes }: { workspaceId: string; nodeId: string; nodes: CanvasNode[] }) {
  const mentions = useExternalBacklinks(workspaceId, nodeId, nodes)
  return <p data-testid="out">{mentions.map((m) => `${m.workspaceName}:${m.label}`).join('|')}</p>
}

const reading = card('r', 'Reading')

describe('useExternalBacklinks', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    clearBacklinkCache()
  })
  afterEach(() => {
    vi.useRealTimers()
    useWorkspaceStore.setState({ workspaces: [] })
  })

  async function settle() {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400)
    })
  }

  it('lists a card from another workspace that links here', async () => {
    useWorkspaceStore.setState({ workspaces: [meta('w1', 'Books', 5), meta('w2', 'Ideas', 9)] })
    const load = vi.spyOn(storage, 'loadCanvas').mockResolvedValue(stored([card('a', 'Note', 'see [[Books/Reading]]')]))
    const view = await renderNode(<Probe workspaceId="w1" nodeId="r" nodes={[reading]} />)
    await settle()
    expect(view.container.querySelector('[data-testid=out]')?.textContent).toBe('Ideas:Note')
    expect(load).toHaveBeenCalledTimes(1)
    expect(load).toHaveBeenCalledWith('w2')
    await view.unmount()
  })

  it('reads nothing when there is only one workspace', async () => {
    useWorkspaceStore.setState({ workspaces: [meta('w1', 'Books', 5)] })
    const load = vi.spyOn(storage, 'loadCanvas')
    const view = await renderNode(<Probe workspaceId="w1" nodeId="r" nodes={[reading]} />)
    await settle()
    expect(load).not.toHaveBeenCalled()
    expect(view.container.querySelector('[data-testid=out]')?.textContent).toBe('')
    await view.unmount()
  })

  it('skips unreadable and failing workspaces without failing the rest', async () => {
    useWorkspaceStore.setState({ workspaces: [meta('w1', 'Books', 5), meta('w2', 'Broken', 9), meta('w3', 'Throws', 8), meta('w4', 'Good', 7)] })
    vi.spyOn(storage, 'loadCanvas').mockImplementation(async (id) => {
      if (id === 'w2') return { canvas: null, unreadable: true, backupKey: null }
      if (id === 'w3') throw new Error('blocked')
      return stored([card('g', 'Linker', '[[Books/Reading]]')])
    })
    const view = await renderNode(<Probe workspaceId="w1" nodeId="r" nodes={[reading]} />)
    await settle()
    expect(view.container.querySelector('[data-testid=out]')?.textContent).toBe('Good:Linker')
    await view.unmount()
  })

  it('reuses the cached index until the other workspace changes', async () => {
    useWorkspaceStore.setState({ workspaces: [meta('w1', 'Books', 5), meta('w2', 'Ideas', 9)] })
    const load = vi.spyOn(storage, 'loadCanvas').mockResolvedValue(stored([card('a', 'Note', '[[Books/Reading]]')]))
    const first = await renderNode(<Probe workspaceId="w1" nodeId="r" nodes={[reading]} />)
    await settle()
    await first.unmount()
    const second = await renderNode(<Probe workspaceId="w1" nodeId="r" nodes={[reading]} />)
    await settle()
    expect(load).toHaveBeenCalledTimes(1)
    await second.unmount()

    useWorkspaceStore.setState({ workspaces: [meta('w1', 'Books', 5), meta('w2', 'Ideas', 20)] })
    const third = await renderNode(<Probe workspaceId="w1" nodeId="r" nodes={[reading]} />)
    await settle()
    expect(load).toHaveBeenCalledTimes(2)
    await third.unmount()
  })
})
