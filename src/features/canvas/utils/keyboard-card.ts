import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { NODE_SIZES } from './constants'
import { createEdge, pickHandleSides } from './edge-utils'
import { getAbsolutePosition, getNodeSize } from './group-utils'
import { createStickyNote } from './node-factory'

/** فرعية: على يمين البطاقة ومتصلة بها. شقيقة: أسفل البطاقة، ومتصلة بالأب نفسه إن وُجد. */
export type KeyboardCardKind = 'child' | 'sibling'

const GAP_X = 80
const GAP_Y = 24
const MAX_ATTEMPTS = 24

interface Rect {
  x: number
  y: number
  width: number
  height: number
}

const overlaps = (a: Rect, b: Rect, margin: number): boolean =>
  a.x < b.x + b.width + margin && a.x + a.width + margin > b.x && a.y < b.y + b.height + margin && a.y + a.height + margin > b.y

/**
 * خطة بطاقة جديدة من لوحة المفاتيح (الخريطة الذهنية السريعة): تحدد موضعها بحيث لا تغطي بطاقة قائمة، وتصلها بالأصل.
 * دالة نقية: لا تلمس المخزن، فتُختبر مواضع التفادي والوصلات دون واجهة. تعيد null للمجموعات (لا توصل ولا تتفرع).
 */
export function planKeyboardCard(
  anchor: CanvasNode,
  nodes: readonly CanvasNode[],
  edges: readonly CanvasEdge[],
  kind: KeyboardCardKind,
  now: number,
): { nodes: CanvasNode[]; edges: CanvasEdge[] } | null {
  if (anchor.type === 'group') return null
  const byId = new Map(nodes.map((node) => [node.id, node] as const))
  const rectOf = (node: CanvasNode): Rect => ({ ...getAbsolutePosition(node, byId), ...getNodeSize(node) })
  const anchorRect = rectOf(anchor)
  const { width, height } = NODE_SIZES.sticky
  const occupied = nodes.filter((node) => node.type !== 'group').map(rectOf)

  const parentEdge = kind === 'sibling' ? edges.find((edge) => edge.target === anchor.id && byId.get(edge.source)?.type !== 'group') : undefined
  const parent = parentEdge ? byId.get(parentEdge.source) : undefined
  const from = kind === 'child' ? anchor : parent

  // مركز البطاقة المثالي ثم إزاحات رأسية متناوبة حتى نجد مكاناً خالياً
  const baseX = kind === 'child' ? anchorRect.x + anchorRect.width + GAP_X + width / 2 : anchorRect.x + anchorRect.width / 2
  const baseY = kind === 'child' ? anchorRect.y + anchorRect.height / 2 : anchorRect.y + anchorRect.height + GAP_Y + height / 2
  const step = height + GAP_Y
  const offsets = Array.from({ length: MAX_ATTEMPTS }, (_, index) => (kind === 'child' ? (index % 2 === 0 ? index / 2 : -(index + 1) / 2) : index))
  const offset = offsets.find((k) => {
    const candidate: Rect = { x: baseX - width / 2, y: baseY + k * step - height / 2, width, height }
    return !occupied.some((rect) => overlaps(candidate, rect, GAP_Y / 2))
  })
  const center = { x: baseX, y: baseY + (offset ?? 0) * step }

  const node = createStickyNote(center, now)
  if (anchor.type === 'sticky') node.data.color = anchor.data.color // الفرع يبقى بلون أصله
  if (!from) return { nodes: [node], edges: [] }
  const sides = pickHandleSides(from, node, new Map([...byId, [node.id, node]]))
  return { nodes: [node], edges: [createEdge(from.id, node.id, sides.sourceHandle, sides.targetHandle)] }
}
