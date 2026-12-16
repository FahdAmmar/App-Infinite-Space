import { CalendarCheck, Dices, Link2Off, Hourglass, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Button, IconButton } from '@/components/ui/Button'
import { cn } from '@/lib/cn'
import { t, tn } from '@/i18n'
import { useCanvasStore, useCanvasStoreApi } from '@/stores/canvas-store-context'
import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import type { CanvasCommands } from '../hooks/useCanvasCommands'
import { nodeLabel } from '../utils/outline'
import { buildReview, pickResurface, STALE_DAY_OPTIONS, type StaleDays } from '../utils/review'
import { ReviewCardList as CardList } from './ReviewCardList'
import { WeeklyReview } from './WeeklyReview'
import { ArgumentBalanceSection } from './ArgumentBalanceSection'

const EMPTY_NODES: readonly CanvasNode[] = []
const EMPTY_EDGES: readonly CanvasEdge[] = []
const LIST_LIMIT = 6

/**
 * «مراجعة الأفكار»: ما يستحق العودة إليه. الفكرة المدوَّنة ثم المنسية لا تفيد أحداً، فهذه اللوحة تعيد إلى الواجهة
 * البطاقات التي لم تُلمس منذ مدة، والبطاقات التي لا تتصل بشيء، وتقترح فكرة عشوائية قديمة.
 * مشتقة من بيانات اللوحة وقت الفتح فقط؛ لا يُخزَّن منها شيء (انظر utils/review.ts).
 */
export function ReviewPanel({ commands }: { commands: CanvasCommands }) {
  const api = useCanvasStoreApi()
  const open = useCanvasStore((state) => state.reviewOpen)
  const weekly = useCanvasStore((state) => state.reviewWeekly)
  const nodes = useCanvasStore((state) => (state.reviewOpen ? state.nodes : EMPTY_NODES))
  const edges = useCanvasStore((state) => (state.reviewOpen ? state.edges : EMPTY_EDGES))
  if (!open) return null
  return <ReviewBody key={weekly ? 'weekly' : 'standard'} weekly={weekly} nodes={nodes} edges={edges} commands={commands} onClose={() => api.getState().setReviewOpen(false)} />
}

