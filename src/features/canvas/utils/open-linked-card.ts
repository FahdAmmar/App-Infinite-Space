import { t } from '@/i18n'
import { storage } from '@/services/persistence'
import { useUiStore } from '@/stores/ui-store'
import { useWorkspaceStore } from '@/stores/workspace-store'
import { deserializeCanvas } from '../persistence/canvas-codec'
import type { CanvasNode } from '../types/nodes'
import { buildCardLink } from './card-link'
import { createTextCard } from './node-factory'
import { normalizeLinkName, resolveLocalCard, type WikiTarget } from './wiki-links'

export type LinkedCardLookup = { ok: true; workspaceId: string; cardId: string } | { ok: false; reason: 'workspace' | 'card' | 'unreadable' }

/**
 * يبحث عن بطاقة باسمها داخل مساحة أخرى اسمها كذا (لرابط [[مساحة/بطاقة]]).
 * المساحة المفتوحة الآن تُقرأ من حالتها الحية (`live`) لا من التخزين، فتشمل ما لم يُحفظ بعد.
 * لا يرمي أبداً: كل فشل يعود سبباً مفهوماً ليُعرض للمستخدم.
 */
export async function findLinkedCard(workspaceName: string, cardName: string, live?: { workspaceId: string; nodes: readonly CanvasNode[] }): Promise<LinkedCardLookup> {
  const wanted = normalizeLinkName(workspaceName)
  const candidates = useWorkspaceStore
    .getState()
    .workspaces.filter((workspace) => normalizeLinkName(workspace.name) === wanted)
    .sort((a, b) => b.updatedAt - a.updatedAt) // عند تشابه الاسم: الأحدث تعديلاً أولاً
  if (candidates.length === 0) return { ok: false, reason: 'workspace' }
  let unreadable = false
  for (const workspace of candidates) {
    if (live && live.workspaceId === workspace.id) {
      const cardId = resolveLocalCard(live.nodes, cardName)
      if (cardId !== null) return { ok: true, workspaceId: workspace.id, cardId }
      continue
    }
    try {
      const loaded = await storage.loadCanvas(workspace.id)
      if (loaded.unreadable || loaded.canvas === null) {
        unreadable = true
        continue
      }
      const cardId = resolveLocalCard(deserializeCanvas(loaded.canvas).nodes, cardName)
      if (cardId !== null) return { ok: true, workspaceId: workspace.id, cardId }
    } catch {
      unreadable = true
    }
  }
  return { ok: false, reason: unreadable ? 'unreadable' : 'card' }
}

/**
 * ينفّذ النقر على رابط [[مساحة/بطاقة]]: إن كانت البطاقة في المساحة المفتوحة نفسها يمركز عليها،
 * وإن كانت في غيرها ينتقل إليها (الرابط العميق ?card=)، وإلا يشرح للمستخدم لماذا لم يجدها.
 */
export async function openWorkspaceLink(
  target: WikiTarget,
  live: { workspaceId: string; nodes: readonly CanvasNode[] },
  actions: { focusLocal: (cardId: string) => void; navigate: (to: string) => void },
): Promise<void> {
  const found = await findLinkedCard(target.workspace ?? '', target.card, live)
  if (!found.ok) {
    const message =
      found.reason === 'workspace'
        ? t('No workspace is named "{name}".', { name: target.workspace ?? '' })
        : found.reason === 'card'
          ? t('No card named "{name}" in that workspace.', { name: target.card })
          : t('That workspace could not be read right now.')
    useUiStore.getState().pushToast('error', message)
    return
  }
  if (found.workspaceId === live.workspaceId) actions.focusLocal(found.cardId)
  else actions.navigate(buildCardLink('', found.workspaceId, found.cardId))
}

/** بطاقة نص جديدة بعنوان الرابط غير المحلول، توضع إلى يمين البطاقة التي كُتب فيها الرابط. */
export function createCardForMissingLink(title: string, origin: { x: number; y: number }, sourceWidth: number): ReturnType<typeof createTextCard> {
  const card = createTextCard({ x: origin.x + sourceWidth + 60 + 120, y: origin.y + 80 }, Date.now())
  card.data.title = title
  return card
}
