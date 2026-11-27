// @vitest-environment jsdom
import { lazy, useState, type ComponentType } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { click, renderNode } from '@/test-utils/render'
import { LazyOnOpen } from './LazyOnOpen'

function Harness({ Panel }: { Panel: ComponentType }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen((value) => !value)}>
        toggle
      </button>
      <LazyOnOpen open={open}>
        <Panel />
      </LazyOnOpen>
    </>
  )
}

function setup() {
  const loader = vi.fn(async () => ({ default: () => <p>loaded</p> }))
  return { loader, Panel: lazy(loader) }
}

describe('LazyOnOpen', () => {
  it('does not load the panel while it has never been open', async () => {
    const { loader, Panel } = setup()
    const { container, unmount } = await renderNode(<Harness Panel={Panel} />)
    expect(loader).not.toHaveBeenCalled()
    expect(container.textContent).toBe('toggle')
    await unmount()
  })

  it('loads the panel on the first open', async () => {
    const { loader, Panel } = setup()
    const { container, unmount } = await renderNode(<Harness Panel={Panel} />)
    await click(container.querySelector('button'))
    expect(loader).toHaveBeenCalledTimes(1)
    expect(container.textContent).toContain('loaded')
    await unmount()
  })

  it('keeps the panel mounted after it closes and never loads it twice', async () => {
    const { loader, Panel } = setup()
    const { container, unmount } = await renderNode(<Harness Panel={Panel} />)
    const toggle = container.querySelector('button')
    await click(toggle)
    await click(toggle)
    await click(toggle)
    expect(loader).toHaveBeenCalledTimes(1)
    expect(container.textContent).toContain('loaded')
    await unmount()
  })
})
