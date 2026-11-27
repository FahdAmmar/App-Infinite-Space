import type { CanvasEdge } from '../types/edges'
import type { CanvasNode, GroupContainer } from '../types/nodes'
import { NODE_SIZES } from './constants'

/**
 * طيّ المجموعات — القواعد كلها هنا كي تُختبر بمعزل عن الواجهة:
 *
 * 1. المجموعة المطوية تحتفظ بأعضائها (parentId كما هو) لكنها تُرسم شريط عنوان وحده، وأعضاؤها ووصلاتهم تُخفى عند العرض فقط
 *    (علم hidden يُشتق وقت الرسم ولا يُخزَّن). فلا تضيع بطاقة ولا وصلة بالطيّ، والفتح يعيد كل شيء كما كان.
 * 2. ارتفاع العقدة المخزَّن يصير ارتفاع الشريط، وارتفاعها القديم في data.expandedHeight. هكذا تصدق الخريطة المصغّرة
 *    وملاءمة العرض وحدود التحديد دون استثناءات، ويُعاد الارتفاع الأصلي عند الفتح.
 * 3. المطوية لا تلتقط بطاقات جديدة ولا تُطلق أعضاءها (انظر group-utils): الأعضاء المخفيون خارج الشريط هندسياً،
 *    ولو أُعيد تقييم عضويتهم لخرجوا منها بالخطأ.
 * 4. الإخراج (صورة، صفحة، شرائح، معاينة) يرى المجموعات مفتوحة (withGroupsExpanded): الطيّ تنظيم للشاشة لا للمحتوى.
 */

/** ارتفاع الشريط المطوي: ارتفاع الترويسة (h-10 = 40px) وهامش الحد */
export const COLLAPSED_GROUP_HEIGHT = 44

export function isCollapsedGroup(node: CanvasNode): node is GroupContainer {
  return node.type === 'group' && node.data.collapsed === true
}

export function collapsedGroupIds(nodes: readonly CanvasNode[]): Set<string> {
  const ids = new Set<string>()
  for (const node of nodes) if (isCollapsedGroup(node)) ids.add(node.id)
  return ids
}

/** هل العقدة عضو في مجموعة مطوية (فهي مخفية)؟ */
export function isHiddenMember(node: CanvasNode, collapsed: ReadonlySet<string>): boolean {
  return node.parentId !== undefined && collapsed.has(node.parentId)
}

/** عدد أعضاء كل مجموعة (للمطوية: يُعرض على الشريط كي لا يُنسى ما بداخلها) */
export function memberCounts(nodes: readonly CanvasNode[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const node of nodes) if (node.parentId !== undefined) counts.set(node.parentId, (counts.get(node.parentId) ?? 0) + 1)
  return counts
}

function currentHeight(group: GroupContainer): number {
  return group.height ?? group.measured?.height ?? NODE_SIZES.group.height
}

function collapseOne(group: GroupContainer, now: number): GroupContainer {
  if (group.data.collapsed === true) return group
  return { ...group, height: COLLAPSED_GROUP_HEIGHT, data: { ...group.data, collapsed: true, expandedHeight: currentHeight(group), updatedAt: now } }
}

function expandOne(group: GroupContainer, now: number): GroupContainer {
  if (group.data.collapsed !== true) return group
  const { collapsed, expandedHeight, ...rest } = group.data
  void collapsed // نحذف الحقلين صراحةً: القيمة الافتراضية لا تُخزَّن (انظر types/nodes.ts)
  return { ...group, height: expandedHeight ?? NODE_SIZES.group.height, data: { ...rest, updatedAt: now } }
}

/** يطوي أو يفتح المجموعات المذكورة. يعيد المصفوفة نفسها إن لم يتغير شيء (فلا خطوة تراجع فارغة). */
export function setGroupsCollapsed(nodes: CanvasNode[], ids: ReadonlySet<string>, collapsed: boolean, now: number = Date.now()): CanvasNode[] {
  let changed = false
  const next = nodes.map((node) => {
    if (node.type !== 'group' || !ids.has(node.id)) return node
    const updated = collapsed ? collapseOne(node, now) : expandOne(node, now)
    if (updated !== node) changed = true
    return updated
  })
  return changed ? next : nodes
}

export function setAllGroupsCollapsed(nodes: CanvasNode[], collapsed: boolean, now: number = Date.now()): CanvasNode[] {
  return setGroupsCollapsed(nodes, new Set(nodes.filter((node) => node.type === 'group').map((node) => node.id)), collapsed, now)
}

/** يفتح المجموعة المطوية التي تضم هذه العقدة (للقفز إليها). revealed=false إن لم تكن مخفية أصلاً. */
export function revealNode(nodes: CanvasNode[], nodeId: string, now: number = Date.now()): { nodes: CanvasNode[]; revealed: boolean } {
  const node = nodes.find((candidate) => candidate.id === nodeId)
  if (node?.parentId === undefined) return { nodes, revealed: false }
  const next = setGroupsCollapsed(nodes, new Set([node.parentId]), false, now)
  return { nodes: next, revealed: next !== nodes }
}

/**
 * نسخة «مفتوحة» من اللوحة للإخراج والمعاينة: الارتفاع الأصلي يُستعاد وعلم الطيّ يزول. لا تُحفظ ولا تدخل المخزن.
 * تعيد المصفوفة نفسها إن لم توجد مجموعة مطوية (الحالة الغالبة: بلا كلفة).
 */
export function withGroupsExpanded<T extends CanvasNode>(nodes: readonly T[]): readonly T[] {
  if (!nodes.some(isCollapsedGroup)) return nodes
  return nodes.map((node) => (isCollapsedGroup(node) ? (expandOne(node, node.data.updatedAt) as unknown as T) : node))
}

/** نسخة العرض لـ React Flow: أعضاء المجموعات المطوية hidden. المصفوفة نفسها إن لم توجد مطوية. */
export function hideCollapsedMembers(nodes: CanvasNode[]): CanvasNode[] {
  const collapsed = collapsedGroupIds(nodes)
  if (collapsed.size === 0) return nodes
  return nodes.map((node) => (isHiddenMember(node, collapsed) && node.hidden !== true ? { ...node, hidden: true } : node))
}

/** وصلة أحد طرفيها مخفي تُخفى معه (React Flow لا يضمن ذلك بقياسات قديمة). المصفوفة نفسها إن لم يُخفَ شيء. */
export function hideEdgesOfHidden(edges: CanvasEdge[], nodes: readonly CanvasNode[]): CanvasEdge[] {
  const collapsed = collapsedGroupIds(nodes)
  if (collapsed.size === 0) return edges
  const hidden = new Set<string>()
  for (const node of nodes) if (isHiddenMember(node, collapsed)) hidden.add(node.id)
  if (hidden.size === 0) return edges
  return edges.map((edge) => ((hidden.has(edge.source) || hidden.has(edge.target)) && edge.hidden !== true ? { ...edge, hidden: true } : edge))
}
