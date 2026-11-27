import type { CanvasEdge } from '@/features/canvas/types/edges'
import type { CanvasNode } from '@/features/canvas/types/nodes'
import { deserializeCanvas, serializeCanvas } from '@/features/canvas/persistence/canvas-codec'
import { summarizeCanvas } from '@/features/canvas/persistence/workspace-summary'
import { buildClipboard, preparePaste, type CanvasClipboard } from '@/features/canvas/utils/clipboard'
import { CANVAS_LIMITS } from '@/features/canvas/utils/constants'
import { getNodeSize } from '@/features/canvas/utils/group-utils'
import { isLocked } from '@/features/canvas/utils/card-flags'
import { t } from '@/i18n'
import { storage as defaultStorage } from '@/services/persistence'
import { StorageError, type StorageAdapter } from '@/services/persistence/storage-adapter'
import { useWorkspaceStore } from '@/stores/workspace-store'

export type MoveResult = { ok: true; count: number } | { ok: false; message: string }

type WorkspaceState = ReturnType<typeof useWorkspaceStore.getState>

export interface MoveDeps {
  storage: StorageAdapter
  workspaces: { getState: () => Pick<WorkspaceState, 'workspaces' | 'recordCanvasSummary'> }
  now: () => number
}

export const defaultMoveDeps = (): MoveDeps => ({ storage: defaultStorage, workspaces: useWorkspaceStore, now: Date.now })

const GAP = 80

interface Bounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

function rootBounds(nodes: readonly CanvasNode[]): Bounds | null {
  let bounds: Bounds | null = null
  for (const node of nodes) {
    if (node.parentId !== undefined) continue
    const { width, height } = getNodeSize(node)
    bounds = bounds
      ? { minX: Math.min(bounds.minX, node.position.x), minY: Math.min(bounds.minY, node.position.y), maxX: Math.max(bounds.maxX, node.position.x + width), maxY: Math.max(bounds.maxY, node.position.y + height) }
      : { minX: node.position.x, minY: node.position.y, maxX: node.position.x + width, maxY: node.position.y + height }
  }
  return bounds
}

/**
 * يضيف بطاقات (ومعها وصلاتها الداخلية) إلى لوحة محفوظة لمساحة أخرى دون فتحها: تحت محتواها الحالي بمحاذاة يساره،
 * بمعرّفات جديدة. المساحة الفارغة تبدأ البطاقات فيها من أصل الإحداثيات.
 * لا يكتب فوق شيء لا يفهمه: لوحة غير مقروءة أو فيها عناصر تالفة (سيحذفها الحفظ) أو ممتلئة تُرفض برسالة.
 */
export async function appendToWorkspace(targetId: string, clip: CanvasClipboard, deps: MoveDeps = defaultMoveDeps()): Promise<MoveResult> {
  if (!deps.workspaces.getState().workspaces.some((workspace) => workspace.id === targetId)) return { ok: false, message: t('That workspace no longer exists.') }
  try {
    const loaded = await deps.storage.loadCanvas(targetId)
    if (loaded.unreadable) return { ok: false, message: t('That workspace couldn\'t be read, so nothing was moved. Open it from the dashboard to see what happened.') }
    const decoded = loaded.canvas ? deserializeCanvas(loaded.canvas, deps.now()) : { nodes: [] as CanvasNode[], edges: [] as CanvasEdge[], viewport: { x: 0, y: 0, zoom: 1 }, viewpoints: [], discardedCount: 0 }
    if (decoded.discardedCount > 0) return { ok: false, message: t('That workspace has damaged items, so nothing was moved. Open it first.') }
    if (decoded.nodes.length + clip.nodes.length > CANVAS_LIMITS.maxNodes || decoded.edges.length + clip.edges.length > CANVAS_LIMITS.maxEdges) {
      return { ok: false, message: t('That workspace is full, so nothing was moved.') }
    }

    const incoming = rootBounds(clip.nodes)
    const existing = rootBounds(decoded.nodes)
    const width = incoming ? incoming.maxX - incoming.minX : 0
    const height = incoming ? incoming.maxY - incoming.minY : 0
    const origin = existing ? { x: existing.minX, y: existing.maxY + GAP } : { x: 0, y: 0 }
    const pasted = preparePaste(clip, { x: origin.x + width / 2, y: origin.y + height / 2 }, deps.now())

    const nodes = [...decoded.nodes, ...pasted.nodes]
    await deps.storage.saveCanvas(targetId, serializeCanvas(nodes, [...decoded.edges, ...pasted.edges], decoded.viewport, decoded.viewpoints))
    deps.workspaces.getState().recordCanvasSummary(targetId, summarizeCanvas(nodes), true)
    return { ok: true, count: clip.nodes.length }
  } catch (error) {
    const reason = error instanceof StorageError ? error.reason : 'unknown'
    return { ok: false, message: reason === 'quota' ? t('Browser storage is full, so nothing was moved.') : t('Nothing was moved. Browser storage may be blocked.') }
  }
}

/** الحافظة التي تُنقل: المحدد وأعضاء مجموعاته والوصلات بينها، دون البطاقات المقفلة (تبقى حيث هي، كما في الحذف). */
export function buildMoveClipboard(nodes: readonly CanvasNode[], edges: readonly CanvasEdge[]): { clip: CanvasClipboard | null; lockedKept: number } {
  const lockedKept = nodes.filter((node) => node.selected && isLocked(node)).length
  const movable = nodes.map((node) => (node.selected && isLocked(node) ? { ...node, selected: false } : node))
  return { clip: buildClipboard(movable, edges), lockedKept }
}
