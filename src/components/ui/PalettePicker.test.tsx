// @vitest-environment jsdom
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PALETTES, PALETTE_SWATCHES } from '@/lib/palette'
import { useUiStore } from '@/stores/ui-store'
import { click, renderNode, type Rendered } from '@/test-utils/render'
import { PalettePicker } from './PalettePicker'

let rendered: Rendered | null = null
beforeEach(() => {
  localStorage.clear()
  useUiStore.setState({ theme: 'dark', themeMode: 'dark', palette: 'ember' })
})
afterEach(async () => {
  await rendered?.unmount()
  rendered = null
})

const trigger = () => rendered?.container.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]') ?? null
const panel = () => rendered?.container.querySelector('[role="dialog"]') ?? null
const radios = () => [...(rendered?.container.querySelectorAll<HTMLInputElement>('input[type="radio"]') ?? [])]
const radio = (id: string) => radios().find((input) => input.value === id) ?? null
const open = async () => {
  rendered = await renderNode(<PalettePicker />)
  await click(trigger())
}
const press = async (target: Element, key: string) =>
  act(async () => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
  })
/** jsdom يعيد اللون المضبوط بصيغة rgb(): نحوّل #rrggbb إليها للمقارنة */
const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16)
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`
}

describe('PalettePicker', () => {
  it('is a closed, labelled button until it is opened', async () => {
    rendered = await renderNode(<PalettePicker />)
    expect(trigger()?.getAttribute('aria-label')).toBe('Theme colors')
    expect(trigger()?.getAttribute('aria-expanded')).toBe('false')
    expect(panel()).toBeNull()
  })

  it('opens a dialog with one radio per palette, the current one checked and focused', async () => {
    useUiStore.setState({ palette: 'forest' })
    await open()
    expect(trigger()?.getAttribute('aria-expanded')).toBe('true')
    expect(panel()?.getAttribute('aria-label')).toBe('Theme colors')
    expect(radios().map((input) => input.value)).toEqual([...PALETTES])
    expect(radios().filter((input) => input.checked).map((input) => input.value)).toEqual(['forest'])
    expect(document.activeElement).toBe(radio('forest'))
    // أزرار راديو أصلية في مجموعة واحدة: الأسهم والتجميع من المتصفح
    expect(new Set(radios().map((input) => input.name)).size).toBe(1)
    expect(rendered?.container.querySelector('[role="radiogroup"]')).not.toBeNull()
  })

  it('applies a choice at once, keeps the panel open for comparing, and saves it', async () => {
    await open()
    await click(radio('ocean'))
    expect(useUiStore.getState().palette).toBe('ocean')
    expect(radio('ocean')?.checked).toBe(true)
    expect(radio('ember')?.checked).toBe(false)
    expect(panel()).not.toBeNull()
    const saved = JSON.parse(localStorage.getItem('infinitespace:v1:ui') ?? '{}') as { state?: { palette?: string } }
    expect(saved.state?.palette).toBe('ocean')
  })

  it('shows the selection with a check mark as well as a ring (not by color alone), on one option only', async () => {
    await open()
    expect(rendered?.container.querySelectorAll('[data-palette-swatch] svg')).toHaveLength(1)
    expect(rendered?.container.querySelector('[data-palette-swatch="ember"] svg')).not.toBeNull()
    await click(radio('graphite'))
    expect(rendered?.container.querySelectorAll('[data-palette-swatch] svg')).toHaveLength(1)
    expect(rendered?.container.querySelector('[data-palette-swatch="graphite"] svg')).not.toBeNull()
  })

  it('previews each palette in the colors of the current mode', async () => {
    await open()
    const swatch = (id: string) => rendered?.container.querySelector<HTMLElement>(`[data-palette-swatch="${id}"]`)
    expect(swatch('ocean')?.style.backgroundColor).toBe(rgb(PALETTE_SWATCHES.ocean.dark.bg))
    await act(async () => useUiStore.getState().setThemeMode('light'))
    expect(swatch('ocean')?.style.backgroundColor).toBe(rgb(PALETTE_SWATCHES.ocean.light.bg))
  })

  it('closes on Escape without letting the key reach canvas shortcuts, and returns focus to its button', async () => {
    await open()
    const reachedDocument = vi.fn()
    document.addEventListener('keydown', reachedDocument)
    await press(radio('ember') as Element, 'Escape')
    document.removeEventListener('keydown', reachedDocument)
    expect(panel()).toBeNull()
    expect(document.activeElement).toBe(trigger())
    expect(reachedDocument).not.toHaveBeenCalled()
  })

  it('leaves other keys alone while closed (Escape elsewhere must still work)', async () => {
    rendered = await renderNode(<PalettePicker />)
    const reachedDocument = vi.fn()
    document.addEventListener('keydown', reachedDocument)
    await press(trigger() as Element, 'Escape')
    document.removeEventListener('keydown', reachedDocument)
    expect(reachedDocument).toHaveBeenCalledTimes(1)
  })

  it('closes when the pointer goes down outside, but not inside', async () => {
    await open()
    await act(async () => radio('lavender')?.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })))
    expect(panel()).not.toBeNull()
    await act(async () => document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true })))
    expect(panel()).toBeNull()
  })

  it('closes when the keyboard moves focus out of it, but not when focus moves between its options', async () => {
    await open()
    await act(async () => radio('ocean')?.focus())
    expect(panel()).not.toBeNull()
    const outside = document.createElement('button')
    document.body.appendChild(outside)
    await act(async () => outside.focus())
    expect(panel()).toBeNull()
    outside.remove()
  })

  it('toggles from its button', async () => {
    await open()
    await click(trigger())
    expect(panel()).toBeNull()
    await click(trigger())
    expect(panel()).not.toBeNull()
  })
})
