import type { CanvasNode } from '../types/nodes'
import { getStatus } from './card-flags'

/**
 * نسبة الإنجاز تُحسب من بيانات موجودة أصلاً (حالة البطاقة وبنود قائمة المهام) فلا تغيّر صيغة الحفظ.
 * «المُتابَع» هو ما له حالة (قيد العمل/تم) أو قائمة مهام بها بنود؛ الأوراق بلا حالة أفكار حرة لا تُحتسب،
 * وإلا ظلّت مجموعة ملاحظات عصف ذهني عالقة عند 0% للأبد.
 */
export interface Progress {
  /** عدد البطاقات المُتابَعة */
  tracked: number
  /** المنجزة كلياً (حالة تم، أو كل بنود قائمتها منجزة) */
  done: number
  /** الجارية (حالة قيد العمل، أو قائمة منجزة جزئياً) */
  doing: number
  /** 0 إلى 100؛ قائمة مهام منجزة نصفها تُسهم بنصف بطاقة */
  percent: number
}

export const EMPTY_PROGRESS: Progress = { tracked: 0, done: 0, doing: 0, percent: 0 }

/** منجزة كلياً: حالة «تم»، أو قائمة مهام بها بنود كلها منجزة. المجموعات ليست بطاقات فلا تُنجَز. */
export function isDone(node: CanvasNode): boolean {
  if (node.type === 'group') return false
  if (getStatus(node) === 'done') return true
  return node.type === 'checklist' && node.data.items.length > 0 && node.data.items.every((item) => item.done)
}

interface Unit {
  weight: number
  done: boolean
  doing: boolean
}

function unitOf(node: CanvasNode): Unit | null {
  if (node.type === 'group') return null
  const status = getStatus(node)
  if (node.type === 'checklist' && node.data.items.length > 0) {
    const finished = node.data.items.filter((item) => item.done).length
    if (status === 'done' || finished === node.data.items.length) return { weight: 1, done: true, doing: false }
    return { weight: finished / node.data.items.length, done: false, doing: status === 'doing' || finished > 0 }
  }
  if (status === 'done') return { weight: 1, done: true, doing: false }
  if (status === 'doing') return { weight: 0, done: false, doing: true }
  return null
}

/** يلخّص تقدّم مجموعة من البطاقات (المجموعات نفسها تُتجاهل). */
export function summarizeProgress(nodes: Iterable<CanvasNode>): Progress {
  let tracked = 0
  let done = 0
  let doing = 0
  let weight = 0
  for (const node of nodes) {
    const unit = unitOf(node)
    if (!unit) continue
    tracked += 1
    weight += unit.weight
    if (unit.done) done += 1
    else if (unit.doing) doing += 1
  }
  return tracked === 0 ? EMPTY_PROGRESS : { tracked, done, doing, percent: Math.round((100 * weight) / tracked) }
}

const cache = new WeakMap<readonly CanvasNode[], ReadonlyMap<string, Progress>>()

/**
 * تقدّم كل مجموعة، محسوب مرة واحدة لكل مصفوفة عقد (WeakMap). المجموعات تشترك في الحساب نفسه،
 * فلا يتكرر مسح اللوحة بعدد المجموعات في كل إطار سحب.
 */
export function groupProgressMap(nodes: readonly CanvasNode[]): ReadonlyMap<string, Progress> {
  const hit = cache.get(nodes)
  if (hit) return hit
  const members = new Map<string, CanvasNode[]>()
  for (const node of nodes) {
    if (node.parentId === undefined || node.type === 'group') continue
    const list = members.get(node.parentId)
    if (list) list.push(node)
    else members.set(node.parentId, [node])
  }
  const result = new Map<string, Progress>()
  for (const [groupId, list] of members) result.set(groupId, summarizeProgress(list))
  cache.set(nodes, result)
  return result
}
