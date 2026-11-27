import { useEffect, useMemo, useRef, type KeyboardEvent } from 'react'
import { AlertTriangle, CalendarClock, Check, X } from 'lucide-react'
import { IconButton } from '@/components/ui/Button'
import { PrintButton } from '@/components/ui/PrintButton'
import { cn } from '@/lib/cn'
import { useCanvasStore, useCanvasStoreApi } from '@/stores/canvas-store-context'
import type { CanvasNode } from '../types/nodes'
import type { CanvasCommands } from '../hooks/useCanvasCommands'
import { todayKey } from '../utils/due-dates'
import { buildTimeline, type TimelineItem } from '../utils/timeline'
import { t, tRich } from '@/i18n'

const EMPTY_NODES: readonly CanvasNode[] = []

/**
 * «الخط الزمني»: بطاقات اللوحة ذات الموعد بأسابيع جنباً إلى جنب (الاثنين أول الأسبوع). المتأخر في عمود خاص أولاً،
 * وأسبوع اليوم ثم ما بعده، و«Later» لما يتجاوز 12 أسبوعاً. عرض مشتق من اللوحة الحالية: لا يُخزَّن منه شيء،
 * والنقر على بطاقة فيه ينقل إليها على اللوحة. مغلق = لا حساب.
 */
export function TimelinePanel({ commands }: { commands: CanvasCommands }) {
  const api = useCanvasStoreApi()
  const open = useCanvasStore((state) => state.timelineOpen)
  const nodes = useCanvasStore((state) => (state.timelineOpen ? state.nodes : EMPTY_NODES))
  if (!open) return null
  return <TimelineBody nodes={nodes} commands={commands} onClose={() => api.getState().setTimelineOpen(false)} />
}

function ItemButton({ item, onPick }: { item: TimelineItem; onPick: (id: string) => void }) {
  const Icon = item.state === 'overdue' ? AlertTriangle : item.state === 'done' ? Check : CalendarClock
  return (
    <li>
      <button
        type="button"
        onClick={() => onPick(item.id)}
        className={cn(
          'flex w-full items-start gap-2 rounded-lg border bg-bg px-2.5 py-2 text-start text-sm transition-colors hover:bg-raised focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none',
          item.state === 'overdue' ? 'border-danger/70' : 'border-line',
          item.state === 'done' && 'text-muted',
        )}
      >
        <Icon className={cn('mt-0.5 size-3.5 shrink-0', item.state === 'overdue' ? 'text-danger' : 'text-muted')} aria-hidden="true" />
        <span className="min-w-0 flex-1">
          <span dir="auto" className={cn('block truncate', item.state === 'done' && 'line-through')}>
            {item.label}
          </span>
          <span className="block text-xs text-muted">{item.state === 'overdue' ? t('Overdue · {due}', { due: item.dueText }) : item.state === 'done' ? t('Done · {due}', { due: item.dueText }) : item.dueText}</span>
        </span>
      </button>
    </li>
  )
}

function Column({ title, subtitle, items, onPick, tone, current }: { title: string; subtitle?: string; items: TimelineItem[]; onPick: (id: string) => void; tone?: 'danger'; current?: boolean }) {
  return (
    <section aria-label={title} className={cn('w-56 shrink-0 rounded-xl border p-2', tone === 'danger' ? 'border-danger/60' : current ? 'border-accent' : 'border-line')}>
      <h3 className="px-1 text-xs font-semibold">
        {title}
        {subtitle && <span className="ms-1.5 font-normal text-muted">{subtitle}</span>}
      </h3>
      {items.length === 0 ? (
        <p className="px-1 py-3 text-xs text-muted">{t('Nothing due')}</p>
      ) : (
        <ul className="mt-1.5 space-y-1.5">
          {items.map((item) => (
            <ItemButton key={item.id} item={item} onPick={onPick} />
          ))}
        </ul>
      )}
    </section>
  )
}

function TimelineBody({ nodes, commands, onClose }: { nodes: readonly CanvasNode[]; commands: CanvasCommands; onClose: () => void }) {
  const timeline = useMemo(() => buildTimeline(nodes, todayKey()), [nodes])
  const panelRef = useRef<HTMLElement>(null)
  // التركيز عند الفتح كي يعمل Esc ولوحة المفاتيح مباشرة (كما في «النظرة العامة»)
  useEffect(() => panelRef.current?.focus(), [])

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      onClose()
    }
  }

  const dated = timeline.overdue.length + timeline.later.length + timeline.weeks.reduce((sum, week) => sum + week.items.length, 0)
  const notes = [timeline.undated > 0 ? `${timeline.undated} without a date` : '', timeline.doneEarlier > 0 ? `${timeline.doneEarlier} done earlier` : ''].filter(Boolean).join(' · ')

  return (
    <aside
      data-print-area
      ref={panelRef}
      tabIndex={-1}
      aria-label={t('Timeline')}
      onKeyDown={handleKeyDown}
      className="absolute end-3 bottom-[calc(6rem+var(--safe-bottom))] start-3 z-30 flex max-h-[46dvh] flex-col rounded-2xl border border-line bg-surface/95 shadow-pop backdrop-blur-md focus:outline-none sm:start-[4.5rem]"
    >
      <div className="flex items-center justify-between gap-2 px-3 pt-2.5">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">{t('Timeline')}</h2>
          {notes && <p className="truncate text-xs text-muted">{notes}</p>}
        </div>
        <PrintButton title={document.title} />
        <IconButton label={t('Close timeline (Esc)')} onClick={onClose} className="size-8">
          <X className="size-4" aria-hidden="true" />
        </IconButton>
      </div>
      {dated === 0 && (
        <p role="status" className="px-4 pt-3 text-sm text-muted">
          {tRich('No cards have a due date yet. Select a card and set one in its properties, or use the command palette ({today}, {tomorrow}).', {
            today: <span className="font-medium text-ink">{t('Due today')}</span>,
            tomorrow: <span className="font-medium text-ink">{t('Due tomorrow')}</span>,
          })}
        </p>
      )}
      <div className="mt-2 flex min-h-0 flex-1 gap-2 overflow-x-auto overflow-y-auto px-3 pb-3">
        {timeline.overdue.length > 0 && <Column title={t('Overdue')} items={timeline.overdue} onPick={commands.focusNode} tone="danger" />}
        {timeline.weeks.map((week) => (
          <Column key={week.start} title={week.isCurrent ? t('This week') : week.label} subtitle={week.isCurrent ? week.label : undefined} items={week.items} onPick={commands.focusNode} current={week.isCurrent} />
        ))}
        {timeline.later.length > 0 && <Column title={t('Later')} items={timeline.later} onPick={commands.focusNode} />}
      </div>
    </aside>
  )
}
