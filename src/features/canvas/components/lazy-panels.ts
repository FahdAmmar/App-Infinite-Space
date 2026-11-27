import { whenIdle } from '@/lib/idle'
import { loadAlignmentGuides } from '../hooks/useAlignmentGuides'

/**
 * محمّلات اللوحات المؤجّلة في مكان واحد: يستعملها lazy() عند أول فتح، ويستعملها preloadEditorPanels عند الخمول.
 * قائمة النقر الأيمن ومعاينة الصورة وشريط البحث ليست منها عمداً: كلها استجابة فورية لنقرة أو اختصار (فحوص المتصفح كشفت التأخير)، وحجمها صغير.
 * الغرض تقليل حزمة المحرر الحرجة (ميزانية الحجم) لا تقليل الحجم الكلي؛ لذلك نسخّن الحزم بعد أول رسم
 * كي لا يدفع المستخدم ثمن الشبكة عند أول نقرة يمنى أو Ctrl+K.
 */
export const loadOutlinePanel = () => import('./OutlinePanel').then((module) => ({ default: module.OutlinePanel }))
export const loadPresentationMode = () => import('./PresentationMode').then((module) => ({ default: module.PresentationMode }))
export const loadShortcutsDialog = () => import('./ShortcutsDialog').then((module) => ({ default: module.ShortcutsDialog }))
export const loadTagManagerDialog = () => import('./TagManagerDialog').then((module) => ({ default: module.TagManagerDialog }))
export const loadSlideOrderDialog = () => import('./SlideOrderDialog').then((module) => ({ default: module.SlideOrderDialog }))
export const loadViewpointsDialog = () => import('./ViewpointsDialog').then((module) => ({ default: module.ViewpointsDialog }))
export const loadMoveToWorkspaceDialog = () => import('./MoveToWorkspaceDialog').then((module) => ({ default: module.MoveToWorkspaceDialog }))
export const loadPropertiesPanel = () => import('./PropertiesPanel').then((module) => ({ default: module.PropertiesPanel }))
export const loadCommandPalette = () => import('./CommandPalette').then((module) => ({ default: module.CommandPalette }))

const PRELOAD = [loadAlignmentGuides, loadPropertiesPanel, loadCommandPalette, loadShortcutsDialog, loadOutlinePanel, loadPresentationMode]

/** يحمّل اللوحات المؤجّلة عند خمول المتصفح بعد أول رسم للمحرر؛ يعيد دالة تلغي ما لم يبدأ بعد. */
export function preloadEditorPanels(): () => void {
  return whenIdle(() => {
    for (const load of PRELOAD) void load().catch(() => undefined) // فشل التسخين (دون اتصال مثلاً) يُعاد عند أول فتح فعلي
  }, 4000)
}
