import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { getAbsolutePosition } from './group-utils'
import { isDone } from './progress'

/**
 * الاعتماديات: وصلة بعلاقة 'blocks' من A إلى B تعني أن B لا تبدأ قبل إنجاز A.
 * كل الحساب مشتق من اللوحة الحالية (لا حالة مخزَّنة). الدورات (A تحجب B وB تحجب A) لا تُسقط الحساب ولا تعلّقه:
 * نكشفها ونتجاهل وصلاتها في المسار الحرج.
 */
export function isBlocksEdge(edge: CanvasEdge): boolean {
  return edge.data?.relation === 'blocks'
}

interface Graph {
  cards: Map<string, CanvasNode>
  /** من يحجب هذه البطاقة */
  blockers: Map<string, string[]>
  /** ما تحجبه هذه البطاقة */
  blocked: Map<string, string[]>
}

function buildGraph(nodes: readonly CanvasNode[], edges: readonly CanvasEdge[]): Graph | null {
  if (!edges.some(isBlocksEdge)) return null
  const cards = new Map(nodes.filter((node) => node.type !== 'group').map((node) => [node.id, node]))
  const blockers = new Map<string, string[]>()
  const blocked = new Map<string, string[]>()
  for (const edge of edges) {
    if (!isBlocksEdge(edge) || edge.source === edge.target || !cards.has(edge.source) || !cards.has(edge.target)) continue
    blockers.set(edge.target, [...(blockers.get(edge.target) ?? []), edge.source])
    blocked.set(edge.source, [...(blocked.get(edge.source) ?? []), edge.target])
  }
  return { cards, blockers, blocked }
}

const EMPTY: ReadonlySet<string> = new Set()

let lastBlocked: { nodes: readonly CanvasNode[]; edges: readonly CanvasEdge[]; result: ReadonlySet<string> } | null = null

/**
 * البطاقات المحجوبة: غير منجزة، ولها حاجب واحد على الأقل غير منجز. تُخزَّن آخر نتيجة بهوية المصفوفتين
 * فتستدعيها كل بطاقة على اللوحة في الإطار نفسه دون إعادة الحساب.
 */
export function blockedIds(nodes: readonly CanvasNode[], edges: readonly CanvasEdge[]): ReadonlySet<string> {
  if (lastBlocked && lastBlocked.nodes === nodes && lastBlocked.edges === edges) return lastBlocked.result
  const graph = buildGraph(nodes, edges)
  let result: ReadonlySet<string> = EMPTY
  if (graph) {
    const set = new Set<string>()
    for (const [id, card] of graph.cards) {
      if (isDone(card)) continue
      if ((graph.blockers.get(id) ?? []).some((blocker) => !isDone(graph.cards.get(blocker) as CanvasNode))) set.add(id)
    }
    result = set
  }
  lastBlocked = { nodes, edges, result }
  return result
}

export interface CriticalPath {
  nodeIds: string[]
  edgeIds: string[]
}

export const NO_CRITICAL_PATH: CriticalPath = { nodeIds: [], edgeIds: [] }

/**
 * المسار الحرج: أطول سلسلة من البطاقات غير المنجزة يحجب كل منها التالي. بلا تقديرات مدة، الطول هو عدد البطاقات
 * المتبقية، وهو أصدق ما نعرفه. تعادل الأطوال يُحسم بترتيب القراءة ثم المعرّف فتبقى النتيجة ثابتة. فارغ إن لم تتجاوز
 * أطول سلسلة بطاقة واحدة.
 */
export function criticalPath(nodes: readonly CanvasNode[], edges: readonly CanvasEdge[]): CriticalPath {
  const graph = buildGraph(nodes, edges)
  if (!graph) return NO_CRITICAL_PATH
  const open = new Set([...graph.cards.keys()].filter((id) => !isDone(graph.cards.get(id) as CanvasNode)))
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const reading = (a: string, b: string): number => {
    const pa = getAbsolutePosition(byId.get(a) as CanvasNode, byId)
    const pb = getAbsolutePosition(byId.get(b) as CanvasNode, byId)
    return pa.y - pb.y || pa.x - pb.x || a.localeCompare(b)
  }
  const next = (id: string): string[] => (graph.blocked.get(id) ?? []).filter((target) => open.has(target)).sort(reading)

  // أطول سلسلة تبدأ من كل بطاقة، مع الحرص على ألا ندور في حلقة (مجموعة الزيارة الجارية)
  const memo = new Map<string, string[]>()
  const visiting = new Set<string>()
  const longestFrom = (id: string): string[] => {
    const known = memo.get(id)
    if (known) return known
    visiting.add(id)
    let best: string[] = []
    for (const target of next(id)) {
      if (visiting.has(target)) continue
      const candidate = longestFrom(target)
      if (candidate.length > best.length) best = candidate
    }
    visiting.delete(id)
    const chain = [id, ...best]
    memo.set(id, chain)
    return chain
  }

  let best: string[] = []
  for (const id of [...open].sort(reading)) {
    // نبدأ ممن لا حاجب مفتوحاً له؛ ما عداه سيُغطّى من سلسلة سابقة
    if ((graph.blockers.get(id) ?? []).some((blocker) => open.has(blocker))) continue
    const chain = longestFrom(id)
    if (chain.length > best.length) best = chain
  }
  if (best.length < 2) return NO_CRITICAL_PATH

  const links = new Set(best.slice(1).map((id, index) => `${best[index] as string}>${id}`))
  const edgeIds = edges.filter((edge) => isBlocksEdge(edge) && links.has(`${edge.source}>${edge.target}`)).map((edge) => edge.id)
  return { nodeIds: best, edgeIds }
}

/** هل في الاعتماديات حلقة؟ (للتنبيه في النظرة العامة؛ الحلقة لا تكسر شيئاً لكنها تعني أن لا شيء يمكن أن يبدأ). */
export function hasDependencyLoop(nodes: readonly CanvasNode[], edges: readonly CanvasEdge[]): boolean {
  const graph = buildGraph(nodes, edges)
  if (!graph) return false
  const state = new Map<string, 1 | 2>()
  const visit = (id: string): boolean => {
    state.set(id, 1)
    for (const target of graph.blocked.get(id) ?? []) {
      const seen = state.get(target)
      if (seen === 1 || (seen === undefined && visit(target))) return true
    }
    state.set(id, 2)
    return false
  }
  for (const id of graph.cards.keys()) if (state.get(id) === undefined && visit(id)) return true
  return false
}

let lastPath: { nodes: readonly CanvasNode[]; edges: readonly CanvasEdge[]; result: CriticalPathSets } | null = null

export interface CriticalPathSets {
  nodes: ReadonlySet<string>
  edges: ReadonlySet<string>
}

/** المسار الحرج كمجموعتين للبحث السريع (للرسم). يُحسب مرة لكل مصفوفتين، فلا تعيده كل بطاقة ووصلة على حدة. */
export function criticalPathSets(nodes: readonly CanvasNode[], edges: readonly CanvasEdge[]): CriticalPathSets {
  if (lastPath && lastPath.nodes === nodes && lastPath.edges === edges) return lastPath.result
  const path = criticalPath(nodes, edges)
  const result = { nodes: new Set(path.nodeIds), edges: new Set(path.edgeIds) }
  lastPath = { nodes, edges, result }
  return result
}
