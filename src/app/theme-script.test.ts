// @vitest-environment jsdom
// أنواع Node غير محمّلة عمداً في كود التطبيق (انظر messages-ar.test.ts)؛ نقرأ الملفات من القرص كما هي الآن
// @ts-expect-error node:crypto بلا أنواع في هذا المشروع
import { createHash } from 'node:crypto'
// @ts-expect-error node:fs بلا أنواع في هذا المشروع
import { readFileSync } from 'node:fs'
// @ts-expect-error node:url بلا أنواع في هذا المشروع
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_PALETTE, PALETTES } from '@/lib/palette'

// fileURLToPath لا pathname: على ويندوز يبقي pathname ترميز %20 وشرطة البداية فيصير المسار F:\F:\...
const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8') as string
const html = read('../../index.html')
const vercel = read('../../vercel.json')
const script = html.match(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/)?.[1] ?? ''
const root = document.documentElement
const STORAGE_KEY = 'infinitespace:v1:ui'

/** يشغّل سكربت index.html كما يفعل المتصفح قبل أول رسم، بعد وضع قيمة في التخزين (نصاً خاماً أو كائن حالة) */
function runFirstPaint(stored?: string | Record<string, unknown>) {
  localStorage.clear()
  if (stored !== undefined) localStorage.setItem(STORAGE_KEY, typeof stored === 'string' ? stored : JSON.stringify({ state: stored }))
  new Function(script)()
}

beforeEach(() => {
  for (const name of ['data-palette', 'data-contrast', 'dir']) root.removeAttribute(name)
  root.setAttribute('data-theme', 'dark')
  root.setAttribute('lang', 'en')
})

describe('first-paint script in index.html', () => {
  it('is found, and sets the saved palette before React renders so there is no flash of the default colors', () => {
    expect(script).toContain('data-palette')
    runFirstPaint({ themeMode: 'light', palette: 'ocean' })
    expect(root.getAttribute('data-palette')).toBe('ocean')
    expect(root.getAttribute('data-theme')).toBe('light')
  })

  it('knows every palette except the default (which has no attribute), and no other', () => {
    for (const palette of PALETTES) {
      runFirstPaint({ palette })
      expect(root.getAttribute('data-palette'), palette).toBe(palette === DEFAULT_PALETTE ? null : palette)
      root.removeAttribute('data-palette')
    }
  })

  it('ignores unknown or hostile saved values and corrupt storage without throwing', () => {
    for (const palette of ['neon', '__proto__', 'ocean" onload="x', 7, null, ['ocean']]) {
      runFirstPaint({ palette })
      expect(root.hasAttribute('data-palette'), String(palette)).toBe(false)
    }
    expect(() => runFirstPaint('{not json')).not.toThrow()
    expect(root.hasAttribute('data-palette')).toBe(false)
    expect(root.getAttribute('data-theme')).toBe('dark')
  })

  it('still applies high contrast and the Arabic direction next to the palette', () => {
    runFirstPaint({ palette: 'forest', highContrast: true, language: 'ar' })
    expect(root.getAttribute('data-contrast')).toBe('high')
    expect(root.getAttribute('dir')).toBe('rtl')
    expect(root.getAttribute('data-palette')).toBe('forest')
  })
})

describe('Content-Security-Policy hash', () => {
  it('lists the hash of the current inline script in vercel.json (editing the script changes it)', () => {
    const hash = `sha256-${createHash('sha256').update(script, 'utf8').digest('base64')}`
    expect(vercel).toContain(`'${hash}'`)
    const listed = [...vercel.matchAll(/sha256-[A-Za-z0-9+/]+=*/g)].map((match) => match[0])
    expect(new Set(listed)).toEqual(new Set([hash]))
  })
})
