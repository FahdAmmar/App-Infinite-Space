import { PaletteOptions } from '@/components/ui/PaletteOptions'
import { t } from '@/i18n'

/**
 * ألوان السمة داخل نافذة البيانات أيضاً: على الهاتف يخفي رأس لوحة التحكم زر المنتقي (لا مكان له بعرض 320px)،
 * فهذا هو طريق اختيارها هناك، مثل قسم اللغة.
 */
export function PaletteSection() {
  return (
    <section aria-labelledby="data-palette-heading" className="space-y-3 border-t border-line pt-6">
      <h3 id="data-palette-heading" className="font-display text-base font-semibold">
        {t('Theme colors')}
      </h3>
      <p className="text-sm leading-relaxed text-muted">{t('Pick the colors of the whole app. It is saved on this device and works with light and dark.')}</p>
      <PaletteOptions />
    </section>
  )
}
