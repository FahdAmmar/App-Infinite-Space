import { memo } from 'react'
import { Check } from 'lucide-react'
import { useCanvasStoreApi } from '@/stores/canvas-store-context'
import type { CardStatus } from '../../types/nodes'
import { t } from '@/i18n'

const STATUS_LABELS: Record<CardStatus, string> = { none: t('No status'), doing: t('In progress'), done: t('Done') }

/**
 * دائرة الحالة في زاوية البطاقة (مرجع Kinopio): نقرة واحدة تنقلها لا شيء ← قيد العمل ← تم.
 * زر حقيقي يعمل بلوحة المفاتيح، وnodrag كي لا تبدأ النقرة سحب البطاقة. الحالة تظهر بالشكل (نصف ممتلئ/علامة صح)
 * لا باللون وحده.
 */
function StatusRingImpl({ id, status }: { id: string; status: CardStatus }) {
  const api = useCanvasStoreApi()
  return (
    <button
      type="button"
      data-status={status}
      aria-label={t('Status: {status}. Activate to change.', { status: STATUS_LABELS[status] })}
      title={t('{status} — click to change', { status: STATUS_LABELS[status] })}
      className="status-ring nodrag nopan"
      onClick={(event) => {
        event.stopPropagation()
        api.getState().cycleNodeStatus(id)
      }}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      {status === 'done' && <Check className="size-3" strokeWidth={3} aria-hidden="true" />}
      {status === 'doing' && <span aria-hidden="true" className="status-ring-half" />}
    </button>
  )
}

export const StatusRing = memo(StatusRingImpl)
