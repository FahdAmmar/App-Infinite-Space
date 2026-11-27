import { ArrowDown, ArrowUp, RotateCcw, StickyNote } from 'lucide-react'
import { useMemo } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { Button, IconButton } from '@/components/ui/Button'
import { t } from '@/i18n'
import { useCanvasStore, useCanvasStoreApi } from '@/stores/canvas-store-context'
import { hasSlideNotes, orderSlides, slideTitle } from '../utils/presentation'

/**
 * ترتيب الشرائح: كل مجموعة شريحة، والترتيب الافتراضي هو القراءة (من الأعلى إلى الأسفل). هنا يحرّك المستخدم شريحة
 * لأعلى أو لأسفل فيُثبَّت الترتيب كله في حقل slide بالمجموعات (خطوة تراجع لكل حركة). أزرار لا سحب وإفلات:
 * تعمل بلوحة المفاتيح وقارئ الشاشة واللمس بلا مكتبة. تُحمَّل عند الفتح فقط (انظر EditorOverlays).
 */
export function SlideOrderDialog() {
  const api = useCanvasStoreApi()
  const open = useCanvasStore((state) => state.slidesOpen)
  const nodes = useCanvasStore((state) => state.nodes)
  const slides = useMemo(() => (open ? orderSlides(nodes) : []), [open, nodes])
  const manual = slides.some((slide) => slide.type === 'group' && slide.data.slide !== undefined)

  const move = (index: number, by: -1 | 1) => {
    const ids = slides.map((slide) => slide.id)
    const target = index + by
    const moved = ids[index]
    const other = ids[target]
    if (moved === undefined || other === undefined) return
    ids[index] = other
    ids[target] = moved
    api.getState().setSlideOrder(ids)
  }

  return (
    <Dialog open={open} onClose={() => api.getState().setSlidesOpen(false)} title={t('Slide order')} description={t('Each group is a slide. Move slides up or down to set the order of the presentation.')}>
      {slides.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">{t('No groups yet. Each group becomes one slide.')}</p>
      ) : (
        <ol className="max-h-[55vh] space-y-1 overflow-auto pe-1">
          {slides.map((slide, index) => {
            const title = slideTitle(slide, index)
            return (
              <li key={slide.id} className="flex items-center gap-2 rounded-xl border border-line px-3 py-2">
                <span className="w-6 shrink-0 text-center text-xs text-muted tabular-nums">{index + 1}</span>
                <span dir="auto" className="min-w-0 flex-1 truncate text-sm">
                  {title}
                </span>
                {hasSlideNotes(slide) && <StickyNote className="size-4 shrink-0 text-muted" role="img" aria-label={t('Has speaker notes')} />}
                <IconButton label={t('Move “{title}” up', { title })} disabled={index === 0} onClick={() => move(index, -1)} className="size-8">
                  <ArrowUp className="size-4" aria-hidden="true" />
                </IconButton>
                <IconButton label={t('Move “{title}” down', { title })} disabled={index === slides.length - 1} onClick={() => move(index, 1)} className="size-8">
                  <ArrowDown className="size-4" aria-hidden="true" />
                </IconButton>
              </li>
            )
          })}
        </ol>
      )}
      <div className="mt-4 flex items-center justify-between gap-2">
        <Button variant="secondary" size="sm" disabled={!manual} onClick={() => api.getState().resetSlideOrder()}>
          <RotateCcw className="size-4" aria-hidden="true" />
          {t('Reset to reading order')}
        </Button>
        <Button data-autofocus size="sm" onClick={() => api.getState().setSlidesOpen(false)}>
          {t('Done')}
        </Button>
      </div>
    </Dialog>
  )
}
