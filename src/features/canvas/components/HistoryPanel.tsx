import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Check, History, X } from 'lucide-react'
import { IconButton } from '@/components/ui/Button'
import { cn } from '@/lib/cn'
import { t } from '@/i18n'
import { useCanvasStore, useCanvasStoreApi } from '@/stores/canvas-store-context'
import type { HistorySteps } from '@/stores/canvas-history'
import { describeChange } from '../utils/history-labels'

/** مهلة الانتظار قبل إعادة حساب الأسماء: السحب يغيّر اللوحة كل إطار والفرق يمر على مئة خطوة */
const RECOMPUTE_DELAY_MS = 150

/**
 * «سجل التراجع»: قائمة بآخر خطوات التعديل بأسمائها؛ النقر على خطوة يعيد اللوحة إلى ما بعدها (تراجع أو إعادة بعدة خطوات دفعة واحدة).
 * الأسماء مشتقة من الفرق بين اللقطات عند الطلب، والقائمة المغلقة لا تحسب شيئاً. الخطوات المتراجَع عنها تظهر باهتة فوق الحالة الحالية.
 */
export function HistoryPanel() {
  const api = useCanvasStoreApi()
  const open = useCanvasStore((state) => state.historyOpen)
  if (!open) return null
  return <HistoryBody onClose={() => api.getState().setHistoryOpen(false)} />
}

function HistoryBody({ onClose }: { onClose: () => void }) {
  const api = useCanvasStoreApi()
  const nodes = useCanvasStore((state) => state.nodes)
  const edges = useCanvasStore((state) => state.edges)
  const canUndo = useCanvasStore((state) => state.canUndo)
  const canRedo = useCanvasStore((state) => state.canRedo)
  const [steps, setSteps] = useState<HistorySteps>(() => api.getState().getHistorySteps(describeChange))
  const panelRef = useRef<HTMLElement>(null)
  useEffect(() => panelRef.current?.focus(), [])

  useEffect(() => {
    const timer = window.setTimeout(() => setSteps(api.getState().getHistorySteps(describeChange)), RECOMPUTE_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [api, nodes, edges, canUndo, canRedo])

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      onClose()
    }
  }

  // بعد القفز تُعاد بناء الصفوف فيضيع تركيز الزر المنقور؛ نعيده إلى اللوحة كي يبقى Escape (وتنقل لوحة المفاتيح) يعمل
  const pick = (action: () => boolean) => {
    action()
    panelRef.current?.focus()
  }

  const empty = steps.undo.length === 0 && steps.redo.length === 0
  // ترتيب العرض: الأبعد في المستقبل أولاً ثم الأقرب، ثم الحالة الحالية وما قبلها نزولاً إلى البداية
  const redoRows = [...steps.redo].reverse()

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      aria-label={t('Undo history')}
      onKeyDown={handleKeyDown}
      className="absolute bottom-[calc(6rem+var(--safe-bottom))] start-3 z-30 flex max-h-[46dvh] w-[min(18rem,calc(100%-1.5rem))] flex-col rounded-2xl border border-line bg-surface/95 shadow-pop backdrop-blur-md focus:outline-none sm:start-[4.5rem]"
    >
      <div className="flex items-center justify-between gap-2 px-3 pt-2.5">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold">
          <History className="size-4 text-muted" aria-hidden="true" />
          {t('Undo history')}
        </h2>
        <IconButton label={t('Close history (Esc)')} onClick={onClose} className="size-8">
          <X className="size-4" aria-hidden="true" />
        </IconButton>
      </div>
      {empty ? (
        <p role="status" className="px-4 py-4 text-sm text-muted">
          {t('No changes yet. Your edits will be listed here.')}
        </p>
      ) : (
        <ol className="mt-2 min-h-0 flex-1 space-y-1 overflow-y-auto px-3 pb-3" aria-label={t('Steps, newest first')}>
          {redoRows.map((label, row) => {
            // الصف الأول هنا هو الأبعد؛ للوصول إليه نعيد كل الخطوات حتى موضعه (العدد = الطول - الفهرس)
            const count = redoRows.length - row
            return (
              <StepRow key={`redo-${row}`} label={label} muted onPick={() => pick(() => api.getState().redoSteps(count))} hint={t('Undone — click to redo')} />
            )
          })}
          {steps.undo.map((label, row) => (
            <StepRow key={`undo-${row}`} label={label} current={row === 0} onPick={() => pick(() => api.getState().undoSteps(row))} hint={row === 0 ? t('Current state') : t('Go back to this step')} />
          ))}
          <StepRow label={t('Start')} onPick={() => pick(() => api.getState().undoSteps(steps.undo.length))} hint={t('Go back to the start')} start />
        </ol>
      )}
    </aside>
  )
}

function StepRow({ label, onPick, hint, current, muted, start }: { label: string; onPick: () => void; hint: string; current?: boolean; muted?: boolean; start?: boolean }) {
  return (
    <li>
      <button
        type="button"
        onClick={onPick}
        title={hint}
        aria-current={current ? 'step' : undefined}
        className={cn(
          'flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-start text-sm transition-colors hover:bg-raised focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none',
          current ? 'border-accent bg-raised font-medium' : 'border-line bg-bg',
          muted && 'text-muted italic',
          start && 'text-muted',
        )}
      >
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {current && <Check className="size-3.5 shrink-0 text-accent" aria-hidden="true" />}
      </button>
    </li>
  )
}
