import { Lightbulb, Search } from 'lucide-react'
import { useId, useMemo, useState } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { t, tn } from '@/i18n'
import { useCanvasStore, useCanvasStoreApi } from '@/stores/canvas-store-context'
import { useUiStore } from '@/stores/ui-store'
import { useWorkspaceStore } from '@/stores/workspace-store'
import { moveSelectionToWorkspace } from '../utils/move-selection'

/**
 * اختيار المساحة التي تنتقل إليها البطاقات المحددة. أحدث المساحات أولاً، والوارد في الأعلى لأنه المحطة الأشهر،
 * ومربع تصفية يظهر حين تكثر المساحات. تحمّل عند الفتح فقط (انظر EditorOverlays).
 */
export function MoveToWorkspaceDialog({ workspaceId }: { workspaceId: string }) {
  const api = useCanvasStoreApi()
  const open = useCanvasStore((state) => state.moveOpen)
  const selectedCount = useCanvasStore((state) => state.nodes.filter((node) => node.selected).length)
  const workspaces = useWorkspaceStore((state) => state.workspaces)
  const inboxId = useUiStore((state) => state.inboxWorkspaceId)
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const filterId = useId()

  const choices = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return workspaces
      .filter((workspace) => workspace.id !== workspaceId && (needle === '' || workspace.name.toLowerCase().includes(needle)))
      .sort((a, b) => Number(b.id === inboxId) - Number(a.id === inboxId) || b.updatedAt - a.updatedAt)
  }, [workspaces, workspaceId, inboxId, query])

  const close = () => {
    setQuery('')
    api.getState().setMoveOpen(false)
  }

  const choose = async (id: string, name: string) => {
    if (busy) return
    setBusy(true)
    const moved = await moveSelectionToWorkspace(api, { id, name })
    setBusy(false)
    if (moved) close()
  }

  const others = workspaces.length - 1
  return (
    <Dialog open={open} onClose={close} title={t('Move to workspace')} description={tn(selectedCount, 'Move the selected item to another workspace.', 'Move the {count} selected items to another workspace.')}>
      {others <= 0 ? (
        <p className="py-6 text-center text-sm text-muted">{t('You have no other workspace yet. Create one from the dashboard first.')}</p>
      ) : (
        <div className="space-y-3">
          {others > 6 && (
            <div className="relative">
              <label htmlFor={filterId} className="sr-only">
                {t('Filter workspaces')}
              </label>
              <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <input
                id={filterId}
                data-autofocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('Filter workspaces')}
                dir="auto"
                autoComplete="off"
                className="w-full rounded-xl border border-line bg-bg py-2 ps-9 pe-3 text-sm outline-none focus-visible:border-accent"
              />
            </div>
          )}
          {choices.length === 0 ? (
            <p role="status" className="py-4 text-center text-sm text-muted">
              {t('No workspace matches.')}
            </p>
          ) : (
            <ul className="max-h-[50vh] space-y-1 overflow-auto pe-1">
              {choices.map((workspace) => (
                <li key={workspace.id}>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void choose(workspace.id, workspace.name)}
                    className="flex w-full min-w-0 items-center gap-3 rounded-xl border border-line px-3 py-2.5 text-start transition-colors hover:bg-raised focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none disabled:opacity-60"
                  >
                    {workspace.id === inboxId && <Lightbulb className="size-4 shrink-0 text-muted" aria-hidden="true" />}
                    <span dir="auto" className="min-w-0 flex-1 truncate text-sm font-medium">
                      {workspace.name}
                    </span>
                    <span className="shrink-0 text-xs tabular-nums text-muted">{tn(workspace.nodeCount, '1 card', '{count} cards')}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Dialog>
  )
}
