import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Maximize, Minus, Plus } from 'lucide-react'
import { IconButton } from '@/components/ui/Button'
import { cn } from '@/lib/cn'
import { t, tn } from '@/i18n'
import { forceLayout } from '../utils/force-layout'
import { workspaceFill } from '../utils/graph-color'
import type { CardGraph, GraphCard } from '../utils/card-graph'

const W = 900
const H = 560
const MIN_ZOOM = 0.5
const MAX_ZOOM = 6
/** تحت هذا التكبير لا تُكتب إلا عناوين البطاقات الأكثر ارتباطاً، كي لا يمتلئ الرسم بنص متراكب */
const LABEL_ZOOM = 1.6
const HUB_DEGREE = 3
/** خريطة بهذا الحجم أو أصغر تُكتب كل عناوينها؛ الأكبر تكتفي بالمحاور حتى يقترب المستخدم */
const LABEL_ALL_MAX = 24
const LABEL_MAX = 22

interface View {
  x: number
  y: number
  k: number
}
const FIT: View = { x: 0, y: 0, k: 1 }

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const short = (text: string) => (text.length > LABEL_MAX ? `${text.slice(0, LABEL_MAX - 1)}…` : text)

interface Props {
  graph: CardGraph
  workspaceNames: ReadonlyMap<string, string>
  workspaceOrder: readonly string[]
  onOpen: (card: GraphCard) => void
}

/**
 * رسم خريطة البطاقات (SVG): سحب لتحريك العرض، عجلة أو أزرار للتكبير، وكل بطاقة رابط قابل للتركيز بلوحة المفاتيح.
 * التمرير فوق بطاقة أو تركيزها يُبرز جيرانها ويُخفّت الباقي. الوصلة الحقيقية خط متصل، ورابط [[…]] خط منقّط، فالفرق ليس باللون.
 * اللمس: السحب يحرّك العرض والأزرار تكبّر (لا قرص بإصبعين)؛ القائمة النصية تحته بديل كامل لمن لا يستطيع استخدام الرسم.
 */
