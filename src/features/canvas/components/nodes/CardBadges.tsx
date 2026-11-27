import { memo } from 'react'
import { AlertTriangle, CalendarClock, CalendarDays, Hourglass, Route } from 'lucide-react'
import { cn } from '@/lib/cn'
import { useCanvasStore } from '@/stores/canvas-store-context'
import type { CardStatus } from '../../types/nodes'
import { blockedIds, criticalPathSets } from '../../utils/dependencies'
import { dueBadgeText, dueState, todayKey, type DueState } from '../../utils/due-dates'
import { t } from '@/i18n'

const TONE: Record<DueState, string> = {
  overdue: 'border-danger text-danger',
  today: 'border-accent text-ink',
  soon: 'border-accent text-ink',
  later: 'border-line text-muted',
  done: 'border-line text-muted',
}

const ICON: Record<DueState, typeof CalendarDays> = {
  overdue: AlertTriangle,
  today: CalendarClock,
  soon: CalendarClock,
  later: CalendarDays,
  done: CalendarDays,
}

const PILL = 'inline-flex items-center gap-1 rounded-full border bg-surface px-2 py-0.5 text-xs font-medium whitespace-nowrap shadow-sm'

/**
 * شارات التخطيط على حافة البطاقة السفلية (نصفها خارجها فلا تغطي المحتوى ولا الوسوم): الموعد، «محجوبة»، «حرجة».
 * كل شارة نص مع أيقونة (التأخر يُقال بالكلمة وبأيقونة تحذير) فلا يعتمد المعنى على اللون وحده.
 * غير تفاعلية (pointer-events: none): لا تعترض السحب ولا النقر على البطاقة.
 */
function CardBadgesImpl({ id, dueDate, status }: { id: string; dueDate?: string; status: CardStatus }) {
  const blocked = useCanvasStore((state) => blockedIds(state.nodes, state.edges).has(id))
  const critical = useCanvasStore((state) => state.criticalPathOn && criticalPathSets(state.nodes, state.edges).nodes.has(id))
  if (dueDate === undefined && !blocked && !critical) return null

  const today = todayKey()
  const state = dueDate === undefined ? null : dueState(dueDate, status === 'done', today)
  const DueIcon = state === null ? CalendarDays : ICON[state]
  return (
    <div className="pointer-events-none absolute -bottom-3 start-3 z-10 flex max-w-[calc(100%-1.5rem)] flex-wrap gap-1.5">
      {dueDate !== undefined && state !== null && (
        <span className={cn(PILL, TONE[state])} title={t('Due {date}', { date: dueDate })}>
          <DueIcon className="size-3 shrink-0" aria-hidden="true" />
          {dueBadgeText(dueDate, state, today)}
        </span>
      )}
      {blocked && (
        <span className={cn(PILL, 'border-line text-ink')} title={t('Waiting for a card that blocks this one')}>
          <Hourglass className="size-3 shrink-0" aria-hidden="true" />
          {t('Blocked')}
        </span>
      )}
      {critical && (
        <span className={cn(PILL, 'border-accent text-ink')} title={t('On the critical path')}>
          <Route className="size-3 shrink-0" aria-hidden="true" />
          {t('Critical')}
        </span>
      )}
    </div>
  )
}

export const CardBadges = memo(CardBadgesImpl)
