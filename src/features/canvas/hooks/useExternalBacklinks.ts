import { useEffect, useMemo, useState } from 'react'
import { storage } from '@/services/persistence'
import { useWorkspaceStore } from '@/stores/workspace-store'
import { deserializeCanvas } from '../persistence/canvas-codec'
import type { CanvasNode } from '../types/nodes'
import { findExternalBacklinks, indexCrossLinks, type CrossLinkIndex, type ExternalMention } from '../utils/cross-backlinks'

/** تأخير قصير قبل القراءة كي لا نبطئ لحظة تحديد البطاقة نفسها */
const LOAD_DELAY_MS = 250

/**
 * فهرس الروابط الصادرة لكل مساحة، مخزَّن في الذاكرة ومربوط بوقت تعديل المساحة:
 * تتغير المساحة ← يتبدل updatedAt ← يُعاد بناء فهرسها وحده. وحدة الوحدة (module) لا الـ hook، فيبقى الفهرس بين تحديد بطاقة وأخرى.
 */
const cache = new Map<string, { updatedAt: number; index: CrossLinkIndex }>()

/** للاختبارات فقط */
export function clearBacklinkCache(): void {
  cache.clear()
}

/**
 * البطاقات في مساحات أخرى التي تذكر هذه البطاقة برابط [[المساحة/البطاقة]].
 * - لا قراءة إطلاقاً ما دامت هناك مساحة واحدة (الحالة الغالبة).
 * - المساحات التالفة أو غير المقروءة تُتخطى بصمت؛ هذا مرجع مساعد، وفتح المساحة نفسها هو مكان إظهار الخطأ.
 * - المساحة الحالية لا تدخل: روابطها المحلية في قسم «مذكورة في».
 */
export function useExternalBacklinks(workspaceId: string | undefined, nodeId: string, nodes: readonly CanvasNode[]): ExternalMention[] {
  const workspaces = useWorkspaceStore((state) => state.workspaces)
  const others = useMemo(
    () => [...workspaces].filter((workspace) => workspace.id !== workspaceId).sort((a, b) => b.updatedAt - a.updatedAt),
    [workspaces, workspaceId],
  )
  const current = workspaces.find((workspace) => workspace.id === workspaceId)
  // توقيع يتغير حين تتغير مساحة أخرى (لا المساحة الحالية: حفظها المتكرر لا يغيّر شيئاً هنا)
  const signature = others.map((workspace) => `${workspace.id}:${workspace.updatedAt}`).join('|')

  const [loaded, setLoaded] = useState<{ signature: string; indexes: CrossLinkIndex[] }>({ signature: '', indexes: [] })

  useEffect(() => {
    if (others.length === 0) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      void (async () => {
        const indexes: CrossLinkIndex[] = []
        for (const workspace of others) {
          const hit = cache.get(workspace.id)
          if (hit && hit.updatedAt === workspace.updatedAt) {
            indexes.push(hit.index)
            continue
          }
          try {
            const result = await storage.loadCanvas(workspace.id)
            if (cancelled) return
            if (result.unreadable || result.canvas === null) continue
            const index = indexCrossLinks({ id: workspace.id, name: workspace.name, nodes: deserializeCanvas(result.canvas).nodes })
            cache.set(workspace.id, { updatedAt: workspace.updatedAt, index })
            indexes.push(index)
          } catch {
            // مساحة لا تُقرأ الآن: نتخطاها
          }
        }
        if (!cancelled) setLoaded({ signature, indexes })
      })()
    }, LOAD_DELAY_MS)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
    // signature يلخّص others؛ إدراجه وحده يمنع إعادة التشغيل مع كل حفظ للمساحة الحالية
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature])

  return useMemo(() => {
    if (current === undefined || loaded.signature !== signature) return []
    return findExternalBacklinks({ workspaceName: current.name, nodeId, nodes }, loaded.indexes)
  }, [current, loaded, signature, nodeId, nodes])
}
