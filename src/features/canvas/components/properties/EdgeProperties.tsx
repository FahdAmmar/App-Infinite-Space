import { useId, useMemo } from 'react'
import { ArrowLeft, ArrowLeftRight, ArrowRight, CornerDownRight, Link2, Minus, Spline, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { useUiStore } from '@/stores/ui-store'
import { useCanvasStore, useCanvasStoreApi } from '@/stores/canvas-store-context'
import type { CanvasEdge } from '../../types/edges'
import { EDGE_COLOR_IDS, EDGE_RELATIONS, type EdgeRelation } from '../../types/edges'
import { EDGE_COLORS, EDGE_LABEL_MAX_LENGTH } from '../../utils/constants'
import { pickHandleSides } from '../../utils/edge-utils'
import { relationPatch } from '../../utils/edge-relations'
import { nodeLabel } from '../../utils/outline'
import { RELATION_META } from '../edges/relation-meta'
import { ColorSwatches, CommitField, PanelSection, Segmented } from './controls'
import { t } from '@/i18n'

/** شرح كل معنى؛ هنا لا في relation-meta كي لا تدخل حزمة المحرر الحرجة (الوصلة المرسومة تحتاج الأيقونة والاسم فقط) */
const RELATION_HINTS: Readonly<Record<EdgeRelation, () => string>> = {
  blocks: () => t('The card it starts from must be done before the card it points to can start. The second card shows “Blocked” until then.'),
  supports: () => t('The first card backs up the second: evidence, a reason, or an argument for it.'),
  contradicts: () => t('The first card conflicts with the second: an objection, a risk, or a competing idea.'),
  causes: () => t('The first card leads to the second: a cause and its effect, or a step and what follows.'),
  example: () => t('The first card is an example of the second.'),
}

const SWATCHES = EDGE_COLOR_IDS.map((id) => ({
  id,
  label: EDGE_COLORS[id].label,
  background: id === 'gradient' ? `linear-gradient(135deg, ${EDGE_COLORS[id].from}, ${EDGE_COLORS[id].to})` : EDGE_COLORS[id].from,
}))

/**
 * طرفا الوصلة بالاختيار من قائمة: البديل بلوحة المفاتيح وقارئ الشاشة لسحب الطرف بالمؤشر (قاعدة «لكل إيماءة مؤشر بديل»).
 * القائمة تتحكم فيها قيمة الوصلة الحالية، فإن رُفض النقل (وصلة مكررة أو بطاقة إلى نفسها) تعود القيمة وتظهر رسالة السبب.
 * المجموعات لا تظهر: إطارات لا تُوصل. المقابض تُختار تلقائياً بحسب موضع البطاقتين (pickHandleSides) كما في «Connect to…».
 */
function EdgeEnds({ edge }: { edge: CanvasEdge }) {
  const api = useCanvasStoreApi()
  const nodes = useCanvasStore((state) => state.nodes)
  const fromId = useId()
  const toId = useId()
  const options = useMemo(
    () =>
      nodes
        .filter((node) => node.type !== 'group')
        .map((node) => ({ id: node.id, label: nodeLabel(node) }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [nodes],
  )

  const move = (end: 'source' | 'target', id: string) => {
    const source = end === 'source' ? id : edge.source
    const target = end === 'target' ? id : edge.target
    const byId = new Map(nodes.map((node) => [node.id, node] as const))
    const from = byId.get(source)
    const to = byId.get(target)
    if (!from || !to) return
    const sides = pickHandleSides(from, to, byId)
    const result = api.getState().reconnectEdge(edge.id, { source, target, sourceHandle: sides.sourceHandle, targetHandle: sides.targetHandle })
    if (!result.ok) useUiStore.getState().pushToast('error', result.reason)
  }

  const field = 'h-9 w-full rounded-lg border border-line bg-bg px-2 text-sm text-ink focus-visible:outline-2 focus-visible:outline-accent'
  return (
    <PanelSection title={t('Ends')}>
      <div className="space-y-1">
        <label htmlFor={fromId} className="block text-xs text-muted">
          {t('From card')}
        </label>
        <select id={fromId} dir="auto" value={edge.source} onChange={(event) => move('source', event.target.value)} className={field}>
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1">
        <label htmlFor={toId} className="block text-xs text-muted">
          {t('To card')}
        </label>
        <select id={toId} dir="auto" value={edge.target} onChange={(event) => move('target', event.target.value)} className={field}>
          {options.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      <p className="text-xs leading-relaxed text-muted">{t('Pick another card to move either end of this connection without dragging.')}</p>
    </PanelSection>
  )
}

/** خصائص وصلة محددة (مواصفات 5): الشكل، نمط الخط، الاتجاه، اللون، التسمية. */
export function EdgeProperties({ edge, onDelete }: { edge: CanvasEdge; onDelete: () => void }) {
  const api = useCanvasStoreApi()
  const data = edge.data
  if (!data) return null
  const update = (patch: Partial<typeof data>) => api.getState().updateEdge(edge.id, patch)

  return (
    <>
      <PanelSection title={t('Label')}>
        <CommitField label={t('Connection label')} value={data.label} maxLength={EDGE_LABEL_MAX_LENGTH} placeholder={t('e.g. leads to, depends on')} onCommit={(label) => update({ label })} />
      </PanelSection>
      <EdgeEnds edge={edge} />
      <PanelSection title={t('Meaning')}>
        <Segmented<EdgeRelation | 'link'>
          label={t('Connection meaning')}
          value={data.relation ?? 'link'}
          onChange={(id) => update(relationPatch(id === 'link' ? undefined : id, data))}
          options={[
            { id: 'link', label: t('Connection'), icon: Link2 },
            ...EDGE_RELATIONS.map((id) => ({ id, label: RELATION_META[id].label(), icon: RELATION_META[id].icon })),
          ]}
        />
        <p className="text-xs leading-relaxed text-muted">
          {data.relation !== undefined
            ? RELATION_HINTS[data.relation]()
            : t('A plain connection only shows a relationship. Choose a meaning to say how the cards relate; Blocks makes it a dependency.')}
        </p>
      </PanelSection>
      <PanelSection title={t('Line')}>
        <p className="text-xs text-muted">{t('Shape')}</p>
        <Segmented
          label={t('Line shape')}
          value={data.curve}
          onChange={(curve) => update({ curve })}
          options={[
            { id: 'curved', label: t('Curved'), icon: Spline },
            { id: 'straight', label: t('Straight'), icon: Minus },
            { id: 'step', label: t('Stepped'), icon: CornerDownRight },
          ]}
        />
        <p className="pt-1 text-xs text-muted">{t('Style')}</p>
        <Segmented
          label={t('Line style')}
          value={data.lineStyle}
          onChange={(lineStyle) => update({ lineStyle })}
          options={[
            { id: 'solid', label: t('Solid') },
            { id: 'dashed', label: t('Dashed') },
            { id: 'dotted', label: t('Dotted') },
          ]}
        />
        <p className="pt-1 text-xs text-muted">{t('Arrows')}</p>
        <Segmented
          label={t('Arrow direction')}
          value={data.arrow}
          onChange={(arrow) => update({ arrow })}
          options={[
            { id: 'none', label: t('No arrows'), icon: Minus },
            { id: 'end', label: t('Arrow at the end'), icon: ArrowRight },
            { id: 'start', label: t('Arrow at the start'), icon: ArrowLeft },
            { id: 'both', label: t('Arrows at both ends'), icon: ArrowLeftRight },
          ]}
        />
      </PanelSection>
      <PanelSection title={t('Color')}>
        <ColorSwatches label={t('Line color')} options={SWATCHES} value={data.color} onChange={(color) => update({ color })} />
      </PanelSection>
      <PanelSection title={t('Actions')}>
        <Button variant="secondary" size="sm" onClick={onDelete} className="hover:text-danger">
          <Trash2 className="size-4" aria-hidden="true" />
          {t('Delete connection')}
        </Button>
      </PanelSection>
    </>
  )
}
