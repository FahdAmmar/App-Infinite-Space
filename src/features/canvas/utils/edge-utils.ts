import type { Connection } from '@xyflow/react'
import { createId } from '@/lib/id'
import type { CanvasEdge, CanvasEdgeData, HandleSide } from '../types/edges'
import { HANDLE_SIDES } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { DEFAULT_EDGE_DATA } from './constants'
import { getAbsolutePosition, getNodeSize } from './group-utils'
import { t } from '@/i18n'

export type ConnectionCheck = { ok: true } | { ok: false; reason: string }

/**
 * قواعد الوصل المسموحة (مكان واحد تستعمله كل الطرق: السحب من المقابض، أداة الوصل، التحقق أثناء السحب):
 *  - العقدتان موجودتان، ومختلفتان (لا وصلة من عقدة إلى نفسها).
 *  - المجموعات حاويات للتنظيم لا عقد معرفة، فلا تُوصل.
 *  - لا وصلة مكررة بنفس الاتجاه (الاتجاه المعاكس مسموح: أ→ب و ب→أ علاقتان مختلفتان).
 */
export function checkConnection(
  nodes: readonly CanvasNode[],
  edges: readonly CanvasEdge[],
  source: string | null | undefined,
  target: string | null | undefined,
): ConnectionCheck {
  if (!source || !target) return { ok: false, reason: t('Pick two items to connect.') }
  if (source === target) return { ok: false, reason: t('An item cannot be connected to itself.') }
  const from = nodes.find((node) => node.id === source)
  const to = nodes.find((node) => node.id === target)
  if (!from || !to) return { ok: false, reason: t('One of the items no longer exists.') }
  if (from.type === 'group' || to.type === 'group') {
    return { ok: false, reason: t('Groups organize items and cannot be connected. Connect the items inside instead.') }
  }
  if (edges.some((edge) => edge.source === source && edge.target === target)) {
    return { ok: false, reason: t('These items are already connected in that direction.') }
  }
  return { ok: true }
}

/**
 * سبب رفض إفلات سحب وصل (جديد أو نقل طرف) على بطاقة، أو null إن كان مقبولاً.
 * React Flow يرفض الإفلات غير الصالح بصمت قبل أن يصلنا، فنعيد فحصه هنا بعد انتهاء السحب لنشرح السبب للمستخدم.
 * `draggedEnd` الطرف الذي يُسحب: 'source' يعني أن البطاقة المُفلَت عليها ستصبح المصدر.
 */
export function rejectedDropReason(
  nodes: readonly CanvasNode[],
  edges: readonly CanvasEdge[],
  fixedNodeId: string,
  droppedOnNodeId: string,
  draggedEnd: 'source' | 'target',
): string | null {
  const source = draggedEnd === 'source' ? droppedOnNodeId : fixedNodeId
  const target = draggedEnd === 'source' ? fixedNodeId : droppedOnNodeId
  const check = checkConnection(nodes, edges, source, target)
  return check.ok ? null : check.reason
}

/**
 * يختار جهتي المقابض المتقابلتين عند الوصل بدون سحب (أداة الوصل): الجهة الأقرب لاتجاه العقدة الأخرى،
 * فتخرج الوصلة من الجانب الذي تتجه إليه بدل أن تلتف حول البطاقة.
 */
export function pickHandleSides(
  from: CanvasNode,
  to: CanvasNode,
  byId: ReadonlyMap<string, CanvasNode>,
): { sourceHandle: HandleSide; targetHandle: HandleSide } {
  const a = getAbsolutePosition(from, byId)
  const b = getAbsolutePosition(to, byId)
  const sizeA = getNodeSize(from)
  const sizeB = getNodeSize(to)
  const dx = b.x + sizeB.width / 2 - (a.x + sizeA.width / 2)
  const dy = b.y + sizeB.height / 2 - (a.y + sizeA.height / 2)
  // Cards with no horizontal overlap link side to side, so branches fan out left to right
  const clearsSideways = Math.abs(dx) > (sizeA.width + sizeB.width) / 2
  if (clearsSideways || Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? { sourceHandle: 'right', targetHandle: 'left' } : { sourceHandle: 'left', targetHandle: 'right' }
  }
  return dy >= 0 ? { sourceHandle: 'bottom', targetHandle: 'top' } : { sourceHandle: 'top', targetHandle: 'bottom' }
}

export function isHandleSide(value: string | null | undefined): value is HandleSide {
  return HANDLE_SIDES.some((side) => side === value)
}

export function createEdge(
  source: string,
  target: string,
  sourceHandle: HandleSide,
  targetHandle: HandleSide,
  data: Partial<CanvasEdgeData> = {},
): CanvasEdge {
  return {
    id: createId(),
    type: 'connection',
    source,
    target,
    sourceHandle,
    targetHandle,
    data: { ...DEFAULT_EDGE_DATA, ...data },
  }
}

/** من اتصال React Flow (سحب بين مقبضين) إلى وصلة؛ مقبض غير معروف يُستبدل بجهة افتراضية. */
export function edgeFromConnection(connection: Connection): CanvasEdge {
  const sourceHandle = isHandleSide(connection.sourceHandle) ? connection.sourceHandle : 'right'
  const targetHandle = isHandleSide(connection.targetHandle) ? connection.targetHandle : 'left'
  return createEdge(connection.source, connection.target, sourceHandle, targetHandle)
}
