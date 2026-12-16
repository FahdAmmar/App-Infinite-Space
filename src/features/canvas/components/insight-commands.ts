import type { ReactFlowInstance } from '@xyflow/react'
import { t } from '@/i18n'
import { downloadBlob } from '@/lib/download'
import type { CanvasStoreApi } from '@/stores/canvas-store'
import { useUiStore } from '@/stores/ui-store'
import { cardPreview } from '../utils/card-preview'
import { buildCalendar } from '../utils/ics-export'
import { jumpToCard } from '../utils/jump'
import { whatNext } from '../utils/what-next'

/** منطق أوامر «ماذا الآن» والتقويم وإعادة العرض؛ يُحمَّل عند أول استعمال (ميزانية حزمة المحرر) */
export function runInsight(kind: 'next' | 'calendar' | 'replay', api: CanvasStoreApi, flow: Pick<ReactFlowInstance, 'fitView'> & Parameters<typeof jumpToCard>[0]): void {
  const { nodes, edges, setReplayStep } = api.getState()
  const tell = (message: string) => useUiStore.getState().pushToast('info', message)
  if (kind === 'next') {
    const top = whatNext(nodes, edges)
    if (!top[0]) return tell(t('Nothing is waiting. Give a card a status or a due date first.'))
    jumpToCard(flow, api, top[0].id)
    tell(t('Next up: {list}', { list: top.map((node, index) => `${index + 1}. ${cardPreview(node).title}`).join(' · ') }))
  } else if (kind === 'calendar') {
    const calendar = buildCalendar(nodes)
    if (!calendar) return tell(t('No unfinished cards have a due date.'))
    downloadBlob(new Blob([calendar.text], { type: 'text/calendar;charset=utf-8' }), 'infinitespace.ics')
  } else {
    if (nodes.filter((node) => node.type !== 'group').length < 2) return tell(t('Add at least two cards to replay their growth.'))
    void flow.fitView({ includeHiddenNodes: true, duration: 300 })
    setReplayStep(1)
  }
}
