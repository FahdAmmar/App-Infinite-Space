import { useEffect, useMemo, useRef, type KeyboardEvent } from 'react'
import { AlertTriangle, CalendarClock, Hourglass, Link2Off, Repeat, Tag, X, type LucideIcon } from 'lucide-react'
import { IconButton } from '@/components/ui/Button'
import { PrintButton } from '@/components/ui/PrintButton'
import { cn } from '@/lib/cn'
import { useCanvasStore, useCanvasStoreApi } from '@/stores/canvas-store-context'
import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import type { CanvasCommands } from '../hooks/useCanvasCommands'
import { buildOverview, type Overview } from '../utils/overview'
import { t, tRich, tn } from '@/i18n'

const EMPTY_NODES: readonly CanvasNode[] = []
const EMPTY_EDGES: readonly CanvasEdge[] = []

/**
 * «النظرة العامة»: ملخص لصحة اللوحة كمشروع (الإنجاز الكلي، الحالات، تقدّم كل مجموعة، البطاقات المنفردة، الوسوم).
 * كله مشتق من بيانات اللوحة الحالية؛ لا يُحسب شيء والنافذة مغلقة، ولا يُخزَّن منه شيء.
 */
export function OverviewPanel({ commands }: { commands: CanvasCommands }) {
  const api = useCanvasStoreApi()
  const open = useCanvasStore((state) => state.overviewOpen)
  const nodes = useCanvasStore((state) => (state.overviewOpen ? state.nodes : EMPTY_NODES))
  const edges = useCanvasStore((state) => (state.overviewOpen ? state.edges : EMPTY_EDGES))
  if (!open) return null
  return <OverviewBody nodes={nodes} edges={edges} commands={commands} onClose={() => api.getState().setOverviewOpen(false)} />
}

function Bar({ percent, label, className }: { percent: number; label: string; className?: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className={cn('h-2 overflow-hidden rounded-full bg-raised', className)}>
      <div className="h-full rounded-full bg-accent transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${percent}%` }} />
    </div>
  )
}

/** صف «يحتاج انتباهاً»: نص واضح (لا لون وحده) وزر يحدّد البطاقات المعنية ويقرّب العرض منها */
function AttentionRow({ icon: Icon, title, hint, tone, onClick }: { icon: LucideIcon; title: string; hint?: string; tone?: 'danger'; onClick?: () => void }) {
  const body = (
    <>
      <Icon className={cn('size-4 shrink-0', tone === 'danger' ? 'text-danger' : 'text-muted')} aria-hidden="true" />
      <span className="min-w-0 flex-1">
        {title}
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
    </>
  )
  const base = 'flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-start text-sm'
  return onClick ? (
    <button
      type="button"
      onClick={onClick}
      className={cn(base, 'transition-colors hover:bg-raised focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none', tone === 'danger' ? 'border-danger/60' : 'border-line')}
    >
      {body}
    </button>
  ) : (
    <p role="status" className={cn(base, 'border-line')}>
      {body}
    </p>
  )
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl border border-line bg-bg px-3 py-2">
      <dd className="font-mono text-lg leading-tight font-semibold">{value}</dd>
      <dt className="text-xs text-muted">{label}</dt>
    </div>
  )
}

function StatusSplit({ overview }: { overview: Overview }) {
  const { none, doing, done } = overview.status
  const total = Math.max(1, overview.cards)
  const part = (count: number) => `${(count / total) * 100}%`
  return (
    <div>
      <div aria-hidden="true" className="flex h-2 overflow-hidden rounded-full bg-raised">
        <span style={{ width: part(done) }} className="bg-accent" />
        <span style={{ width: part(doing) }} className="bg-accent/45" />
      </div>
      <p className="mt-1.5 text-xs text-muted">
        {tRich('{done} done · {doing} in progress · {none} no status', {
          done: <span className="font-medium text-ink">{done}</span>,
          doing: <span className="font-medium text-ink">{doing}</span>,
          none: <span className="font-medium text-ink">{none}</span>,
        })}
      </p>
    </div>
  )
}

