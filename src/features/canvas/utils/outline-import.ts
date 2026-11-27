import type { XYPosition } from '@xyflow/react'
import type { CanvasEdge } from '../types/edges'
import type { CanvasNode, StickyColorId } from '../types/nodes'
import { layoutTree } from './arrange'
import { withStatus } from './card-flags'
import { CONTENT_MAX_LENGTH } from './constants'
import { createEdge } from './edge-utils'
import { createStickyNote } from './node-factory'

/**
 * لصق قائمة مُزاحة (Markdown) كشجرة بطاقات موصولة. صارمٌ عمداً حتى لا يخطف لصقاً عادياً:
 * يلزم تسلسل هرمي فعلي، وأن تكون أغلب الأسطر بنوداً أو عناوين (فلا يُحوَّل كود مُزاح إلى بطاقات)،
 * وما عدا ذلك يبقى للمسار القديم (بطاقة لكل فقرة).
 */
export const MAX_OUTLINE_CARDS = 60
const MAX_DEPTH = 6
const MIN_ITEMS = 3
const MIN_MARKED_RATIO = 0.6
const MAX_OUTLINE_CHARS = 20_000

const HEADING = /^ {0,3}(#{1,6})\s+(.+?)\s*#*\s*$/
const LIST_ITEM = /^(\s*)(?:[-*+•]|\d{1,3}[.)])\s+(.*)$/
const TASK = /^\[([ xX])\]\s+(.*)$/

export interface OutlineItem {
  text: string
  depth: number
  done: boolean
}

export interface ParsedOutline {
  items: OutlineItem[]
  /** بنود لم تُنشأ لتجاوز الحد */
  skipped: number
}

export function parseOutline(raw: string): ParsedOutline | null {
  const lines = raw
    .slice(0, MAX_OUTLINE_CHARS)
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, '    ')
    .split('\n')
    .filter((line) => line.trim() !== '')
  if (lines.length < MIN_ITEMS) return null

  const items: OutlineItem[] = []
  const indents: number[] = []
  let headingDepth = -1
  let marked = 0

  const push = (text: string, wanted: number) => {
    const clean = text.trim()
    if (clean === '') return
    const task = TASK.exec(clean)
    // لا نقفز مستويين: بند أعمق من أبيه بأكثر من واحد يصير ابناً مباشراً له
    const depth = Math.min(wanted, MAX_DEPTH - 1, (items[items.length - 1]?.depth ?? -1) + 1)
    items.push({ text: (task ? task[2] ?? '' : clean).slice(0, CONTENT_MAX_LENGTH), depth, done: task?.[1]?.toLowerCase() === 'x' })
  }

  for (const line of lines) {
    const heading = HEADING.exec(line)
    if (heading) {
      marked += 1
      headingDepth = (heading[1] as string).length - 1
      indents.length = 0
      push(heading[2] as string, headingDepth)
      continue
    }
    const item = LIST_ITEM.exec(line)
    if (item) {
      marked += 1
      const indent = (item[1] as string).length
      while (indents.length > 0 && indent < (indents[indents.length - 1] as number)) indents.pop()
      if (indents.length === 0 || indent > (indents[indents.length - 1] as number)) indents.push(indent)
      push(item[2] as string, headingDepth + 1 + (indents.length - 1))
      continue
    }
    // سطر بلا علامة: تكملة لبند التفّ نصه على سطرين
    const last = items[items.length - 1]
    if (last) last.text = `${last.text} ${line.trim()}`.slice(0, CONTENT_MAX_LENGTH)
  }

  const hasHierarchy = items.some((item) => item.depth >= 1)
  if (items.length < MIN_ITEMS || !hasHierarchy || marked / lines.length < MIN_MARKED_RATIO) return null
  return { items: items.slice(0, MAX_OUTLINE_CARDS), skipped: Math.max(0, items.length - MAX_OUTLINE_CARDS) }
}

/** لون لكل مستوى: الجذر يتميّز، وتتدرّج الأعماق، فيُقرأ الهيكل من اللون قبل الوصلات. */
const DEPTH_COLORS: readonly StickyColorId[] = ['purple', 'blue', 'green', 'yellow', 'pink', 'orange']

export interface OutlinePlan {
  nodes: CanvasNode[]
  edges: CanvasEdge[]
  skipped: number
}

/** يحوّل النص إلى بطاقات ووصلات مرتّبة شجرةً حول نقطة اللصق؛ null إن لم يكن النص قائمة هرمية. دالة نقية. */
export function planOutlinePaste(text: string, center: XYPosition, now: number): OutlinePlan | null {
  const parsed = parseOutline(text)
  if (!parsed) return null

  const edges: CanvasEdge[] = []
  const lastAtDepth: CanvasNode[] = []
  const created = parsed.items.map((item) => {
    const base = createStickyNote(center, now, DEPTH_COLORS[item.depth % DEPTH_COLORS.length])
    const card = withStatus({ ...base, data: { ...base.data, content: item.text } }, item.done ? 'done' : 'none', now)
    const parent = lastAtDepth[item.depth - 1]
    if (parent) edges.push(createEdge(parent.id, card.id, 'right', 'left'))
    lastAtDepth[item.depth] = card
    lastAtDepth.length = item.depth + 1
    return card
  })

  const placements = new Map(layoutTree(created, created, edges).map((placement) => [placement.id, placement.position]))
  const placed = created.map((card) => ({ ...card, position: placements.get(card.id) ?? card.position }))

  // نُمركز الشجرة كلها على نقطة اللصق (الترتيب يثبّت الزاوية العليا اليسرى فقط)
  const left = Math.min(...placed.map((card) => card.position.x))
  const top = Math.min(...placed.map((card) => card.position.y))
  const right = Math.max(...placed.map((card) => card.position.x + (card.width ?? 0)))
  const bottom = Math.max(...placed.map((card) => card.position.y + (card.height ?? 0)))
  const dx = Math.round(center.x - (left + right) / 2)
  const dy = Math.round(center.y - (top + bottom) / 2)
  return {
    nodes: placed.map((card) => ({ ...card, position: { x: card.position.x + dx, y: card.position.y + dy } })),
    edges,
    skipped: parsed.skipped,
  }
}
