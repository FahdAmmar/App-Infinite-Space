import { useMemo } from 'react'
import { t, tn } from '@/i18n'
import type { CanvasNode } from '../types/nodes'
import { nodeLabel } from '../utils/outline'
import { daysSince } from '../utils/review'

export const LIST_LIMIT = 6

/** قائمة بطاقات قصيرة (بحد أقصى 6) للمراجعة: النقر يقفز إلى البطاقة، ويُعرض عمرها اختيارياً. */
export function ReviewCardList({ ids, nodes, now, showAge, onPick }: { ids: readonly string[]; nodes: readonly CanvasNode[]; now: number; showAge: boolean; onPick: (id: string) => void }) {
  const byId = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes])
  return (
    <ul className="space-y-0.5">
      {ids.slice(0, LIST_LIMIT).map((id) => {
        const node = byId.get(id)
        if (!node) return null
        const days = daysSince(node.data.updatedAt, now)
        return (
          <li key={id}>
            <button
              type="button"
              onClick={() => onPick(id)}
              className="flex w-full min-w-0 items-center gap-2 rounded-lg px-2 py-1.5 text-start text-sm transition-colors hover:bg-raised focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
            >
              <span dir="auto" className="min-w-0 flex-1 truncate">
                {nodeLabel(node)}
              </span>
              {showAge && <span className="shrink-0 text-xs text-muted">{days === 0 ? t('Today') : tn(days, '1 day ago', '{count} days ago')}</span>}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

