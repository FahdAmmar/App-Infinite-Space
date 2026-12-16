// ملف CSS يُقرأ بـ Node لا بـ ?raw: Vitest يُفرغ ملفات CSS المستوردة (الطول 0). أنواع Node غير محمّلة عمداً في كود التطبيق (انظر messages-ar.test.ts)
// @ts-expect-error node:fs بلا أنواع في هذا المشروع
import { readFileSync } from 'node:fs'
// @ts-expect-error node:url بلا أنواع في هذا المشروع
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { contrastRatio, parseRootRules, resolveTokens } from '@/test-utils/css-tokens'
import { DEFAULT_PALETTE, PALETTES, PALETTE_SWATCHES, isPalette, type Palette } from './palette'
import type { Theme } from './theme'

// fileURLToPath لا pathname: على ويندوز يبقي pathname ترميز %20 وشرطة البداية فيصير المسار F:\F:\...
const css = readFileSync(fileURLToPath(new URL('../styles/index.css', import.meta.url)), 'utf8') as string
const rules = parseRootRules(css)
const THEMES: readonly Theme[] = ['dark', 'light']
const token = (tokens: Record<string, string>, name: string): string => {
  const value = tokens[name]
  if (!value) throw new Error(`missing token ${name}`)
  return value
}
/** السمات كما يضعها App.tsx على <html>: اللوحة الأصلية بلا سمة data-palette */
const attrsFor = (theme: Theme, palette: Palette, contrast = false) => ({
  theme,
  ...(palette === DEFAULT_PALETTE ? {} : { palette }),
  ...(contrast ? { contrast: 'high' } : {}),
})
const combos = THEMES.flatMap((theme) => PALETTES.map((palette) => ({ theme, palette })))

describe('isPalette', () => {
  it('accepts every palette and nothing else (the value comes from untrusted storage)', () => {
    for (const palette of PALETTES) expect(isPalette(palette)).toBe(true)
    for (const bad of ['neon', 'Ember', '', '__proto__', 'constructor', 0, null, undefined, {}, ['ocean']]) {
      expect(isPalette(bad)).toBe(false)
    }
  })

  it('lists the default palette first and without duplicates', () => {
    expect(PALETTES[0]).toBe(DEFAULT_PALETTE)
    expect(new Set(PALETTES).size).toBe(PALETTES.length)
  })
})

describe('palette CSS', () => {
  it('gives the default palette no block, and every other palette one block per theme plus a high-contrast accent', () => {
    expect(css).not.toContain(`data-palette='${DEFAULT_PALETTE}'`)
    for (const palette of PALETTES.filter((id) => id !== DEFAULT_PALETTE)) {
      for (const theme of THEMES) {
        const plain = rules.filter((rule) => rule.attrs.theme === theme && rule.attrs.palette === palette && !rule.attrs.contrast)
        const high = rules.filter((rule) => rule.attrs.theme === theme && rule.attrs.palette === palette && rule.attrs.contrast === 'high')
        expect(plain, `${palette}/${theme}`).toHaveLength(1)
        expect(high, `${palette}/${theme} high contrast`).toHaveLength(1)
        expect(Object.keys(high[0]?.vars ?? {})).toEqual(['--c-accent'])
      }
    }
  })

  it.each(combos)('$palette in $theme keeps text, muted text, accent and connection colors readable', ({ theme, palette }) => {
    const tokens = resolveTokens(rules, attrsFor(theme, palette))
    const text = token(tokens, '--c-text')
    const accent = token(tokens, '--c-accent')
    const surfaces = ['--c-bg', '--c-surface', '--c-raised'].map((name) => token(tokens, name))
    for (const surface of surfaces) {
      expect(contrastRatio(text, surface), 'text').toBeGreaterThanOrEqual(7)
      expect(contrastRatio(token(tokens, '--c-muted'), surface), 'muted text').toBeGreaterThanOrEqual(4.5)
      expect(contrastRatio(accent, surface), 'accent as text or a link').toBeGreaterThanOrEqual(4.5)
    }
    expect(contrastRatio(token(tokens, '--c-accent-ink'), accent), 'text on an accent button').toBeGreaterThanOrEqual(4.5)
    // الوصلات رسوم لا نص: حد WCAG لمكوّنات الواجهة 3:1 فوق خلفية اللوحة
    for (const edge of ['--edge-from', '--edge-to']) {
      expect(contrastRatio(token(tokens, edge), token(tokens, '--c-bg')), edge).toBeGreaterThanOrEqual(3)
    }
  })

  it.each(combos)('$palette in $theme with high contrast still reaches 7:1 for text, muted text and accent', ({ theme, palette }) => {
    const tokens = resolveTokens(rules, attrsFor(theme, palette, true))
    for (const name of ['--c-bg', '--c-surface']) {
      const surface = token(tokens, name)
      for (const foreground of ['--c-text', '--c-muted', '--c-accent']) {
        expect(contrastRatio(token(tokens, foreground), surface), `${foreground} on ${name}`).toBeGreaterThanOrEqual(7)
      }
    }
  })

  it('lets high contrast win over a palette for borders, text and (in light) the background, while the accent keeps the palette hue', () => {
    for (const theme of THEMES) {
      const reference = resolveTokens(rules, attrsFor(theme, DEFAULT_PALETTE, true))
      for (const palette of PALETTES.filter((id) => id !== DEFAULT_PALETTE)) {
        const tokens = resolveTokens(rules, attrsFor(theme, palette, true))
        for (const name of ['--c-line', '--c-text', '--c-muted']) expect(tokens[name], `${palette}/${theme} ${name}`).toBe(reference[name])
        if (theme === 'light') expect(tokens['--c-bg']).toBe('#ffffff')
        expect(tokens['--c-accent'], `${palette}/${theme} accent`).not.toBe(reference['--c-accent'])
      }
    }
  })

  it.each(combos)('the picker preview for $palette in $theme matches the real colors', ({ theme, palette }) => {
    const tokens = resolveTokens(rules, attrsFor(theme, palette))
    expect(PALETTE_SWATCHES[palette][theme]).toEqual({
      bg: token(tokens, '--c-bg'),
      surface: token(tokens, '--c-surface'),
      accent: token(tokens, '--c-accent'),
    })
  })
})
