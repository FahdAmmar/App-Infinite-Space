import { createPortal } from 'react-dom'
import { cardPreview } from '../../utils/card-preview'
import type { CanvasNode } from '../../types/nodes'
import { formatDate, todayKey } from '../../utils/due-dates'
import { t } from '@/i18n'

const WIDTH = 288
const GAP = 6

/**
 * معاينة صغيرة للبطاقة الهدف عند التمرير على رابط [[ ]] (أو التركيز عليه بلوحة المفاتيح)، دون مغادرة مكانك.
 * تُرسم في البوابة (body) لا داخل البطاقة: إطار البطاقة يقص ما يخرج منه ويكبّره التكبير، والمعاينة يجب أن تبقى مقروءة.
 * للقراءة فقط (pointer-events: none): النقر على الرابط نفسه هو ما يقفز.
 */
export function WikiPreview({ id, anchor, node }: { id: string; anchor: DOMRect; node: CanvasNode }) {
  const preview = cardPreview(node)
  const maxLeft = Math.max(8, window.innerWidth - WIDTH - 8)
  const left = Math.min(Math.max(8, anchor.left), maxLeft)
  // تحت الرابط، وفوقه إن لم يكن تحته متسع
  const below = anchor.bottom + GAP + 140 < window.innerHeight
  const style = below ? { top: anchor.bottom + GAP, left, width: WIDTH } : { bottom: window.innerHeight - anchor.top + GAP, left, width: WIDTH }
  const status = preview.status === 'done' ? t('Done') : preview.status === 'doing' ? t('In progress') : null

  return createPortal(
    <div id={id} role="tooltip" style={style} className="pointer-events-none fixed z-50 space-y-1.5 rounded-xl border border-line bg-raised p-3 text-sm shadow-pop">
      <p dir="auto" className="line-clamp-2 font-medium">{preview.title}</p>
      {preview.snippet !== '' && (
        <p dir="auto" className="line-clamp-4 text-muted">
          {preview.snippet}
        </p>
      )}
      {(preview.tags.length > 0 || status !== null || preview.due !== null) && (
        <p dir="auto" className="flex flex-wrap gap-x-2 text-xs text-muted">
          {status !== null && <span>{status}</span>}
          {preview.due !== null && <span>{formatDate(preview.due, todayKey())}</span>}
          {preview.tags.map((tag) => (
            <span key={tag}>#{tag}</span>
          ))}
        </p>
      )}
    </div>,
    document.body,
  )
}
