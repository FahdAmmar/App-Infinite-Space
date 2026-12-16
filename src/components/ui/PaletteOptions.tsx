import { useId } from 'react'
import { Check } from 'lucide-react'
import { cn } from '@/lib/cn'
import { PALETTES, PALETTE_SWATCHES } from '@/lib/palette'
import { t } from '@/i18n'
import { useUiStore } from '@/stores/ui-store'
import { paletteLabel } from './palette-label'

/**
 * شبكة خيارات اللوحات (ست معاينات). يستعملها المنتقي العائم في الرأس، وقسم الألوان في نافذة «البيانات» الذي يحلّ محله على الهاتف.
 * أزرار الراديو أصلية (input type=radio): الأسهم والتجميع وقراءة الحالة من المتصفح لا من كودنا. الاختيار يُطبَّق فوراً.
 * المعاينات تُرسم بألوان الوضع الحالي، فما يراه هو ما سيحصل عليه.
 */
export function PaletteOptions({ className }: { className?: string }) {
  const palette = useUiStore((state) => state.palette)
  const theme = useUiStore((state) => state.theme)
  const setPalette = useUiStore((state) => state.setPalette)
  const groupName = useId()

  return (
    <div role="radiogroup" aria-label={t('Theme colors')} className={cn('grid grid-cols-3 gap-1.5', className)}>
      {PALETTES.map((id) => {
        const swatch = PALETTE_SWATCHES[id][theme]
        const selected = palette === id
        return (
          <label
            key={id}
            className={cn(
              'flex cursor-pointer flex-col items-center gap-1.5 rounded-xl p-1.5 text-xs transition-colors hover:bg-surface',
              selected ? 'text-ink' : 'text-muted hover:text-ink',
            )}
          >
            <input type="radio" name={groupName} value={id} checked={selected} onChange={() => setPalette(id)} className="peer sr-only" />
            {/* معاينة مصغّرة للتطبيق: الخلفية، بطاقة، وشريط بلون التمييز. الاختيار يظهر بحلقة وعلامة صح معاً، لا باللون وحده */}
            <span
              aria-hidden="true"
              data-palette-swatch={id}
              style={{ backgroundColor: swatch.bg }}
              className={cn(
                'relative block h-12 w-full overflow-hidden rounded-lg border border-line transition-shadow',
                'peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent',
                selected && 'ring-2 ring-ink ring-offset-2 ring-offset-raised',
              )}
            >
              <span className="absolute inset-x-2 top-2 h-3.5 rounded-[5px]" style={{ backgroundColor: swatch.surface }} />
              <span className="absolute start-2 bottom-2 h-2 w-7 rounded-full" style={{ backgroundColor: swatch.accent }} />
              {selected && (
                <span className="absolute end-1 bottom-1 grid size-4 place-items-center rounded-full bg-primary text-primary-ink">
                  <Check className="size-3" strokeWidth={3} />
                </span>
              )}
            </span>
            <span>{paletteLabel(id)}</span>
          </label>
        )
      })}
    </div>
  )
}
