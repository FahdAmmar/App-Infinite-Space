import type { CanvasEdge } from '@/features/canvas/types/edges'
import type { CanvasNode } from '@/features/canvas/types/nodes'
import type { Viewpoint } from '@/features/canvas/types/viewpoints'
import { deserializeCanvas, serializeCanvas } from '@/features/canvas/persistence/canvas-codec'
import { summarizeCanvas } from '@/features/canvas/persistence/workspace-summary'
import { buildClipboard } from '@/features/canvas/utils/clipboard'
import { cardTexts } from '@/features/canvas/utils/wiki-links'
import { t } from '@/i18n'
import { StorageError } from '@/services/persistence/storage-adapter'
import { appendToWorkspace, defaultMoveDeps, type MoveDeps, type MoveResult } from './move-actions'

/**
 * فرز الوارد: بطاقة بطاقة، تُرسل إلى مساحتها أو تُحذف. كل العمل على اللوحات المحفوظة دون فتح محرر،
 * بنفس ضمانات الالتقاط والنقل: لا كتابة فوق لوحة غير مقروءة أو تالفة، والحفظ في الهدف يسبق الحذف من الوارد.
 */
export interface TriageCard {
  id: string
  type: CanvasNode['type']
  title: string
  excerpt: string
}

const EXCERPT_LENGTH = 320

export type TriageLoad = { ok: true; cards: TriageCard[] } | { ok: false; message: string }

async function readInbox(inboxId: string, deps: MoveDeps): Promise<{ ok: true; nodes: CanvasNode[]; edges: CanvasEdge[]; viewport: { x: number; y: number; zoom: number }; viewpoints: Viewpoint[] } | { ok: false; message: string }> {
  const loaded = await deps.storage.loadCanvas(inboxId)
  if (loaded.unreadable) return { ok: false, message: t('The Inbox couldn\'t be read. Open it from the dashboard to see what happened.') }
  if (!loaded.canvas) return { ok: true, nodes: [], edges: [], viewport: { x: 0, y: 0, zoom: 1 }, viewpoints: [] }
  const decoded = deserializeCanvas(loaded.canvas, deps.now())
  if (decoded.discardedCount > 0) return { ok: false, message: t('The Inbox has damaged items. Open it first.') }
  return { ok: true, nodes: decoded.nodes, edges: decoded.edges, viewport: decoded.viewport, viewpoints: decoded.viewpoints }
}

/** بطاقات الوارد بترتيب وصولها (الأقدم أولاً)، دون المجموعات وأعضائها. */
export async function loadTriageCards(inboxId: string, deps: MoveDeps = defaultMoveDeps()): Promise<TriageLoad> {
  try {
    const inbox = await readInbox(inboxId, deps)
    if (!inbox.ok) return inbox
    const cards = inbox.nodes
      .filter((node) => node.type !== 'group' && node.parentId === undefined)
      .sort((a, b) => a.data.createdAt - b.data.createdAt || a.id.localeCompare(b.id))
      .map((node): TriageCard => {
        const [title = '', ...rest] = cardTexts(node).map((text) => text.trim()).filter((text) => text !== '')
        return { id: node.id, type: node.type, title: title.slice(0, 120), excerpt: rest.join('\n').slice(0, EXCERPT_LENGTH) }
      })
    return { ok: true, cards }
  } catch {
    return { ok: false, message: t('The Inbox couldn\'t be read right now.') }
  }
}

/** يرسل بطاقة من الوارد إلى مساحة (targetId) أو يحذفها (null). */
export async function sortInboxCard(inboxId: string, cardId: string, targetId: string | null, deps: MoveDeps = defaultMoveDeps()): Promise<MoveResult> {
  try {
    const inbox = await readInbox(inboxId, deps)
    if (!inbox.ok) return inbox
    const card = inbox.nodes.find((node) => node.id === cardId)
    if (!card) return { ok: false, message: t('That card is no longer in the Inbox.') }

    const remove = new Set<string>([cardId, ...inbox.nodes.filter((node) => node.parentId === cardId).map((node) => node.id)])
    if (targetId !== null) {
      const clip = buildClipboard(
        inbox.nodes.map((node) => ({ ...node, selected: node.id === cardId })),
        inbox.edges,
      )
      if (!clip) return { ok: false, message: t('That card is no longer in the Inbox.') }
      const moved = await appendToWorkspace(targetId, clip, deps)
      if (!moved.ok) return moved
    }

    const nodes = inbox.nodes.filter((node) => !remove.has(node.id))
    const edges = inbox.edges.filter((edge) => !remove.has(edge.source) && !remove.has(edge.target))
    await deps.storage.saveCanvas(inboxId, serializeCanvas(nodes, edges, inbox.viewport, inbox.viewpoints))
    deps.workspaces.getState().recordCanvasSummary(inboxId, summarizeCanvas(nodes), true)
    return { ok: true, count: 1 }
  } catch (error) {
    const reason = error instanceof StorageError ? error.reason : 'unknown'
    return { ok: false, message: reason === 'quota' ? t('Browser storage is full, so the Inbox wasn\'t updated.') : t('The Inbox couldn\'t be updated. Browser storage may be blocked.') }
  }
}
