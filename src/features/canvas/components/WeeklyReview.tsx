import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { Button } from '@/components/ui/Button'
import { t, tn } from '@/i18n'
import { useCanvasStoreApi } from '@/stores/canvas-store-context'
import { useUiStore } from '@/stores/ui-store'
import { useWorkspaceStore } from '@/stores/workspace-store'
import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import type { CanvasCommands } from '../hooks/useCanvasCommands'
import { todayKey } from '../utils/due-dates'
import { buildWeeklyReview, weeklySteps, type WeeklyStepId } from '../utils/weekly-review'
import { LIST_LIMIT, ReviewCardList } from './ReviewCardList'

const COPY: Record<Exclude<WeeklyStepId, 'summary'>, { title: () => string; help: () => string }> = {
  inbox: { title: () => t('Sort your Inbox'), help: () => t('Ideas you captured quickly are waiting. Move each one onto a canvas, or delete it.') },
  overdue: { title: () => t('Overdue'), help: () => t('Cards past their due date. Finish them, move the date, or drop them.') },
  upcoming: { title: () => t('Due in the next 7 days'), help: () => t('What is coming this week. Is anything missing a card?') },
  forgotten: { title: () => t('Forgotten for a month'), help: () => t('Not touched in 30 days. Revive each one, connect it, or let it go.') },
  unconnected: { title: () => t('Unconnected cards'), help: () => t('Cards with no connection or [[link]]. Where does each one belong?') },
}

/**
 * المراجعة الأسبوعية: معالج خطوات فوق بيانات اللوحة (انظر utils/weekly-review.ts). الخطوة الفارغة تُتخطّى،
 * والوارد يظهر فقط إن كان فيه ما ينتظر وأنت لست فيه. لا يُحفظ شيء: هي نظرة تُحسب وقت الفتح.
 */
export function WeeklyReview({ nodes, edges, now, commands }: { nodes: readonly CanvasNode[]; edges: readonly CanvasEdge[]; now: number; commands: CanvasCommands }) {
  const api = useCanvasStoreApi()
  const navigate = useNavigate()
  const { workspaceId } = useParams()
  const inboxId = useUiStore((state) => state.inboxWorkspaceId)
  const inboxWaiting = useWorkspaceStore((state) => (inboxId === null || inboxId === workspaceId ? 0 : (state.workspaces.find((workspace) => workspace.id === inboxId)?.nodeCount ?? 0)))
  const review = useMemo(() => buildWeeklyReview(nodes, edges, now, todayKey(now)), [nodes, edges, now])
  const steps = useMemo(() => weeklySteps(review, inboxWaiting), [review, inboxWaiting])
  const [index, setIndex] = useState(0)
  const step = steps[Math.min(index, steps.length - 1)] ?? 'summary'
  const position = Math.min(index, steps.length - 1)

  const ids: Record<Exclude<WeeklyStepId, 'summary' | 'inbox'>, readonly string[]> = {
    overdue: review.overdueIds,
    upcoming: review.upcomingIds,
    forgotten: review.forgottenIds,
    unconnected: review.unconnectedIds,
  }

  const selectAll = (list: readonly string[]) => {
    api.getState().selectNodes([...list])
    commands.centerOnSelection()
  }

  return (
    <div className="mt-2 flex min-h-0 flex-1 flex-col px-3 pb-3">
      <p role="status" className="text-xs text-muted">
        {t('Step {current} of {total}', { current: position + 1, total: steps.length })}
      </p>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto py-2">
        {step === 'summary' ? (
          <section aria-label={t('Summary')} className="space-y-2">
            <h3 className="text-sm font-semibold">{t('This week')}</h3>
            <p dir="auto" className="text-sm">
              {review.doneThisWeekIds.length === 0 ? t('No cards were finished this week yet.') : tn(review.doneThisWeekIds.length, '1 card finished this week.', '{count} cards finished this week.')}
            </p>
            <ReviewCardList ids={review.doneThisWeekIds} nodes={nodes} now={now} showAge={false} onPick={commands.focusNode} />
          </section>
        ) : (
          <section aria-label={COPY[step].title()} className="space-y-2">
            <h3 className="text-sm font-semibold">{COPY[step].title()}</h3>
            <p dir="auto" className="text-sm text-muted">
              {COPY[step].help()}
            </p>
            {step === 'inbox' ? (
              <Button variant="secondary" size="sm" onClick={() => inboxId !== null && navigate(`/w/${inboxId}`)} className="w-full justify-center">
                {tn(inboxWaiting, '1 idea waiting in your Inbox: open it', '{count} ideas waiting in your Inbox: open it')}
              </Button>
            ) : (
              <>
                <ReviewCardList ids={ids[step]} nodes={nodes} now={now} showAge={step === 'forgotten'} onPick={commands.focusNode} />
                {ids[step].length > LIST_LIMIT && <p className="text-xs text-muted">{t('Showing {shown} of {count}.', { shown: LIST_LIMIT, count: ids[step].length })}</p>}
                <Button variant="secondary" size="sm" onClick={() => selectAll(ids[step])} className="w-full justify-center">
                  {tn(ids[step].length, 'Select the card', 'Select all {count} cards')}
                </Button>
              </>
            )}
          </section>
        )}
      </div>
      <div className="flex items-center justify-between gap-2 pt-1">
        <Button variant="secondary" size="sm" onClick={() => setIndex(Math.max(0, position - 1))} disabled={position === 0}>
          {t('Previous step')}
        </Button>
        {step === 'summary' ? (
          <Button size="sm" onClick={() => api.getState().setReviewOpen(false)}>
            {t('Finish review')}
          </Button>
        ) : (
          <Button size="sm" onClick={() => setIndex(position + 1)}>
            {t('Next step')}
          </Button>
        )}
      </div>
    </div>
  )
}
