import { CANVAS_LIMITS, CONTENT_MAX_LENGTH } from '@/features/canvas/utils/constants'
import type { CanvasNode } from '@/features/canvas/types/nodes'
import { withDueDate } from '@/features/canvas/utils/card-flags'
import { createStickyNote } from '@/features/canvas/utils/node-factory'
import { deserializeCanvas, serializeCanvas } from '@/features/canvas/persistence/canvas-codec'
import { summarizeCanvas } from '@/features/canvas/persistence/workspace-summary'
import { t } from '@/i18n'
import { storage as defaultStorage } from '@/services/persistence'
import { StorageError, type StorageAdapter } from '@/services/persistence/storage-adapter'
import { useUiStore } from '@/stores/ui-store'
import { useWorkspaceStore } from '@/stores/workspace-store'

export type CaptureResult = { ok: true; workspaceId: string; created: boolean } | { ok: false; message: string }

/** أبعاد شبكة الوارد: أربع بطاقات في الصف، فتبقى الأفكار مرتّبة بترتيب وصولها وجاهزة لتُحرَّك إلى لوحاتها. */
const COLUMNS = 4
const CELL_WIDTH = 256
const CELL_HEIGHT = 232

/**
 * أول خانة فارغة في شبكة الوارد. لا تكفي نتيجة «عدد البطاقات»: بعد فرز بطاقة أو حذفها تبقى ثغرات في الشبكة،
 * وكانت الفكرة التالية ستحطّ فوق بطاقة قائمة. نعدّ الخانة مشغولة إن وقعت بطاقة (غير عضو في مجموعة) في نطاقها.
 */
export function firstFreeSlot(nodes: readonly CanvasNode[]): number {
  const taken = new Set<number>()
  for (const node of nodes) {
    if (node.parentId !== undefined) continue
    const column = Math.round(node.position.x / CELL_WIDTH)
    const row = Math.round(node.position.y / CELL_HEIGHT)
    if (column >= 0 && column < COLUMNS && row >= 0) taken.add(row * COLUMNS + column)
  }
  let slot = 0
  while (taken.has(slot)) slot += 1
  return slot
}

type WorkspaceState = ReturnType<typeof useWorkspaceStore.getState>

interface CaptureDeps {
  storage: StorageAdapter
  workspaces: { getState: () => Pick<WorkspaceState, 'workspaces' | 'createWorkspace' | 'recordCanvasSummary'> }
  ui: { getState: () => { inboxWorkspaceId: string | null; setInboxWorkspaceId: (id: string | null) => void } }
  now: () => number
}

const defaults = (): CaptureDeps => ({ storage: defaultStorage, workspaces: useWorkspaceStore, ui: useUiStore, now: Date.now })

/**
 * يلتقط فكرة في مساحة «الوارد» دون فتح المحرر: يقرأ لوحتها المحفوظة، يضيف ملاحظة لاصقة في أول خانة فارغة من الشبكة، ويحفظ.
 * لا يكتب فوق شيء لا يفهمه: لوحة غير مقروءة أو فيها عناصر تالفة (سيحذفها الحفظ) تُرفض برسالة بدل أن نُتلف بياناتك.
 */
export async function captureIdea(text: string, deps: CaptureDeps = defaults(), options: { dueDate?: string | null } = {}): Promise<CaptureResult> {
  const clean = text.trim().slice(0, CONTENT_MAX_LENGTH)
  if (clean === '') return { ok: false, message: t('Write an idea first.') }

  const workspaceStore = deps.workspaces.getState()
  const ui = deps.ui.getState()
  let inbox = workspaceStore.workspaces.find((workspace) => workspace.id === ui.inboxWorkspaceId)
  const created = inbox === undefined
  if (!inbox) {
    inbox = workspaceStore.createWorkspace({
      name: t('Inbox'),
      description: t('Ideas you capture quickly land here. Move them onto a canvas when you are ready.'),
      color: 'saffron',
      icon: 'lightbulb',
    })
    ui.setInboxWorkspaceId(inbox.id)
  }

  try {
    const loaded = await deps.storage.loadCanvas(inbox.id)
    if (loaded.unreadable) return { ok: false, message: t('The Inbox couldn\'t be read, so nothing was added. Open it from the dashboard to see what happened.') }
    const decoded = loaded.canvas ? deserializeCanvas(loaded.canvas, deps.now()) : { nodes: [], edges: [], viewport: { x: 0, y: 0, zoom: 1 }, viewpoints: [], discardedCount: 0 }
    if (decoded.discardedCount > 0) return { ok: false, message: t('The Inbox has damaged items, so nothing was added. Open it first.') }
    if (decoded.nodes.length >= CANVAS_LIMITS.maxNodes) return { ok: false, message: t('The Inbox is full. Move some ideas to a canvas or delete them.') }

    const slot = firstFreeSlot(decoded.nodes)
    const note = createStickyNote({ x: (slot % COLUMNS) * CELL_WIDTH + 116, y: Math.floor(slot / COLUMNS) * CELL_HEIGHT + 104 }, deps.now())
    note.data.content = clean
    // موعد فهمه مفسّر التواريخ من النص (اختياري): لا يغيّر النص، فقط يضع الموعد على البطاقة
    const nodes = [...decoded.nodes, withDueDate(note, options.dueDate ?? null, deps.now())]
    await deps.storage.saveCanvas(inbox.id, serializeCanvas(nodes, decoded.edges, decoded.viewport, decoded.viewpoints))
    deps.workspaces.getState().recordCanvasSummary(inbox.id, summarizeCanvas(nodes), true)
    return { ok: true, workspaceId: inbox.id, created }
  } catch (error) {
    const reason = error instanceof StorageError ? error.reason : 'unknown'
    return { ok: false, message: reason === 'quota' ? t('Browser storage is full, so the idea wasn\'t saved.') : t('The idea couldn\'t be saved. Browser storage may be blocked.') }
  }
}
