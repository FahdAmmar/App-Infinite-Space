import type { Viewport } from '@xyflow/react'
import type { StoreApi } from 'zustand'
import { t } from '@/i18n'
import { createId } from '@/lib/id'
import type { CanvasState } from '@/stores/canvas-store'
import type { Viewpoint } from '../types/viewpoints'
import { VIEWPOINT_LIMITS } from './constants'
import type { FlowLike } from './jump'

/**
 * منطق المشاهد المحفوظة. هنا لا في المخزن عمداً: المخزن يحمل القائمة فقط (setViewpoints)،
 * وهذا الملف لا يستورده إلا نافذة المشاهد ولوحة الأوامر (حزمتان تُحمَّلان عند الطلب)،
 * فلا تُحمَّل أكواد ميزة نادرة الاستعمال مع المحرر في كل زيارة (ميزانية الحجم: scripts/check-bundle-size.mjs).
 */

export type AddViewpointResult = { ok: true; id: string; viewpoints: Viewpoint[] } | { ok: false; reason: string }

export function cleanViewpointName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, VIEWPOINT_LIMITS.nameMaxLength)
}

/** يضيف المشهد في آخر القائمة؛ يرفض الاسم الفارغ وتجاوز الحد برسالة مقروءة بدل أن يفشل بصمت */
export function addViewpointTo(list: readonly Viewpoint[], name: string, view: Viewport, id: string = createId()): AddViewpointResult {
  const clean = cleanViewpointName(name)
  if (clean === '') return { ok: false, reason: t('Give the view a name first.') }
  if (list.length >= VIEWPOINT_LIMITS.max) {
    return { ok: false, reason: t('You can keep up to {max} saved views. Delete one to add another.', { max: VIEWPOINT_LIMITS.max }) }
  }
  return { ok: true, id, viewpoints: [...list, { id, name: clean, x: view.x, y: view.y, zoom: view.zoom }] }
}

/** المصفوفة نفسها إن لم يتغير شيء (اسم فارغ أو مطابق أو معرّف مجهول): فلا حفظ بلا داعٍ */
export function renameViewpointIn(list: readonly Viewpoint[], id: string, name: string): readonly Viewpoint[] {
  const clean = cleanViewpointName(name)
  if (clean === '' || !list.some((view) => view.id === id && view.name !== clean)) return list
  return list.map((view) => (view.id === id ? { ...view, name: clean } : view))
}

export function removeViewpointFrom(list: readonly Viewpoint[], id: string): readonly Viewpoint[] {
  return list.some((view) => view.id === id) ? list.filter((view) => view.id !== id) : list
}

/** يذهب إلى مشهد محفوظ ويسجّل المكان الذي غادرناه (Alt+← يعيد إليه، كالقفز إلى بطاقة) */
export function jumpToViewpoint(flow: FlowLike, store: StoreApi<CanvasState>, view: Viewport, duration = 300): void {
  const { x, y, zoom } = flow.getViewport()
  store.getState().recordJump({ x, y, zoom, selectedIds: store.getState().nodes.filter((node) => node.selected).map((node) => node.id) })
  void flow.setViewport({ x: view.x, y: view.y, zoom: view.zoom }, { duration })
}
