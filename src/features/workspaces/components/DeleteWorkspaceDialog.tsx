import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import type { WorkspaceMeta } from '../types/workspace'
import { t } from '@/i18n'
import { TRASH_RETENTION_DAYS } from '../utils/constants'

interface DeleteWorkspaceDialogProps {
  workspace: WorkspaceMeta | null
  onCancel: () => void
  onConfirm: (workspace: WorkspaceMeta) => void
}

export function DeleteWorkspaceDialog({ workspace, onCancel, onConfirm }: DeleteWorkspaceDialogProps) {
  return (
    <Dialog
      open={workspace !== null}
      onClose={onCancel}
      title={t('Move this workspace to the Trash?')}
      description={t('It leaves your dashboard but stays in the Trash for {days} days, so you can restore it from the Data window.', { days: TRASH_RETENTION_DAYS })}
    >
      {workspace && (
        <>
          <p className="rounded-xl border border-line bg-surface px-4 py-3 text-sm font-medium">
            <bdi>{workspace.name}</bdi>
          </p>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            {/* التركيز الأولي على «إلغاء»: الحذف يخرج المساحة من لوحة التحكم، وإن كان قابلاً للاسترجاع من السلة */}
            <Button variant="secondary" onClick={onCancel} data-autofocus>
              {t('Cancel')}
            </Button>
            <Button variant="danger" onClick={() => onConfirm(workspace)}>
              {t('Move to Trash')}
            </Button>
          </div>
        </>
      )}
    </Dialog>
  )
}
