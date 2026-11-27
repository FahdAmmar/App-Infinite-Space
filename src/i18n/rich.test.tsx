// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { renderNode } from '@/test-utils/render'
import { tRich } from './rich'
import { activateLanguage } from './translate'

afterEach(() => activateLanguage('en', {}))

describe('tRich', () => {
  it('places elements where the sentence puts them', async () => {
    const { container, unmount } = await renderNode(<p>{tRich('Press {key} to start.', { key: <kbd>N</kbd> })}</p>)
    expect(container.textContent).toBe('Press N to start.')
    expect(container.querySelector('kbd')?.textContent).toBe('N')
    await unmount()
  })

  it('lets the translation move the element to another position', async () => {
    activateLanguage('ar', { 'Press {key} to start.': 'للبدء اضغط {key}.' })
    const { container, unmount } = await renderNode(<p>{tRich('Press {key} to start.', { key: <kbd>N</kbd> })}</p>)
    expect(container.textContent).toBe('للبدء اضغط N.')
    await unmount()
  })
})
