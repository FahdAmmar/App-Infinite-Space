import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { t } from '@/i18n'
import { useCanvasStore, useCanvasStoreApi } from '@/stores/canvas-store-context'
import { formatDateLong, todayKey } from '../utils/due-dates'
import { replayOrder } from '../utils/replay'

const STEP_MS = 900

/**
 * شريط إعادة عرض نمو الفكرة. نافذة modal بخلفية شفافة: تبقى اللوحة مرئية لكنها خاملة،
 * فلا يمكن حذف بطاقة مخفية أو تعديلها أثناء العرض.
 */
export function ReplayBar() {
  const api = useCanvasStoreApi()
  const step = useCanvasStore((state) => state.replayStep) ?? 1
  const nodes = useCanvasStore((state) => state.nodes)
  const order = useMemo(() => replayOrder(nodes), [nodes])
  // مع تقليل الحركة يبدأ متوقفاً
  const [playing, setPlaying] = useState(() => !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  const ref = useRef<HTMLDialogElement>(null)
  const total = order.length
  const running = playing && step < total
  const shown = order[Math.min(step, total) - 1]

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
  }, [])
  useEffect(() => {
    if (!running) return
    const timer = setTimeout(() => api.getState().setReplayStep(step + 1), STEP_MS)
    return () => clearTimeout(timer)
  }, [api, running, step])

  const toggle = () => {
    if (running) return setPlaying(false)
    if (step >= total) api.getState().setReplayStep(1)
    setPlaying(true)
  }

  return (
    <dialog
      ref={ref}
      aria-label={t('Idea growth replay')}
      onClose={() => api.getState().setReplayStep(null)}
      onKeyDown={(event) => event.stopPropagation()}
      className="mx-auto mt-auto mb-[calc(6rem+var(--safe-bottom))] w-[min(28rem,calc(100%-1.5rem))] rounded-2xl border border-line bg-surface p-3 text-ink shadow-pop backdrop:bg-transparent"
    >
      <p className="text-sm">
        {t('Card {step} of {total}', { step, total })}
        {shown && <span className="text-muted"> · {formatDateLong(todayKey(shown.data.createdAt))}</span>}
      </p>
      <input type="range" min={1} max={total} value={step} aria-label={t('Replay timeline')} className="my-2 w-full accent-(--color-accent)" onChange={(event) => { setPlaying(false); api.getState().setReplayStep(Number(event.target.value)) }} />
      <div className="flex justify-between gap-2">
        <Button variant="secondary" size="sm" onClick={toggle}>{running ? t('Pause') : t('Play')}</Button>
        <Button variant="ghost" size="sm" onClick={() => ref.current?.close()}>{t('Close')}</Button>
      </div>
    </dialog>
  )
}
