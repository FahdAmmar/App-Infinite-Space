// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { click, renderNode, type Rendered } from '@/test-utils/render'
import type { WorkspaceMeta } from '../types/workspace'
import { WorkspaceFormDialog } from './WorkspaceFormDialog'

let rendered: Rendered | null = null

beforeEach(() => {
  // jsdom لا ينفذ <dialog>.showModal؛ نحاكيه بخاصية open كي يُرسم المحتوى
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute('open')
  }
})
afterEach(async () => {
  await rendered?.unmount()
  rendered = null
})

const setValue = async (element: HTMLInputElement, value: string) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

const sampleWorkspace = { id: 'w', name: 'Old', description: '', color: 'lapis', icon: 'sparkles', createdAt: 1, updatedAt: 1, lastOpenedAt: 1, nodeCount: 0, preview: [] } as unknown as WorkspaceMeta

const open = async (mode: 'create' | 'edit' = 'create', workspace?: WorkspaceMeta) => {
  const onSubmit = vi.fn()
  rendered = await renderNode(<WorkspaceFormDialog open mode={mode} workspace={workspace} onClose={() => undefined} onSubmit={onSubmit} />)
  const root = rendered.container
  return {
    root,
    onSubmit,
    name: root.querySelector('#workspace-name') as HTMLInputElement,
    submit: () => act(async () => root.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))),
  }
}

describe('WorkspaceFormDialog', () => {
  it('offers no template choice: a new workspace is always an empty canvas the user shapes freely', async () => {
    const { root } = await open()
    expect(root.querySelector('input[name="workspace-template"]')).toBeNull()
    expect(root.textContent).not.toContain('Start from')
    expect(root.textContent).not.toContain('Kanban')
  })

  it('still offers the name, description, color and icon fields when creating', async () => {
    const { root } = await open()
    expect(root.querySelector('#workspace-name')).not.toBeNull()
    expect(root.querySelector('#workspace-description')).not.toBeNull()
    expect(root.querySelectorAll('input[name="workspace-color"]').length).toBeGreaterThan(1)
    expect(root.querySelectorAll('input[name="workspace-icon"]').length).toBeGreaterThan(1)
  })

  it('leaves the name empty at first, so the user chooses it', async () => {
    const { name } = await open()
    expect(name.value).toBe('')
  })

  it('submits exactly what the user typed and picked, as a single argument', async () => {
    const { root, name, submit, onSubmit } = await open()
    await setValue(name, 'Notes')
    const rose = [...root.querySelectorAll('input[name="workspace-color"]')].find((input) => (input as HTMLInputElement).value === 'rose') as HTMLInputElement
    await click(rose)
    await submit()
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onSubmit.mock.calls[0]).toHaveLength(1)
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({ name: 'Notes', color: 'rose' })
  })

  it('refuses an empty name and does not submit', async () => {
    const { submit, onSubmit } = await open()
    await submit()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('edits an existing workspace with its current values', async () => {
    const { name, submit, onSubmit } = await open('edit', sampleWorkspace)
    expect(name.value).toBe('Old')
    await setValue(name, 'Renamed')
    await submit()
    expect(onSubmit.mock.calls[0]?.[0]).toMatchObject({ name: 'Renamed' })
  })
})