function OverviewBody({ nodes, edges, commands, onClose }: { nodes: readonly CanvasNode[]; edges: readonly CanvasEdge[]; commands: CanvasCommands; onClose: () => void }) {
  const api = useCanvasStoreApi()
  const overview = useMemo(() => buildOverview(nodes, edges), [nodes, edges])
  const panelRef = useRef<HTMLElement>(null)
  // التركيز عند الفتح: بدونه يذهب Esc والتمرير بلوحة المفاتيح إلى اللوحة خلفها (بعد الفتح من لوحة الأوامر لا يوجد عنصر مركَّز داخلها)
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
  const attention = overview.overdueIds.length + overview.soonIds.length + overview.blockedIds.length > 0 || overview.dependencyLoop

  return (
    <aside
      data-print-area
      ref={panelRef}
      tabIndex={-1}
      aria-label={t('Project overview')}
      onKeyDown={handleKeyDown}
      className="absolute top-[calc(4.5rem+var(--safe-top))] start-[calc(0.75rem+var(--safe-left))] z-20 flex max-h-[calc(100dvh-11.5rem-var(--safe-top)-var(--safe-bottom))] w-80 flex-col rounded-2xl border border-line bg-surface/95 shadow-pop backdrop-blur-md focus:outline-none max-sm:end-3 max-sm:w-auto sm:start-[4.5rem]"
    >
      <div className="flex items-center justify-between gap-2 px-3 pt-2.5">
        <h2 className="text-sm font-semibold">{t('Overview')}</h2>
        <PrintButton title={document.title} />
        <IconButton label={t('Close overview (Esc)')} onClick={onClose} className="size-8">
          <X className="size-4" aria-hidden="true" />
        </IconButton>
      </div>

      {overview.cards === 0 ? (
        <p role="status" className="px-4 py-6 text-center text-sm text-muted">
          {t('The canvas is empty. Add some cards to see progress here.')}
        </p>
      ) : (
        <div className="mt-2 min-h-0 flex-1 space-y-4 overflow-y-auto px-3 pb-3">
          <section aria-label={t('Overall progress')}>
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-muted">
                {overview.progress.tracked === 0 ? t('Give cards a status to track progress') : t('{done} of {tracked} tracked cards done', { done: overview.progress.done, tracked: overview.progress.tracked })}
              </span>
              <span className="font-mono text-sm font-semibold tabular-nums">{overview.progress.percent}%</span>
            </div>
            <Bar percent={overview.progress.percent} label={t('Overall progress')} className="mt-1.5" />
            <div className="mt-3">
              <StatusSplit overview={overview} />
            </div>
          </section>

          <dl className="grid grid-cols-3 gap-2">
            <Stat label={t('Cards')} value={overview.cards} />
            <Stat label={t('Connections')} value={overview.connections} />
            <Stat label={t('Locked')} value={overview.locked} />
            {overview.checklist.total > 0 && <Stat label={t('Checklist items')} value={`${overview.checklist.done}/${overview.checklist.total}`} />}
            <Stat label={t('Groups')} value={overview.groups.length} />
          </dl>

          {attention && (
            <section aria-label={t('Needs attention')} className="space-y-1.5">
              <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">{t('Needs attention')}</h3>
              {overview.overdueIds.length > 0 && (
                <AttentionRow
                  icon={AlertTriangle}
                  tone="danger"
                  title={tn(overview.overdueIds.length, '1 card is overdue', '{count} cards are overdue')}
                  hint={t('Select them')}
                  onClick={() => selectCards(overview.overdueIds)}
                />
              )}
              {overview.soonIds.length > 0 && (
                <AttentionRow
                  icon={CalendarClock}
                  title={tn(overview.soonIds.length, '1 card is due within 3 days', '{count} cards are due within 3 days')}
                  hint={t('Select them')}
                  onClick={() => selectCards(overview.soonIds)}
                />
              )}
              {overview.blockedIds.length > 0 && (
                <AttentionRow
                  icon={Hourglass}
                  title={tn(overview.blockedIds.length, '1 card is blocked', '{count} cards are blocked')}
                  hint={t('Waiting for a card that has to finish first')}
                  onClick={() => selectCards(overview.blockedIds)}
                />
              )}
              {overview.dependencyLoop && <AttentionRow icon={Repeat} title={t('Some dependencies form a loop')} hint={t('Cards in a loop wait for each other, so none can start')} />}
            </section>
          )}

          {overview.groups.length > 0 && (
            <section aria-label={t('Groups')}>
              <h3 className="mb-1 text-xs font-semibold tracking-wide text-muted uppercase">{t('Groups')}</h3>
              <ul>
                {overview.groups.map((group) => (
                  <li key={group.id}>
                    <button
                      type="button"
                      onClick={() => commands.focusNode(group.id)}
                      className="w-full rounded-lg px-2 py-1.5 text-start transition-colors hover:bg-raised focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
                    >
                      <span className="flex items-baseline justify-between gap-2 text-sm">
                        <span dir="auto" className="min-w-0 flex-1 truncate">
                          {group.label}
                        </span>
                        <span className="shrink-0 font-mono text-xs text-muted tabular-nums">
                          {group.progress.tracked === 0 ? tn(group.cards, '1 card', '{count} cards') : `${group.progress.percent}%`}
                        </span>
                      </span>
                      {group.progress.tracked > 0 && <Bar percent={group.progress.percent} label={t('{name} progress', { name: group.label })} className="mt-1 h-1.5" />}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {overview.unconnectedIds.length > 0 && overview.connections > 0 && (
            <AttentionRow
              icon={Link2Off}
              title={tn(overview.unconnectedIds.length, '1 card has no connections', '{count} cards have no connections')}
              hint={t('Select them to connect or tidy')}
              onClick={() => selectCards(overview.unconnectedIds)}
            />
          )}

          {overview.tags.length > 0 && (
            <section aria-label={t('Tags')}>
              <h3 className="mb-1.5 text-xs font-semibold tracking-wide text-muted uppercase">{t('Top tags')}</h3>
              <ul className="flex flex-wrap gap-1.5">
                {overview.tags.map(({ tag, count }) => (
                  <li key={tag}>
                    <button
                      type="button"
                      onClick={() => api.getState().setTagFilter(tag)}
                      className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-xs transition-colors hover:bg-raised focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
                    >
                      <Tag className="size-3 text-muted" aria-hidden="true" />
                      <span dir="auto">{tag}</span>
                      <span className="font-mono text-muted">{count}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </aside>
  )
}
