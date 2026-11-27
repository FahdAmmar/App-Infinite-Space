import { useEffect, useId, useRef, useState } from 'react'
import { useReactFlow, useNodeId } from '@xyflow/react'
import { Link2, Plus, Waypoints } from 'lucide-react'
import { useNavigate, useParams } from 'react-router'
import { t } from '@/i18n'
import { cn } from '@/lib/cn'
import { useCanvasStore, useCanvasStoreApi } from '@/stores/canvas-store-context'
import { useUiStore } from '@/stores/ui-store'
import { jumpToCard } from '../../utils/jump'
import { createCardForMissingLink, openWorkspaceLink } from '../../utils/open-linked-card'
import { parseWikiTarget, resolveLocalCard } from '../../utils/wiki-links'
import { WikiPreview } from './WikiPreview'

/** مهلة قصيرة قبل ظهور المعاينة: المرور العابر بالفأرة فوق رابط لا يجب أن يُظهر شيئاً */
const PREVIEW_DELAY_MS = 350

const BASE = 'nodrag nopan inline-flex max-w-full items-center gap-1 rounded-md px-1.5 py-px align-baseline text-[0.92em] leading-snug transition-colors'

/**
 * رابط فكرة داخل نص بطاقة: [[عنوان]] يقفز إلى البطاقة، و[[مساحة/عنوان]] يفتح بطاقة في مساحة أخرى،
 * والرابط غير المحلول (لا بطاقة بهذا الاسم) يُرسم متقطعاً وينشئ البطاقة عند النقر، كما في ويكي الأفكار.
 * الوجهة تُحسب من الأسماء الحالية في كل رسم، فلا ينكسر الرابط بصمت عند إعادة التسمية.
 */
export function WikiChip({ target }: { target: string }) {
  const api = useCanvasStoreApi()
  const flow = useReactFlow()
  const navigate = useNavigate()
  const { workspaceId } = useParams()
  const sourceId = useNodeId()
  // نص أولي (معرّف أو فارغ) لا كائن، كي لا يعيد زوستاند الرسم عند كل تحديث للمخزن
  const localId = useCanvasStore((state) => resolveLocalCard(state.nodes, target) ?? '')
  // البطاقة الهدف نفسها (مرجع ثابت ما لم تتغير) لا نسخة منها، كي لا يعيد زوستاند الرسم بلا داعٍ
  const targetNode = useCanvasStore((state) => (localId === '' ? undefined : state.nodes.find((node) => node.id === localId)))
  const parsed = parseWikiTarget(target)
  const previewId = useId()
  const buttonRef = useRef<HTMLButtonElement>(null)
  const timer = useRef<number | null>(null)
  const [anchor, setAnchor] = useState<DOMRect | null>(null)
  const cancelPreview = () => {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
    setAnchor(null)
  }
  const schedulePreview = () => {
    if (timer.current !== null || targetNode === undefined) return
    timer.current = window.setTimeout(() => {
      timer.current = null
      if (buttonRef.current) setAnchor(buttonRef.current.getBoundingClientRect())
    }, PREVIEW_DELAY_MS)
  }
  // المعاينة تُغلق إن اختفى الرابط أو تحرّكت اللوحة (الموضع المحسوب لم يعد صحيحاً)
  useEffect(() => () => { if (timer.current !== null) window.clearTimeout(timer.current) }, [])
  const kind = localId !== '' ? 'local' : parsed.workspace !== null ? 'workspace' : 'missing'

  const stop = (event: { stopPropagation: () => void }) => event.stopPropagation()

  const onClick = async (event: React.MouseEvent) => {
    event.stopPropagation()
    const state = api.getState()
    if (kind === 'local') {
      jumpToCard(flow, api, localId)
      return
    }
    if (kind === 'missing') {
      const source = sourceId === null ? null : flow.getInternalNode(sourceId)
      const origin = source?.internals.positionAbsolute ?? { x: 0, y: 0 }
      const card = createCardForMissingLink(parsed.card, origin, source?.measured.width ?? 240)
      state.addNode(card)
      jumpToCard(flow, api, card.id)
      useUiStore.getState().pushToast('success', t('Created the card "{name}".', { name: parsed.card }))
      return
    }
    await openWorkspaceLink(
      parsed,
      { workspaceId: workspaceId ?? '', nodes: state.nodes },
      {
        focusLocal: (cardId) => jumpToCard(flow, api, cardId),
        navigate,
      },
    )
  }

  const Icon = kind === 'local' ? Link2 : kind === 'workspace' ? Waypoints : Plus
  const label =
    kind === 'local'
      ? t('Go to the card "{name}"', { name: target })
      : kind === 'workspace'
        ? t('Open "{name}" in another workspace', { name: target })
        : t('Create the card "{name}"', { name: parsed.card })

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={(event) => {
        cancelPreview()
        void onClick(event)
      }}
      onPointerEnter={(event) => event.pointerType === 'mouse' && schedulePreview()}
      onPointerLeave={cancelPreview}
      onFocus={schedulePreview}
      onBlur={cancelPreview}
      onWheel={cancelPreview}
      aria-describedby={anchor !== null ? previewId : undefined}
      onDoubleClick={stop}
      onPointerDown={stop}
      title={label}
      aria-label={label}
      className={cn(
        BASE,
        kind === 'missing' ? 'border border-dashed border-line text-ink/60 hover:bg-raised hover:text-ink' : 'bg-accent/12 text-accent hover:bg-accent/20',
      )}
    >
      <Icon className="size-3 shrink-0" aria-hidden="true" />
      <span className="truncate">{target}</span>
      {anchor !== null && targetNode !== undefined && <WikiPreview id={previewId} anchor={anchor} node={targetNode} />}
    </button>
  )
}
