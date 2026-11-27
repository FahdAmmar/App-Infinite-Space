import { useMemo, useState } from 'react'
import { t, tn } from '@/i18n'
import { buildCardGraph, type GraphCard } from '../utils/card-graph'
import { workspaceFill } from '../utils/graph-color'
import type { MapWorkspace } from '../utils/idea-map'
import { CardGraphView } from './CardGraphView'

const TOP_CARDS = 8

/**
 * تبويب «البطاقات» في خريطة الأفكار: الرسم، مفتاح ألوان المساحات، وقائمة الأكثر ارتباطاً.
 * القائمة ليست زينة: هي البديل النصي الكامل لقارئات الشاشة ولمن لا يستطيع التعامل مع الرسم.
 */
export function CardGraphPanel({ workspaces, onOpenCard }: { workspaces: readonly MapWorkspace[]; onOpenCard: (card: GraphCard) => void }) {
  const [includeUnlinked, setIncludeUnlinked] = useState(false)
  const graph = useMemo(() => buildCardGraph(workspaces, { includeUnlinked }), [workspaces, includeUnlinked])
  const names = useMemo(() => new Map(workspaces.map((workspace) => [workspace.id, workspace.name])), [workspaces])
  const order = useMemo(() => workspaces.map((workspace) => workspace.id), [workspaces])
  // مفتاح الألوان: المساحات التي لها بطاقات في الرسم فقط، بألوانها الثابتة (ترتيبها في القائمة الكاملة لا يتغير بالتصفية)
  const legend = useMemo(() => {
    const counts = new Map<string, number>()
    for (const card of graph.cards) counts.set(card.workspaceId, (counts.get(card.workspaceId) ?? 0) + 1)
    return order.filter((id) => counts.has(id)).map((id) => ({ id, name: names.get(id) ?? '', count: counts.get(id) ?? 0, color: workspaceFill(order.indexOf(id)) }))
  }, [graph, order, names])
  const top = graph.cards.filter((card) => card.degree > 0).slice(0, TOP_CARDS)

  return (
    <div className="space-y-3">
      <label className="flex w-fit cursor-pointer items-center gap-2 text-sm">
        <input type="checkbox" checked={includeUnlinked} onChange={(event) => setIncludeUnlinked(event.target.checked)} className="size-4 accent-accent" />
        {t('Show cards without links')}
      </label>

      {graph.cards.length === 0 ? (
        <p role="status" dir="auto" className="rounded-xl border border-line bg-bg px-3 py-2 text-sm text-muted">
          {t('No links between cards yet. Write [[Card name]] inside a card, or connect two cards, and they appear here.')}
        </p>
      ) : (
        <>
          <CardGraphView graph={graph} workspaceNames={names} workspaceOrder={order} onOpen={onOpenCard} />
          <ul aria-label={t('Workspaces in this map')} className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {legend.map((entry) => (
              <li key={entry.id} className="flex items-center gap-1.5">
                <span aria-hidden="true" className="size-3 rounded-full" style={{ background: entry.color }} />
                <span dir="auto">{entry.name}</span>
                <span className="text-muted">{entry.count}</span>
              </li>
            ))}
          </ul>
          {top.length > 0 && (
            <section aria-labelledby="graph-top-heading" className="space-y-1">
              <h3 id="graph-top-heading" className="text-sm font-semibold">
                {t('Most connected cards')}
              </h3>
              <ul className="space-y-1">
                {top.map((card) => (
                  <li key={card.key}>
                    <button
                      type="button"
                      onClick={() => onOpenCard(card)}
                      className="flex w-full flex-wrap items-center gap-x-2 gap-y-0.5 rounded-xl border border-line px-3 py-2 text-start text-sm transition-colors hover:bg-raised focus-visible:outline-2 focus-visible:outline-accent"
                    >
                      <span dir="auto" className="font-medium">{card.label}</span>
                      <span dir="auto" className="text-muted">{names.get(card.workspaceId)}</span>
                      <span className="ms-auto text-muted">{tn(card.degree, '1 link', '{count} links')}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  )
}
