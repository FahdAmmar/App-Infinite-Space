import type { Theme } from './theme'

/**
 * لوحة الألوان: بُعد مستقل عن الوضع (داكن/فاتح). الوضع يحدد السطوع، واللوحة تحدد الصبغة (الخلفيات والتمييز وتدرج الوصلات).
 * لذلك كل لوحة لها قيم في الوضعين، ويمكن الجمع بين أي لوحة وأي وضع.
 */
export type Palette = 'ember' | 'ocean' | 'forest' | 'lavender' | 'blossom' | 'graphite'

/** اللوحة الأصلية: لا تحمل سمة data-palette ولا كتلة CSS، فقيم :root الأساسية هي مصدرها الوحيد. */
export const DEFAULT_PALETTE: Palette = 'ember'

/** ترتيب العرض في المنتقي. أي إضافة هنا تتطلب كتلة CSS في index.css وتعديل سكربت index.html (يفحصهما palette.test.ts). */
export const PALETTES: readonly Palette[] = ['ember', 'ocean', 'forest', 'lavender', 'blossom', 'graphite']

export function isPalette(value: unknown): value is Palette {
  return typeof value === 'string' && (PALETTES as readonly string[]).includes(value)
}

/** ألوان معاينة المنتقي: خلفية اللوحة وسطح البطاقة ولون التمييز. */
export interface PaletteSwatch {
  bg: string
  surface: string
  accent: string
}

/**
 * نسخة من قيم CSS لرسم المعاينة دون تطبيق اللوحة على الصفحة كلها (متغيرات CSS تسري على :root فقط).
 * palette.test.ts يقارنها بقيم index.css بعد تطبيق التتالي الفعلي، فلا يمكن أن تنحرف عنها بصمت.
 */
export const PALETTE_SWATCHES: Readonly<Record<Palette, Readonly<Record<Theme, PaletteSwatch>>>> = {
  ember: {
    dark: { bg: '#0a0a0b', surface: '#111113', accent: '#ff8a3d' },
    light: { bg: '#f2f2f2', surface: '#ffffff', accent: '#a94d08' },
  },
  ocean: {
    dark: { bg: '#080c12', surface: '#0e141c', accent: '#4db2ff' },
    light: { bg: '#eef3f8', surface: '#ffffff', accent: '#0b5fa8' },
  },
  forest: {
    dark: { bg: '#08100c', surface: '#0e1812', accent: '#5ddb94' },
    light: { bg: '#eef4f0', surface: '#ffffff', accent: '#17753f' },
  },
  lavender: {
    dark: { bg: '#0c0a12', surface: '#131019', accent: '#b39bff' },
    light: { bg: '#f3f1f9', surface: '#ffffff', accent: '#5b3fd1' },
  },
  blossom: {
    dark: { bg: '#120a0d', surface: '#1a1014', accent: '#ff7a9c' },
    light: { bg: '#f9f0f3', surface: '#ffffff', accent: '#b3123f' },
  },
  graphite: {
    dark: { bg: '#0a0a0b', surface: '#111113', accent: '#d9d9de' },
    light: { bg: '#f2f2f2', surface: '#ffffff', accent: '#2b2b30' },
  },
}