function ReviewBody({ weekly, nodes, edges, commands, onClose }: { weekly: boolean; nodes: readonly CanvasNode[]; edges: readonly CanvasEdge[]; commands: CanvasCommands; onClose: () => void }) {
  const api = useCanvasStoreApi()
  // «الآن» تُثبَّت عند فتح اللوحة: لا تتغير القوائم أثناء قراءتها
  const [now] = useState(() => Date.now())
  const [staleDays, setStaleDays] = useState<StaleDays>(30)
  const [picked, setPicked] = useState<string | null>(null)
  const panelRef = useRef<HTMLElement>(null)
  const summary = useMemo(() => buildReview(nodes, edges, now, staleDays), [nodes, edges, now, staleDays])
  useEffect(() => panelRef.current?.focus(), [])

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      onClose()
    }
  }

  const selectCards = (ids: readonly string[]) => {
    api.getState().selectNodes([...ids])
    commands.centerOnSelection()
  }

  const resurface = () => {
    const id = pickResurface(summary, Math.random, picked)
    if (id === null) return
    setPicked(id)
    commands.focusNode(id)
  }
  const pickedNode = picked === null ? null : nodes.find((node) => node.id === picked)

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      aria-label={t('Review ideas')}
      onKeyDown={handleKeyDown}
      className="absolute top-[calc(4.5rem+var(--safe-top))] start-[calc(0.75rem+var(--safe-left))] z-20 flex max-h-[calc(100dvh-11.5rem-var(--safe-top)-var(--safe-bottom))] w-80 flex-col rounded-2xl border border-line bg-surface/95 shadow-pop backdrop-blur-md focus:outline-none max-sm:end-3 max-sm:w-auto sm:start-[4.5rem]"
    >
      <div className="flex items-center justify-between gap-2 px-3 pt-2.5">
        <h2 className="text-sm font-semibold">{weekly ? t('Weekly review') : t('Review ideas')}</h2>
        <div className="flex items-center gap-1">
          {!weekly && (
            <Button variant="secondary" size="sm" onClick={() => api.getState().setReviewWeekly(true)}>
              <CalendarCheck className="size-4" aria-hidden="true" />
              {t('Weekly review')}
            </Button>
          )}
        <IconButton label={t('Close review (Esc)')} onClick={onClose} className="size-8">
          <X className="size-4" aria-hidden="true" />
        </IconButton>
        </div>
      </div>

      {weekly ? (
        <WeeklyReview nodes={nodes} edges={edges} now={now} commands={commands} />
      ) : summary.cards === 0 ? (
        <p role="status" className="px-4 py-6 text-center text-sm text-muted">
          {t('The canvas is empty. Add some cards to review them here.')}
        </p>
      ) : (
        <div className="mt-2 min-h-0 flex-1 space-y-4 overflow-y-auto px-3 pb-3">
          <section aria-label={t('Resurface an idea')} className="space-y-2">
            <Button variant="secondary" size="sm" onClick={resurface} disabled={summary.staleIds.length + summary.loneIds.length === 0} className="w-full justify-center">
              <Dices className="size-4" aria-hidden="true" />
              {t('Resurface an idea')}
            </Button>
            {pickedNode && (
              <p role="status" dir="auto" className="rounded-xl border border-line bg-bg px-3 py-2 text-sm">
                {nodeLabel(pickedNode)}
              </p>
            )}
          </section>

          <ArgumentBalanceSection nodes={nodes} edges={edges} onPick={commands.focusNode} />

          <section aria-label={t('Forgotten cards')} className="space-y-1.5">
            <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">{t('Forgotten cards')}</h3>
            <div role="group" aria-label={t('Not edited for')} className="flex gap-1">
              {STALE_DAY_OPTIONS.map((days) => (
                <button
                  key={days}
                  type="button"
                  aria-pressed={staleDays === days}
                  onClick={() => setStaleDays(days)}
                  className={cn(
                    'flex-1 rounded-lg border px-2 py-1 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none',
                    staleDays === days ? 'border-accent bg-accent/12 text-accent' : 'border-line text-muted hover:bg-raised hover:text-ink',
                  )}
                >
                  {tn(days, '1 day', '{count} days')}
                </button>
              ))}
            </div>
            {summary.staleIds.length === 0 ? (
              <p role="status" className="flex items-center gap-2 px-1 text-sm text-muted">
                <Hourglass className="size-4 shrink-0" aria-hidden="true" />
                {t('Nothing here has been left untouched this long.')}
              </p>
            ) : (
              <>
                <CardList ids={summary.staleIds} nodes={nodes} now={now} showAge onPick={commands.focusNode} />
                {summary.staleIds.length > LIST_LIMIT && <p className="px-2 text-xs text-muted">{t('And {count} more', { count: summary.staleIds.length - LIST_LIMIT })}</p>}
                <Button variant="ghost" size="sm" onClick={() => selectCards(summary.staleIds)}>
                  {tn(summary.staleIds.length, 'Select the card', 'Select all {count} cards')}
                </Button>
              </>
            )}
          </section>

          <section aria-label={t('Unconnected cards')} className="space-y-1.5">
            <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">{t('Unconnected cards')}</h3>
            {summary.loneIds.length === 0 ? (
              <p role="status" className="flex items-center gap-2 px-1 text-sm text-muted">
                <Link2Off className="size-4 shrink-0" aria-hidden="true" />
                {t('Every card is connected to another one.')}
              </p>
            ) : (
              <>
                <p className="px-1 text-xs text-muted">{t('No arrow and no [[idea link]] reaches these cards.')}</p>
                <CardList ids={summary.loneIds} nodes={nodes} now={now} showAge={false} onPick={commands.focusNode} />
                {summary.loneIds.length > LIST_LIMIT && <p className="px-2 text-xs text-muted">{t('And {count} more', { count: summary.loneIds.length - LIST_LIMIT })}</p>}
                <Button variant="ghost" size="sm" onClick={() => selectCards(summary.loneIds)}>
                  {tn(summary.loneIds.length, 'Select the card', 'Select all {count} cards')}
                </Button>
              </>
            )}
          </section>
        </div>
      )}
    </aside>
  )
}
