import type { Palette } from '@/lib/palette'
import { t } from '@/i18n'

/** اسم اللوحة المعروض. كل اسم حرفي داخل t() كي يجده فحص الترجمة (messages-ar.test.ts) ولا يُبنى من أجزاء. */
export function paletteLabel(palette: Palette): string {
  switch (palette) {
    case 'ember':
      return t('Ember')
    case 'ocean':
      return t('Ocean')
    case 'forest':
      return t('Forest')
    case 'lavender':
      return t('Lavender')
    case 'blossom':
      return t('Blossom')
    case 'graphite':
      return t('Graphite')
  }
}
