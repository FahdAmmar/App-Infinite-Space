// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { PALETTES } from '@/lib/palette'
import { useUiStore } from '@/stores/ui-store'
import { click, renderNode, type Rendered } from '@/test-utils/render'
import { PaletteSection } from './PaletteSection'

let rendered: Rendered | null = null
beforeEach(() => {
  localStorage.clear()
  useUiStore.setState({ theme: 'dark', themeMode: 'dark', palette: 'ember' })
})
afterEach(async () => {
  await rendered?.unmount()
  rendered = null
})

const radios = () => [...(rendered?.container.querySelectorAll<HTMLInputElement>('input[type="radio"]') ?? [])]

describe('PaletteSection (the phone route to the palettes, like the language section)', () => {
  it('has a labelled section whose heading names the control and whose group is named the same', async () => {
    rendered = await renderNode(<PaletteSection />)
    const section = rendered.container.querySelector('section')
    const heading = rendered.container.querySelector('h3')
    expect(section?.getAttribute('aria-labelledby')).toBe(heading?.id)
    expect(heading?.textContent).toBe('Theme colors')
    expect(rendered.container.querySelector('[role="radiogroup"]')?.getAttribute('aria-label')).toBe('Theme colors')
  })

  it('lists every palette with the current one checked, and applies a choice at once', async () => {
    useUiStore.setState({ palette: 'forest' })
    rendered = await renderNode(<PaletteSection />)
    expect(radios().map((input) => input.value)).toEqual([...PALETTES])
    expect(radios().filter((input) => input.checked).map((input) => input.value)).toEqual(['forest'])
    await click(radios().find((input) => input.value === 'blossom') ?? null)
    expect(useUiStore.getState().palette).toBe('blossom')
    expect(radios().filter((input) => input.checked).map((input) => input.value)).toEqual(['blossom'])
  })
})
