import { StickyNote } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useCanvasStore } from '@/stores/canvas-store-context'
import { selectNodeCount } from '@/stores/canvas-selectors'
import type { CanvasCommands } from '../hooks/useCanvasCommands'
import { t, tRich } from '@/i18n'

/**
 * إرشاد يظهر فقط والوحة فارغة. الحاوية لا تلتقط الفأرة (pointer-events-none) كي لا تمنع السحب
 * والتكبير على اللوحة تحتها؛ الزر وحده يلتقطها. على الهاتف نترك يسار النص لشريط الأدوات كي لا يمر النص تحته. الزر ضروري لمستخدمي اللمس الذين لا ينقرون مرتين بسهولة.
 */
export function EmptyCanvasHint({ commands }: { commands: CanvasCommands }) {
  const isEmpty = useCanvasStore((state) => selectNodeCount(state) === 0)
  if (!isEmpty) return null

  return (
    <div className="pointer-events-none absolute inset-0 z-[4] grid place-items-center p-6 max-sm:ps-24">
      <section aria-labelledby="canvas-empty-heading" className="max-w-sm text-center">
        <h2 id="canvas-empty-heading" className="font-display text-2xl font-bold tracking-tight">
          {t('A blank canvas')}
        </h2>
        {/* لوحة المفاتيح والفأرة */}
        <ul className="mt-3 space-y-1.5 text-sm leading-relaxed text-muted pointer-coarse:hidden">
          <li>{t('Double-click anywhere to add a sticky note.')}</li>
          <li>
            {tRich('Press {note} for a note or {text} for a text card.', {
              note: <kbd className="rounded border border-line bg-raised px-1.5 font-mono text-xs">N</kbd>,
              text: <kbd className="rounded border border-line bg-raised px-1.5 font-mono text-xs">T</kbd>,
            })}
          </li>
          <li>{tRich('Drop or paste images, press {link} for a link.', { link: <kbd className="rounded border border-line bg-raised px-1.5 font-mono text-xs">L</kbd> })}</li>
          <li>{t('Drag from the dots on a card to connect it to another.')}</li>
          <li>{t('Drag the background to pan, scroll or pinch to zoom.')}</li>
        </ul>
        {/* اللمس: لا نقر مزدوج مريح ولا لوحة مفاتيح */}
        <ul className="mt-3 hidden space-y-1.5 text-sm leading-relaxed text-muted pointer-coarse:block">
          <li>{t('Tap a tool below to add a card.')}</li>
          <li>{t('Press and hold a card or the background for more actions.')}</li>
          <li>{t('Drag from the dots on a card to connect it to another.')}</li>
          <li>{t('Drag the background to pan, pinch to zoom.')}</li>
        </ul>
        <Button variant="primary" onClick={() => commands.addNodeAtPointer('sticky')} className="pointer-events-auto mt-5">
          <StickyNote className="size-5" aria-hidden="true" />
          {t('Add a sticky note')}
        </Button>
      </section>
    </div>
  )
}
