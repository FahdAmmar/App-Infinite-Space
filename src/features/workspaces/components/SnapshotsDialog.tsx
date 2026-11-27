import { History, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { t, tn } from '@/i18n'
import { useNow } from '@/hooks/useNow'
import { formatFullDate, formatRelativeTime } from '@/lib/time'
import { useUiStore } from '@/stores/ui-store'
import { useWorkspaceStore } from '@/stores/workspace-store'
import { snapshotLabel } from '@/features/canvas/utils/snapshot-label'
import type { WorkspaceMeta } from '../types/workspace'
import { MAX_SNAPSHOTS_PER_WORKSPACE } from '../utils/constants'

/**
 * لقطات مساحة واحدة: نقاط استرجاع كاملة تُؤخذ من المحرر (Ctrl+K ← «حفظ لقطة»). الاسترجاع يستبدل اللوحة الحالية بعد أخذ
 * لقطة أمان منها، فلا يخسّر شيئاً حتى لو كان الاختيار خاطئاً. يتم من لوحة التحكم لأن المحرر هناك مغلق فلا يكتب فوق ما استُرجع.
 */
export function SnapshotsDialog({ workspace, onClose }: { workspace: WorkspaceMeta | null; onClose: () => void }) {
  const allSnapshots = useWorkspaceStore((state) => state.snapshots)
  const restoreSnapshot = useWorkspaceStore((state) => state.restoreSnapshot)
  const deleteSnapshot = useWorkspaceStore((state) => state.deleteSnapshot)
  const pushToast = useUiStore((state) => state.pushToast)
  const [confirming, setConfirming] = useState<{ id: string; kind: 'restore' | 'delete' } | null>(null)
  const [busy, setBusy] = useState(false)
  const snapshots = workspace ? allSnapshots.filter((snapshot) => snapshot.snapshotOf === workspace.id).sort((a, b) => b.createdAt - a.createdAt) : []
  const now = useNow()

  const close = () => {
    setConfirming(null)
    onClose()
  }

  const run = async () => {
    if (!confirming || busy || !workspace) return
    setBusy(true)
    if (confirming.kind === 'restore') {
      const done = await restoreSnapshot(confirming.id, t('Before restoring {name}', { name: snapshotLabel() }))
      if (done) {
        pushToast('success', t('Restored. A snapshot of what was there before was saved too.'))
        setConfirming(null)
        setBusy(false)
        onClose()
        return
      }
      pushToast('error', t('The snapshot could not be restored. Nothing was changed.'))
    } else await deleteSnapshot(confirming.id)
    setConfirming(null)
    setBusy(false)
  }

  return (
    <Dialog
      open={workspace !== null}
      onClose={close}
      title={t('Snapshots')}
      description={t('Restore points of "{name}". Save one from the editor with Ctrl+K, "Save a snapshot". The newest {max} are kept.', { name: workspace?.name ?? '', max: MAX_SNAPSHOTS_PER_WORKSPACE })}
    >
      {snapshots.length === 0 ? (
        <p role="status" className="py-6 text-center text-sm text-muted">
          {t('No snapshots yet.')}
        </p>
      ) : (
        <ul className="max-h-[55vh] space-y-2 overflow-auto pe-1">
          {snapshots.map((snapshot) => (
            <li key={snapshot.id} className="rounded-xl border border-line px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <div className="min-w-0 flex-1">
                  <p dir="auto" className="truncate text-sm font-medium">
                    {snapshot.name}
                  </p>
                  <p className="text-xs text-muted" title={formatFullDate(snapshot.createdAt)}>
                    {formatRelativeTime(snapshot.createdAt, now)} · {tn(snapshot.nodeCount, '1 card', '{count} cards')}
                  </p>
                </div>
                {confirming?.id === snapshot.id ? (
                  <>
                    <span className="text-sm">{confirming.kind === 'restore' ? t('Replace the current canvas with this one?') : t('Delete this snapshot?')}</span>
                    <Button variant={confirming.kind === 'restore' ? 'primary' : 'danger'} size="sm" disabled={busy} onClick={() => void run()} data-autofocus>
                      {confirming.kind === 'restore' ? t('Restore') : t('Delete')}
                    </Button>
                    <Button variant="secondary" size="sm" disabled={busy} onClick={() => setConfirming(null)}>
                      {t('Cancel')}
                    </Button>
                  </>
                ) : (
                  <>
                    <Button variant="secondary" size="sm" disabled={busy} onClick={() => setConfirming({ id: snapshot.id, kind: 'restore' })}>
                      <History className="size-4" aria-hidden="true" />
                      {t('Restore')}
                    </Button>
                    <Button variant="ghost" size="sm" disabled={busy} onClick={() => setConfirming({ id: snapshot.id, kind: 'delete' })} aria-label={t('Delete this snapshot')}>
                      <Trash2 className="size-4" aria-hidden="true" />
                    </Button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  )
}
