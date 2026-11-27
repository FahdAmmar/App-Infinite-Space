import { ArchiveRestore, Trash2 } from 'lucide-react'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { t, tn } from '@/i18n'
import { useNow } from '@/hooks/useNow'
import { useUiStore } from '@/stores/ui-store'
import { useWorkspaceStore } from '@/stores/workspace-store'
import { TRASH_RETENTION_DAYS, trashDaysLeft } from '../../utils/constants'

/**
 * سلة المحذوفات: المساحة المحذوفة تبقى بلوحتها وصورها 30 يوماً ثم تُنظَّف وحدها. من هنا تُسترجع أو تُحذف نهائياً (بتأكيد).
 * محذوف بالخطأ لا يضيع، وفي المقابل لا يتحرر حيز التخزين إلا بإفراغ السلة (وهذا مكتوب في القسم).
 */
export function TrashSection() {
  const trashed = useWorkspaceStore((state) => state.trashed)
  const restoreWorkspace = useWorkspaceStore((state) => state.restoreWorkspace)
  const purgeWorkspace = useWorkspaceStore((state) => state.purgeWorkspace)
  const emptyTrash = useWorkspaceStore((state) => state.emptyTrash)
  const pushToast = useUiStore((state) => state.pushToast)
  const now = useNow()
  const headingId = useId()
  // معرّف المساحة المنتظرة تأكيد حذفها نهائياً، أو 'all' لإفراغ السلة
  const [confirming, setConfirming] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const restore = async (id: string, name: string) => {
    if (busy) return
    setBusy(true)
    const done = await restoreWorkspace(id)
    setBusy(false)
    if (done) pushToast('success', t('Restored “{name}”.', { name }))
  }

  const confirm = async () => {
    if (busy || confirming === null) return
    setBusy(true)
    if (confirming === 'all') await emptyTrash()
    else await purgeWorkspace(confirming)
    setBusy(false)
    setConfirming(null)
  }

  return (
    <section aria-labelledby={headingId} className="space-y-3 border-t border-line pt-6">
      <h3 id={headingId} className="font-display text-base font-semibold">
        {t('Trash')}
      </h3>
      <p className="text-sm leading-relaxed text-muted">{t('Deleted workspaces stay here for {days} days, with everything on their canvas, before they are removed for good. They only free storage once removed.', { days: TRASH_RETENTION_DAYS })}</p>
      {trashed.length === 0 ? (
        <p role="status" className="text-sm text-muted">
          {t('The Trash is empty.')}
        </p>
      ) : (
        <>
          <ul className="space-y-2">
            {trashed.map((workspace) => (
              <li key={workspace.id} className="rounded-xl border border-line px-3 py-2.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <span dir="auto" className="min-w-0 flex-1 truncate text-sm font-medium">
                    {workspace.name}
                  </span>
                  <span className="text-xs text-muted">{tn(trashDaysLeft(workspace.deletedAt ?? now, now), '1 day left', '{count} days left')}</span>
                  {confirming === workspace.id ? (
                    <>
                      <Button variant="danger" size="sm" disabled={busy} onClick={() => void confirm()}>
                        {t('Delete forever')}
                      </Button>
                      <Button variant="secondary" size="sm" disabled={busy} onClick={() => setConfirming(null)}>
                        {t('Cancel')}
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button variant="secondary" size="sm" disabled={busy} onClick={() => void restore(workspace.id, workspace.name)}>
                        <ArchiveRestore className="size-4" aria-hidden="true" />
                        {t('Restore')}
                      </Button>
                      <Button variant="ghost" size="sm" disabled={busy} onClick={() => setConfirming(workspace.id)}>
                        <Trash2 className="size-4" aria-hidden="true" />
                        {t('Delete forever')}
                      </Button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {confirming === 'all' ? (
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm">{t('Remove everything in the Trash for good?')}</p>
              <Button variant="danger" size="sm" disabled={busy} onClick={() => void confirm()}>
                {t('Empty the Trash')}
              </Button>
              <Button variant="secondary" size="sm" disabled={busy} onClick={() => setConfirming(null)}>
                {t('Cancel')}
              </Button>
            </div>
          ) : (
            trashed.length > 1 && (
              <Button variant="ghost" size="sm" disabled={busy} onClick={() => setConfirming('all')}>
                {t('Empty the Trash')}
              </Button>
            )
          )}
        </>
      )}
    </section>
  )
}
