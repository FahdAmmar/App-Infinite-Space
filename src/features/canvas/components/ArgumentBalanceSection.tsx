import { useMemo } from 'react'
import { t } from '@/i18n'
import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { argumentBalance } from '../utils/argument-balance'
import { nodeLabel } from '../utils/outline'

/** «ميزان الحجج»: ما يؤيد كل فكرة وما يعارضها، والضغط على الصف ينقل إلى بطاقتها */
export function ArgumentBalanceSection({ nodes, edges, onPick }: { nodes: readonly CanvasNode[]; edges: readonly CanvasEdge[]; onPick: (id: string) => void }) {
  const rows = useMemo(() => argumentBalance(nodes, edges), [nodes, edges])
  const byId = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes])
  return (
    <section aria-label={t('Argument balance')} className="space-y-1.5">
      <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">{t('Argument balance')}</h3>
      {rows.length === 0 ? (
        <p role="status" className="px-1 text-sm text-muted">{t('Connect two cards and choose Supports or Contradicts to see the balance.')}</p>
      ) : (
        <ul className="space-y-1">
          {rows.map((row) => (
            <li key={row.id}>
              <button type="button" onClick={() => onPick(row.id)} className="w-full rounded-lg px-2 py-1.5 text-start hover:bg-raised focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none">
                <span dir="auto" className="block truncate text-sm">{nodeLabel(byId.get(row.id) as CanvasNode)}</span>
                <span className="block text-xs text-muted">
                  {t('{pro} for, {con} against', { pro: row.pro, con: row.con })}
                  {row.pro === 0 && <span className="text-accent"> · {t('No support yet')}</span>}
                  {row.unanswered > 0 && <span className="text-accent"> · {t('{count} unanswered', { count: row.unanswered })}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
