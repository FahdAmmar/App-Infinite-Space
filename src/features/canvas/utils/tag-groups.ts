import type { StickyColorId } from '../types/nodes'
import type { CanvasNode, GroupContainer } from '../types/nodes'
import { isLocked } from './card-flags'
import { getAbsolutePosition, getNodeSize } from './group-utils'
import { createGroup } from './node-factory'

/**
 * «رتّب حسب الوسم»: مجموعة لكل وسم، تُوضع فيها بطاقاته في شبكة. دالة صافية تعيد خطة (مجموعات جديدة + مواضع مطلقة)،
 * والمخزن يطبّقها بخطوة تراجع واحدة. الانضمام الفعلي إلى المجموعة يتولاه المخزن بقاعدة العضوية بالمركز (reconcileMembership)،
 * فلا نكرر هنا منطق الأعضاء.
 * البطاقة ذات عدة وسوم تذهب إلى وسمها الأول؛ المقفلة وغير الموسومة والمجموعات تُترك.
 */
const PADDING = 24
/** ترويسة المجموعة (h-10 = 40px) وفراغ تحتها */
const HEADER = 56
const GAP = 20
const GROUP_GAP = 80
const ROW_WIDTH = 1800
const COLORS: readonly StickyColorId[] = ['blue', 'green', 'pink', 'purple', 'orange', 'yellow']

export interface TagGroupPlan {
  groups: GroupContainer[]
  /** مواضع مطلقة (لا نسبية لمجموعة) للبطاقات المنقولة */
  placements: { id: string; position: { x: number; y: number } }[]
  /** عدد البطاقات التي ستنتقل */
  moved: number
}

interface Bucket {
  label: string
  cards: CanvasNode[]
}

export function planTagGroups(all: readonly CanvasNode[], selectedIds: ReadonlySet<string> | null, now: number): TagGroupPlan | null {
  const buckets = new Map<string, Bucket>()
  for (const node of all) {
    if (node.type === 'group' || isLocked(node)) continue
    if (selectedIds !== null && !selectedIds.has(node.id)) continue
    const first = node.data.tags[0]
    if (first === undefined) continue
    const key = first.toLowerCase()
    const bucket = buckets.get(key) ?? { label: first, cards: [] }
    bucket.cards.push(node)
    buckets.set(key, bucket)
  }
  if (buckets.size === 0) return null

  const byId = new Map(all.map((node) => [node.id, node]))
  // الأكبر أولاً (الوسوم الرئيسية تظهر أولاً)، ثم أبجدياً ليكون الترتيب ثابتاً
  const ordered = [...buckets.values()].sort((a, b) => b.cards.length - a.cards.length || a.label.localeCompare(b.label))

  // بداية الشبكة: يمين كل المحتوى الحالي، كي لا تقع مجموعة جديدة فوق شيء
  let right = Number.NEGATIVE_INFINITY
  let top = Number.POSITIVE_INFINITY
  for (const node of all) {
    const position = getAbsolutePosition(node, byId)
    right = Math.max(right, position.x + getNodeSize(node).width)
    top = Math.min(top, position.y)
  }
  const originX = right + GROUP_GAP
  const originY = top

  const groups: GroupContainer[] = []
  const placements: TagGroupPlan['placements'] = []
  let cursorX = originX
  let cursorY = originY
  let rowHeight = 0
  ordered.forEach((bucket, index) => {
    const sizes = bucket.cards.map(getNodeSize)
    const cellWidth = Math.max(...sizes.map((size) => size.width))
    const cellHeight = Math.max(...sizes.map((size) => size.height))
    const columns = Math.ceil(Math.sqrt(bucket.cards.length))
    const rows = Math.ceil(bucket.cards.length / columns)
    const width = PADDING * 2 + columns * cellWidth + (columns - 1) * GAP
    const height = HEADER + PADDING + rows * cellHeight + (rows - 1) * GAP + PADDING
    if (cursorX > originX && cursorX - originX + width > ROW_WIDTH) {
      cursorX = originX
      cursorY += rowHeight + GROUP_GAP
      rowHeight = 0
    }
    const base = createGroup({ x: 0, y: 0 }, now)
    groups.push({
      ...base,
      position: { x: cursorX, y: cursorY },
      width,
      height,
      data: { ...base.data, label: bucket.label, color: COLORS[index % COLORS.length] ?? 'blue' },
    })
    bucket.cards.forEach((card, cardIndex) => {
      placements.push({
        id: card.id,
        position: { x: cursorX + PADDING + (cardIndex % columns) * (cellWidth + GAP), y: cursorY + HEADER + Math.floor(cardIndex / columns) * (cellHeight + GAP) },
      })
    })
    cursorX += width + GROUP_GAP
    rowHeight = Math.max(rowHeight, height)
  })
  return { groups, placements, moved: placements.length }
}
