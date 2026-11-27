import { downloadBlob } from '@/lib/download'
import { imageStorage, storage } from '@/services/persistence'
import type { BackupInfo } from '@/services/persistence/storage-adapter'
import { backupFileName, backupToText } from '@/services/transfer/backup-file'
import { restoreCanvasBackup, restoreWorkspaceList } from '@/services/transfer/backup-restore'
import { TransferError } from '@/services/transfer/transfer-error'
import { verifyImageBlob } from '@/services/transfer/verify-image'
import { PACKAGE_MAX_BYTES } from '@/services/transfer/workspace-package'
import { exportStandaloneViewer } from '@/services/transfer/standalone-export'
import { exportWorkspace, importWorkspaceText } from '@/services/transfer/workspace-transfer'
import { useUiStore } from '@/stores/ui-store'
import { useWorkspaceStore } from '@/stores/workspace-store'
import type { WorkspaceMeta } from '../types/workspace'
import { t, tn } from '@/i18n'

/**
 * إجراءات التصدير والاستيراد والاسترجاع كما تراها الواجهة: تربط الخدمات (نقية وقابلة للاختبار)
 * بالمخازن الحقيقية وتُبلغ المستخدم بالنتيجة. لا تُلقي أخطاء: كل فشل يتحول إلى رسالة مفهومة.
 */

const toast = (kind: 'success' | 'error' | 'info', message: string): void => useUiStore.getState().pushToast(kind, message)


function failureMessage(error: unknown, fallback: string): string {
  return error instanceof TransferError ? error.message : fallback
}

/** الحالة الحية للمخزن لحظة التنفيذ (لا لقطة قديمة): أسماء المساحات ومعرّفاتها وإضافة مساحات جديدة. */
function commitDeps() {
  const state = useWorkspaceStore.getState()
  return {
    storage,
    adopt: state.adoptWorkspaces,
    existingNames: state.workspaces.map((workspace) => workspace.name),
  }
}

export async function exportWorkspaceToFile(workspace: WorkspaceMeta): Promise<void> {
  try {
    const result = await exportWorkspace(workspace, { storage, imageStorage })
    downloadBlob(result.blob, result.fileName)
    const note =
      result.missingImages > 0
        ? ` ${tn(result.missingImages, '1 image card had no picture stored in this browser, so it was exported without one.', '{count} image cards had no picture stored in this browser, so they were exported without one.')}`
        : ''
    toast('success', `${t('Exported “{name}” as {file}.', { name: workspace.name, file: result.fileName })}${note}`)
  } catch (error) {
    toast('error', failureMessage(error, t('The workspace couldn\'t be exported.')))
  }
}

/** ملف HTML واحد للقراءة فقط يفتح في أي متصفح بلا التطبيق (للمشاركة والأرشفة). لا يغيّر المساحة. */
export async function exportViewerToFile(workspace: WorkspaceMeta): Promise<void> {
  try {
    const result = await exportStandaloneViewer(workspace, { storage, imageStorage })
    downloadBlob(result.blob, result.fileName)
    const note =
      result.missingImages > 0
        ? ` ${tn(result.missingImages, '1 image card had no picture the viewer can show, so it was left without one.', '{count} image cards had no picture the viewer can show, so they were left without one.')}`
        : ''
    toast('success', `${t('Saved a read-only copy as {file}. Open it in any browser.', { file: result.fileName })}${note}`)
  } catch (error) {
    toast('error', failureMessage(error, t('The read-only copy couldn\'t be created.')))
  }
}

export async function importWorkspaceFromFile(file: File): Promise<boolean> {
  if (file.size > PACKAGE_MAX_BYTES) {
    toast('error', t('This file is too large to import.'))
    return false
  }
  try {
    const text = await file.text()
    const result = await importWorkspaceText(text, { ...commitDeps(), imageStorage, verifyImage: verifyImageBlob })
    const notes = [
      result.skippedItems > 0 ? tn(result.skippedItems, '1 damaged item skipped.', '{count} damaged items skipped.') : '',
      result.missingImages > 0 ? tn(result.missingImages, '1 image couldn\'t be restored.', '{count} images couldn\'t be restored.') : '',
    ].filter(Boolean)
    toast('success', `${t('Imported “{name}”.', { name: result.workspace.name })}${notes.length > 0 ? ` ${notes.join(' ')}` : ''}`)
    return true
  } catch (error) {
    toast('error', failureMessage(error, t('The file couldn\'t be imported.')))
    return false
  }
}

export async function downloadBackup(info: BackupInfo): Promise<void> {
  try {
    const raw = await storage.readBackup(info.key)
    if (raw === null || raw === undefined) {
      toast('error', t('This backup no longer exists.'))
      return
    }
    const text = backupToText(raw)
    const type = backupFileName(info, text).endsWith('.json') ? 'application/json' : 'text/plain'
    downloadBlob(new Blob([text], { type }), backupFileName(info, text))
  } catch {
    toast('error', t('The backup couldn\'t be read from browser storage.'))
  }
}

export async function restoreBackup(info: BackupInfo): Promise<boolean> {
  try {
    const raw = await storage.readBackup(info.key)
    if (raw === null || raw === undefined) {
      toast('error', t('This backup no longer exists.'))
      return false
    }
    if (info.kind === 'canvas') {
      const result = await restoreCanvasBackup(raw, commitDeps())
      const skipped = result.skippedItems > 0 ? ` ${tn(result.skippedItems, '1 damaged item couldn\'t be recovered.', '{count} damaged items couldn\'t be recovered.')}` : ''
      toast('success', `${t('Restored as “{name}”.', { name: result.workspace.name })}${skipped}`)
    } else {
      const state = useWorkspaceStore.getState()
      const restored = await restoreWorkspaceList(raw, {
        adopt: state.adoptWorkspaces,
        existingIds: new Set(state.workspaces.map((workspace) => workspace.id)),
      })
      toast('success', tn(restored.length, 'Restored 1 workspace.', 'Restored {count} workspaces.'))
    }
    return true
  } catch (error) {
    toast('error', failureMessage(error, t('The backup couldn\'t be restored.')))
    return false
  }
}

export async function deleteBackupCopy(info: BackupInfo): Promise<boolean> {
  try {
    await storage.deleteBackup(info.key)
    return true
  } catch {
    toast('error', t('The backup couldn\'t be deleted.'))
    return false
  }
}
