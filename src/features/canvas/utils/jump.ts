import type { Viewport } from '@xyflow/react'
import type { StoreApi } from 'zustand'
import type { CanvasState } from '@/stores/canvas-store'
import { existingSelection, type NavEntry } from './nav-history'

/**
 * القفز إلى بطاقة مع تسجيل المكان الذي غادرناه، ليُرجع إليه بـ Alt+← أو زر «رجوع».
 * كل مسارات القفز (مخطط، بحث، رابط [[ ]]، مراجعة) تمرّ من هنا حتى لا يختلف سلوك الرجوع بينها.
 * نعرّف الجزء المستعمل من React Flow بنوع ضيّق كي تُختبر الدوال بلا متصفح.
 */
export interface FlowLike {
  getViewport: () => Viewport
  fitView: (options: { nodes: { id: string }[]; padding: number; maxZoom: number; duration: number }) => unknown
  setViewport: (viewport: Viewport, options?: { duration: number }) => unknown
}

type CanvasStore = StoreApi<CanvasState>

const REVEAL_DELAY_MS = 80

function currentView(flow: FlowLike, store: CanvasStore): NavEntry {
  const { x, y, zoom } = flow.getViewport()
  return { x, y, zoom, selectedIds: store.getState().nodes.filter((node) => node.selected).map((node) => node.id) }
}

export function jumpToCard(flow: FlowLike, store: CanvasStore, nodeId: string, duration = 300, record = true): void {
  // record=false لقفزات تالية ضمن «جلسة» واحدة (البحث): الرجوع يعيدك إلى بدايتها لا إلى كل خطوة فيها
  if (record) store.getState().recordJump(currentView(flow, store))
  // بطاقة داخل مجموعة مطوية مخفية: نفتح المجموعة أولاً، وإلا قفزنا إلى مكان فارغ
  const revealed = store.getState().revealNode(nodeId)
  store.getState().selectNodes([nodeId])
  const fit = () => void flow.fitView({ nodes: [{ id: nodeId }], padding: 0.6, maxZoom: 1.25, duration })
  // بعد الفتح تحتاج React Flow إلى دورة رسم لتقيس البطاقة الظاهرة حديثاً قبل ملاءمة العرض عليها
  if (revealed) setTimeout(fit, REVEAL_DELAY_MS)
  else fit()
}

function restore(flow: FlowLike, store: CanvasStore, entry: NavEntry): void {
  const existing = new Set(store.getState().nodes.map((node) => node.id))
  store.getState().selectNodes(existingSelection(entry, existing))
  void flow.setViewport({ x: entry.x, y: entry.y, zoom: entry.zoom }, { duration: 300 })
}

/** يعيد true إن كان هناك مكان يُرجع إليه */
export function navigateBack(flow: FlowLike, store: CanvasStore): boolean {
  const target = store.getState().navBack(currentView(flow, store))
  if (!target) return false
  restore(flow, store, target)
  return true
}

export function navigateForward(flow: FlowLike, store: CanvasStore): boolean {
  const target = store.getState().navForward(currentView(flow, store))
  if (!target) return false
  restore(flow, store, target)
  return true
}
