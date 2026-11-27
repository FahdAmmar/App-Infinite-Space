import { appendToWorkspace, buildMoveClipboard } from '@/features/workspaces/actions/move-actions'
import { t, tn } from '@/i18n'
import type { CanvasStoreApi } from '@/stores/canvas-store'
import { useUiStore } from '@/stores/ui-store'
import { isLocked } from './card-flags'

/**
 * ينقل المحدد إلى مساحة أخرى: يحفظه أولاً في لوحة المساحة الهدف، وبعد نجاح الحفظ فقط يحذفه من هنا.
 * هذا الترتيب يعني أن أي فشل (تخزين ممتلئ، مساحة تالفة…) لا يخسّر بطاقة؛ أسوأ ما قد يحدث نسخة زائدة لا نقص.
 * البطاقات المقفلة تبقى مكانها (كما في الحذف)، ويُعلَم المستخدم بعددها.
 */
export async function moveSelectionToWorkspace(api: CanvasStoreApi, target: { id: string; name: string }): Promise<boolean> {
  const toast = useUiStore.getState().pushToast
  const { nodes, edges } = api.getState()
  const { clip, lockedKept } = buildMoveClipboard(nodes, edges)
  if (!clip) {
    toast('info', lockedKept > 0 ? t('The selected cards are locked. Unlock them to move them.') : t('Select something to move first.'))
    return false
  }
  // بطاقة مقفلة داخل مجموعة منقولة لا يمكن حذفها من هنا، فنرفض بدل أن ننسخها وتبقى نسختان
  if (clip.nodes.some(isLocked)) {
    toast('error', t('A card inside the selected group is locked. Unlock it to move the group.'))
    return false
  }
  const result = await appendToWorkspace(target.id, clip)
  if (!result.ok) {
    toast('error', result.message)
    return false
  }
  api.getState().removeNodes(clip.nodes.map((node) => node.id))
  const moved = t('Moved to “{name}”.', { name: target.name })
  toast('success', lockedKept > 0 ? `${moved} ${tn(lockedKept, '1 locked card stayed here.', '{count} locked cards stayed here.')}` : moved)
  return true
}