export function CardGraphView({ graph, workspaceNames, workspaceOrder, onOpen }: Props) {
  const svgRef = useRef<SVGSVGElement>(null)
  const drag = useRef<{ pointer: number; x: number; y: number; origin: View } | null>(null)
  const [view, setView] = useState<View>(FIT)
  const [active, setActive] = useState<string | null>(null)

  const positions = useMemo(() => forceLayout(graph.cards.map((card) => card.key), graph.links, { width: W, height: H }), [graph])
  const colorIndex = useMemo(() => new Map(workspaceOrder.map((id, i) => [id, i] as const)), [workspaceOrder])
  const neighbors = useMemo(() => {
    const map = new Map<string, Set<string>>()
    for (const link of graph.links) {
      if (!map.has(link.from)) map.set(link.from, new Set())
      if (!map.has(link.to)) map.set(link.to, new Set())
      map.get(link.from)?.add(link.to)
      map.get(link.to)?.add(link.from)
    }
    return map
  }, [graph])
  const labelAll = graph.cards.length <= LABEL_ALL_MAX
  const lit = active === null ? null : new Set([active, ...(neighbors.get(active) ?? [])])

  // setView بالصيغة الدالّية: لا تعتمد الدالة على حالة العرض، فتبقى هويتها ثابتة ويسجَّل مستمع العجلة مرة واحدة
  const zoomAt = useCallback((factor: number, cx = W / 2, cy = H / 2) => {
    setView((current) => {
      const k = clamp(current.k * factor, MIN_ZOOM, MAX_ZOOM)
      const wx = (cx - current.x) / current.k
      const wy = (cy - current.y) / current.k
      return { k, x: cx - wx * k, y: cy - wy * k }
    })
  }, [])

  // العجلة تحتاج مستمعاً غير سلبي كي نمنع تمرير الصفحة أثناء التكبير (React يسجّل wheel سلبياً)
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const rect = svg.getBoundingClientRect()
      zoomAt(event.deltaY < 0 ? 1.15 : 1 / 1.15, ((event.clientX - rect.left) / rect.width) * W, ((event.clientY - rect.top) / rect.height) * H)
    }
    svg.addEventListener('wheel', onWheel, { passive: false })
    return () => svg.removeEventListener('wheel', onWheel)
  }, [zoomAt])

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return
    drag.current = { pointer: event.pointerId, x: event.clientX, y: event.clientY, origin: view }
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const d = drag.current
    if (!d || d.pointer !== event.pointerId) return
    const rect = event.currentTarget.getBoundingClientRect()
    setView({ ...d.origin, x: d.origin.x + ((event.clientX - d.x) / rect.width) * W, y: d.origin.y + ((event.clientY - d.y) / rect.height) * H })
  }
  const endDrag = (event: PointerEvent<SVGSVGElement>) => {
    if (drag.current?.pointer === event.pointerId) drag.current = null
  }

  const onNodeKey = (event: KeyboardEvent, card: GraphCard) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onOpen(card)
    }
  }

  return (
    <div className="space-y-2">
      <div className="relative overflow-hidden rounded-2xl border border-line bg-bg">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          role="group"
          aria-label={t('Map of your cards and the links between them')}
          className="mx-auto block h-auto max-h-[48dvh] w-full cursor-grab touch-none select-none active:cursor-grabbing"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
            {graph.links.map((link) => {
              const a = positions.get(link.from)
              const b = positions.get(link.to)
              if (!a || !b) return null
              const on = active !== null && (link.from === active || link.to === active)
              return (
                <line
                  key={`${link.from}|${link.to}`}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  vectorEffect="non-scaling-stroke"
                  strokeWidth={on ? 2.5 : 1.25}
                  strokeDasharray={link.kind === 'link' ? '2 5' : undefined}
                  strokeLinecap="round"
                  className={cn('transition-opacity', on ? 'stroke-accent' : 'stroke-muted', lit !== null && !on && 'opacity-15')}
                />
              )
            })}
            {graph.cards.map((card) => {
              const at = positions.get(card.key)
              if (!at) return null
              const dim = lit !== null && !lit.has(card.key)
              const showLabel = (lit !== null ? lit.has(card.key) : labelAll || card.degree >= HUB_DEGREE) || view.k >= LABEL_ZOOM
              const workspace = workspaceNames.get(card.workspaceId) ?? ''
              const radius = 5 + Math.min(card.degree, 12) * 1.1
              return (
                <g
                  key={card.key}
                  role="link"
                  tabIndex={0}
                  aria-label={t('{label}, in {workspace}', { label: card.label, workspace })}
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={() => onOpen(card)}
                  onKeyDown={(event) => onNodeKey(event, card)}
                  onMouseEnter={() => setActive(card.key)}
                  onMouseLeave={() => setActive(null)}
                  onFocus={() => setActive(card.key)}
                  onBlur={() => setActive(null)}
                  className={cn('cursor-pointer outline-none transition-opacity [&:focus-visible>circle]:stroke-accent [&:focus-visible>circle]:stroke-[3px]', dim && 'opacity-20')}
                >
                  <title>{`${card.label} · ${workspace}`}</title>
                  <circle cx={at.x} cy={at.y} r={radius} strokeWidth={2} vectorEffect="non-scaling-stroke" className="stroke-bg" style={{ fill: workspaceFill(colorIndex.get(card.workspaceId) ?? 0) }} />
                  {showLabel && (
                    <text x={at.x} y={at.y + radius + 12 / view.k} textAnchor="middle" fontSize={11 / view.k} className="pointer-events-none fill-ink" style={{ unicodeBidi: 'plaintext' }}>
                      {short(card.label)}
                    </text>
                  )}
                </g>
              )
            })}
          </g>
        </svg>
        <div role="toolbar" aria-label={t('Zoom and view')} className="absolute end-2 top-2 flex items-center gap-0.5 rounded-xl border border-line bg-surface/90 p-0.5 backdrop-blur-md">
          <IconButton label={t('Zoom in')} onClick={() => zoomAt(1.3)} className="size-8">
            <Plus className="size-4" aria-hidden="true" />
          </IconButton>
          <IconButton label={t('Zoom out')} onClick={() => zoomAt(1 / 1.3)} className="size-8">
            <Minus className="size-4" aria-hidden="true" />
          </IconButton>
          <IconButton label={t('Fit all content')} onClick={() => setView(FIT)} className="size-8">
            <Maximize className="size-4" aria-hidden="true" />
          </IconButton>
        </div>
      </div>
      <p className="text-xs text-muted">
        {t('Drag to move, scroll to zoom. Solid line: connection. Dotted line: [[link]].')}
        {graph.omitted > 0 && ` ${tn(graph.omitted, '1 card with few links is not shown.', '{count} cards with few links are not shown.')}`}
      </p>
    </div>
  )
}
