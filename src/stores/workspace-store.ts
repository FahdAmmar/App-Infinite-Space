import { create } from 'zustand'
import { isStoragePersistent, storage } from '@/services/persistence'
import { StorageError, type StorageAdapter } from '@/services/persistence/storage-adapter'
import type { WorkspaceInput, WorkspaceMeta } from '@/features/workspaces/types/workspace'
import {
  createWorkspaceMeta,
  duplicateWorkspaceMeta,
  makeCopyName,
} from '@/features/workspaces/utils/factory'
import { validateWorkspaceText } from '@/features/workspaces/utils/validation'
import { MAX_SNAPSHOTS_PER_WORKSPACE, NAME_MAX_LENGTH, TRASH_RETENTION_MS } from '@/features/workspaces/utils/constants'
import { createId } from '@/lib/id'
import type { CanvasSummary } from '@/features/canvas/persistence/workspace-summary'
import { useUiStore, type ToastKind } from './ui-store'
import { t, tn } from '@/i18n'

interface WorkspaceState {
  /** 'loading' حتى تنتهي القراءة الأولى، لئلا تومض شاشة "لا توجد مساحات" بالخطأ */
  status: 'loading' | 'ready'
  /** المساحات العاملة فقط: كل واجهة تقرأ من هنا فلا ترى ما في السلة */
  workspaces: WorkspaceMeta[]
  /** سلة المحذوفات: تُحفظ مع القائمة نفسها (deletedAt) لكنها تُفصل في الذاكرة */
  trashed: WorkspaceMeta[]
  /** لقطات الاسترجاع لكل المساحات (مخفية عن لوحة التحكم؛ انظر WorkspaceMeta.snapshotOf) */
  snapshots: WorkspaceMeta[]
  hydrate: () => Promise<void>
  createWorkspace: (input: WorkspaceInput) => WorkspaceMeta
  updateWorkspace: (id: string, patch: Partial<WorkspaceInput>) => void
  duplicateWorkspace: (id: string) => Promise<WorkspaceMeta | null>
  /** تثبيت المساحة في أعلى لوحة التحكم أو إلغاء التثبيت (لا يغيّر وقت التعديل) */
  togglePinned: (id: string) => void
  /** ينقل المساحة إلى سلة المحذوفات (تبقى لوحتها 30 يوماً)؛ يعيد false إن لم تُحفظ القائمة فتبقى المساحة حيث كانت */
  deleteWorkspace: (id: string) => Promise<boolean>
  /** يعيد مساحة من السلة إلى لوحة التحكم */
  restoreWorkspace: (id: string) => Promise<boolean>
  /** يحذف مساحة من السلة نهائياً مع لوحتها */
  purgeWorkspace: (id: string) => Promise<void>
  emptyTrash: () => Promise<void>
  /**
   * يحفظ لقطة من لوحة المساحة المحفوظة الآن (على المستدعي أن يفرغ الحفظ المؤجل أولاً كي تشمل آخر تعديل).
   * يحذف أقدم اللقطات إن تجاوزت الحد. يعيد اللقطة، أو null إن تعذّر.
   */
  createSnapshot: (workspaceId: string, label: string) => Promise<WorkspaceMeta | null>
  /** يستبدل لوحة المساحة بلقطتها، بعد أخذ لقطة تلقائية من الحالة الحالية كي يبقى الاسترجاع نفسه قابلاً للتراجع عنه */
  restoreSnapshot: (snapshotId: string, safetyLabel: string) => Promise<boolean>
  deleteSnapshot: (snapshotId: string) => Promise<void>
  /**
   * يضيف مساحات جاهزة (استيراد أو استرجاع نسخة احتياطية) ويحفظ القائمة. المعرّفات الموجودة تُتجاهل.
   * إن فشل الحفظ يُتراجع عن الإضافة في الذاكرة ويعيد false، فلا تظهر مساحات ستختفي عند إعادة التحميل.
   */
  adoptWorkspaces: (workspaces: WorkspaceMeta[]) => Promise<boolean>
  markOpened: (id: string) => void
  /**
   * يُستدعى بعد حفظ اللوحة: يحدّث عدد العناصر والمعاينة (لبطاقة لوحة التحكم)، وإن تغيّر المحتوى (لا العرض فقط)
   * يحدّث «آخر تعديل». لا يفعل شيئاً إن لم تعد المساحة موجودة.
   */
  recordCanvasSummary: (id: string, summary: CanvasSummary, contentChanged: boolean) => void
  /** ينتظر انتهاء الحفظ الجاري (يُستخدم في الاختبارات وقبل العمليات المعتمدة على الحفظ). */
  flushSaves: () => Promise<void>
}

function describeSaveError(error: unknown): string {
  if (error instanceof StorageError && error.reason === 'quota') {
    return t('Browser storage is full, so your latest changes aren\'t saved. Delete workspaces you no longer need, then empty the Trash, to free room.')
  }
  return t('Your latest changes couldn\'t be saved. Browser storage may be blocked.')
}

/** يفصل القائمة المحفوظة إلى مساحات عاملة وسلة محذوفات ولقطات. */
function splitTrash(list: readonly WorkspaceMeta[]): { workspaces: WorkspaceMeta[]; trashed: WorkspaceMeta[]; snapshots: WorkspaceMeta[] } {
  return {
    workspaces: list.filter((workspace) => workspace.snapshotOf === undefined && workspace.deletedAt === undefined),
    trashed: list.filter((workspace) => workspace.snapshotOf === undefined && workspace.deletedAt !== undefined),
    snapshots: list.filter((workspace) => workspace.snapshotOf !== undefined),
  }
}

/** يتحقق من النص وينظّفه. المخزن يعيد التحقق كي لا يعتمد صحة بياناته على المستدعي. */
function cleanText(name: string, description: string): { name: string; description: string } {
  const check = validateWorkspaceText(name, description)
  if (!check.ok) throw new Error(check.errors.name ?? check.errors.description ?? t('Invalid input'))
  return check.value
}

/**
 * مصنع المخزن: يستقبل المحوّل كمعامل ليمكن اختباره بمحوّل وهمي دون لمس localStorage الحقيقي.
 */
export function createWorkspaceStore(adapter: StorageAdapter, options: { persistent?: boolean } = {}) {
  const notify = (kind: ToastKind, message: string): void =>
    useUiStore.getState().pushToast(kind, message)

  // طابور الحفظ: كل عملية حفظ تقرأ الحالة "لحظة تنفيذها" لا لحظة طلبها،
  // وتُنفَّذ بالتسلسل، فلا يمكن لحفظ قديم أن يكتب فوق تغيير أحدث.
  let saveQueue: Promise<void> = Promise.resolve()
  let hydration: Promise<void> | null = null

  return create<WorkspaceState>()((set, get) => {
    const persist = (): Promise<boolean> => {
      const run = saveQueue.then(async () => {
        try {
          await adapter.saveWorkspaces([...get().workspaces, ...get().trashed, ...get().snapshots])
          return true
        } catch (error) {
          notify('error', describeSaveError(error))
          return false
        }
      })
      saveQueue = run.then(() => undefined)
      return run
    }

    // إعادة قراءة صامتة عند تعديل تبويب آخر للبيانات (آخر كاتب يفوز، مع تجنب الكتابة من حالة قديمة)
    const reloadFromStorage = async (): Promise<void> => {
      try {
        const loaded = await adapter.loadWorkspaces()
        if (!loaded.unreadable) set(splitTrash(loaded.workspaces))
      } catch {
        /* نبقي الحالة الحالية؛ لا فائدة من إزعاج المستخدم بخطأ مؤقت */
      }
    }

    return {
      status: 'loading',
      workspaces: [],
      trashed: [],
      snapshots: [],

      hydrate: () => {
        hydration ??= (async () => {
          try {
            const loaded = await adapter.loadWorkspaces()
            set({ ...splitTrash(loaded.workspaces), status: 'ready' })
            // ما انقضت مهلته في السلة يُنظَّف الآن (مرة عند كل فتح للتطبيق)، ما لم تكن القراءة فاشلة فلا نحذف شيئاً مبنياً على قراءة ناقصة
            if (!loaded.unreadable) void get().trashed.filter((workspace) => Date.now() - (workspace.deletedAt ?? 0) >= TRASH_RETENTION_MS).reduce((chain, workspace) => chain.then(() => get().purgeWorkspace(workspace.id)), Promise.resolve())
            if (loaded.unreadable) {
              notify(
                'error',
                loaded.backupKey
                  ? t('Your saved workspaces couldn\'t be read. A backup copy was kept in this browser.')
                  : t('Your saved workspaces couldn\'t be read.'),
              )
            } else if (loaded.discardedCount > 0) {
              notify('info', tn(loaded.discardedCount, '1 damaged saved item was skipped.', '{count} damaged saved items were skipped.'))
            }
          } catch {
            set({ workspaces: [], trashed: [], snapshots: [], status: 'ready' })
            notify('error', t('Your workspaces couldn\'t be loaded because browser storage is unavailable.'))
          }
          if (options.persistent === false) {
            notify('info', t('Browser storage is unavailable, so workspaces won\'t be kept after you close this tab.'))
          }
          adapter.subscribeToExternalChanges(() => void reloadFromStorage())
        })()
        return hydration
      },

      createWorkspace: (input) => {
        const text = cleanText(input.name, input.description)
        const workspace = createWorkspaceMeta({ ...input, ...text }, Date.now())
        set((state) => ({ workspaces: [workspace, ...state.workspaces] }))
        void persist()
        return workspace
      },

      updateWorkspace: (id, patch) => {
        const current = get().workspaces.find((workspace) => workspace.id === id)
        if (!current) return

        const text = cleanText(patch.name ?? current.name, patch.description ?? current.description)
        const next: WorkspaceMeta = {
          ...current,
          ...text,
          color: patch.color ?? current.color,
          icon: patch.icon ?? current.icon,
        }
        // لا نغيّر "آخر تعديل" إذا لم يتغير شيء فعلاً
        const unchanged =
          next.name === current.name &&
          next.description === current.description &&
          next.color === current.color &&
          next.icon === current.icon
        if (unchanged) return

        next.updatedAt = Date.now()
        set((state) => ({
          workspaces: state.workspaces.map((workspace) => (workspace.id === id ? next : workspace)),
        }))
        void persist()
      },

      duplicateWorkspace: async (id) => {
        const source = get().workspaces.find((workspace) => workspace.id === id)
        if (!source) return null

        const name = makeCopyName(
          source.name,
          get().workspaces.map((workspace) => workspace.name),
        )
        const copy = duplicateWorkspaceMeta(source, name, Date.now())

        // ننسخ بيانات اللوحة (العقد والروابط) أولاً؛ إن فشل النسخ لا نترك نسخة ناقصة
        try {
          await adapter.copyCanvas(source.id, copy.id)
        } catch (error) {
          notify('error', describeSaveError(error))
          return null
        }

        set((state) => ({ workspaces: [copy, ...state.workspaces] }))
        void persist()
        return copy
      },

      deleteWorkspace: async (id) => {
        const target = get().workspaces.find((workspace) => workspace.id === id)
        if (!target) return false
        // التثبيت لا معنى له في السلة، فنزيله ونسجل وقت النقل
        const moved: WorkspaceMeta = { ...target, deletedAt: Date.now() }
        delete moved.pinned
        set((state) => ({ workspaces: state.workspaces.filter((workspace) => workspace.id !== id), trashed: [moved, ...state.trashed] }))
        if (await persist()) return true
        // لم تُحفظ القائمة: نعيد المساحة حيث كانت كي لا تعود فجأة بعد إعادة التحميل
        set((state) => ({ workspaces: [target, ...state.workspaces], trashed: state.trashed.filter((workspace) => workspace.id !== id) }))
        return false
      },

      restoreWorkspace: async (id) => {
        const target = get().trashed.find((workspace) => workspace.id === id)
        if (!target) return false
        const restored: WorkspaceMeta = { ...target }
        delete restored.deletedAt
        set((state) => ({ workspaces: [restored, ...state.workspaces], trashed: state.trashed.filter((workspace) => workspace.id !== id) }))
        if (await persist()) return true
        set((state) => ({ workspaces: state.workspaces.filter((workspace) => workspace.id !== id), trashed: [target, ...state.trashed] }))
        return false
      },

      purgeWorkspace: async (id) => {
        if (!get().trashed.some((workspace) => workspace.id === id)) return
        // لقطات المساحة تذهب معها: بلا أصلها لا تُعرض ولا يمكن استرجاعها
        const owned = get().snapshots.filter((snapshot) => snapshot.snapshotOf === id).map((snapshot) => snapshot.id)
        set((state) => ({ trashed: state.trashed.filter((workspace) => workspace.id !== id), snapshots: state.snapshots.filter((snapshot) => snapshot.snapshotOf !== id) }))
        // نحذف بيانات اللوحة فقط بعد نجاح حفظ القائمة الجديدة؛ وإلا قد تعود المساحة فارغة
        const saved = await persist()
        if (!saved) return
        try {
          for (const snapshotId of owned) await adapter.deleteCanvas(snapshotId)
          await adapter.deleteCanvas(id)
        } catch {
          notify('error', t('The workspace was deleted, but some of its data couldn\'t be cleared from browser storage.'))
        }
      },

      emptyTrash: async () => {
        for (const workspace of [...get().trashed]) await get().purgeWorkspace(workspace.id)
      },

      createSnapshot: async (workspaceId, label) => {
        const source = get().workspaces.find((workspace) => workspace.id === workspaceId)
        if (!source) return null
        const now = Date.now()
        const snapshot: WorkspaceMeta = { ...source, id: createId(), name: label.trim().slice(0, NAME_MAX_LENGTH) || source.name, createdAt: now, updatedAt: now, lastOpenedAt: null, snapshotOf: source.id, preview: source.preview.map((rect) => ({ ...rect })) }
        delete snapshot.pinned
        // ننسخ اللوحة أولاً؛ إن فشل النسخ لا تُسجَّل لقطة ناقصة
        try {
          await adapter.copyCanvas(source.id, snapshot.id)
        } catch (error) {
          notify('error', describeSaveError(error))
          return null
        }
        // أقدم اللقطات تُحذف عند تجاوز الحد
        const mine = [snapshot, ...get().snapshots.filter((item) => item.snapshotOf === source.id)].sort((a, b) => b.createdAt - a.createdAt)
        const dropped = mine.slice(MAX_SNAPSHOTS_PER_WORKSPACE).map((item) => item.id)
        set((state) => ({ snapshots: [snapshot, ...state.snapshots].filter((item) => !dropped.includes(item.id)) }))
        if (!(await persist())) {
          set((state) => ({ snapshots: state.snapshots.filter((item) => item.id !== snapshot.id) }))
          try {
            await adapter.deleteCanvas(snapshot.id)
          } catch {
            /* النسخة اليتيمة صغيرة؛ يراها تنظيف التخزين لاحقاً */
          }
          return null
        }
        for (const id of dropped) {
          try {
            await adapter.deleteCanvas(id)
          } catch {
            /* لا يضر بقاء لوحة يتيمة لا تظهر */
          }
        }
        return snapshot
      },

      restoreSnapshot: async (snapshotId, safetyLabel) => {
        const snapshot = get().snapshots.find((item) => item.id === snapshotId)
        const target = snapshot ? get().workspaces.find((workspace) => workspace.id === snapshot.snapshotOf) : undefined
        if (!snapshot || !target) return false
        // الاسترجاع نفسه قابل للتراجع: لقطة أمان من الحالة الحالية أولاً (تفشل = لا نمسّ شيئاً)
        if ((await get().createSnapshot(target.id, safetyLabel)) === null) return false
        try {
          await adapter.copyCanvas(snapshot.id, target.id)
        } catch (error) {
          notify('error', describeSaveError(error))
          return false
        }
        set((state) => ({
          workspaces: state.workspaces.map((workspace) =>
            workspace.id === target.id ? { ...workspace, nodeCount: snapshot.nodeCount, preview: snapshot.preview.map((rect) => ({ ...rect })), updatedAt: Date.now() } : workspace,
          ),
        }))
        void persist()
        return true
      },

      deleteSnapshot: async (snapshotId) => {
        if (!get().snapshots.some((item) => item.id === snapshotId)) return
        set((state) => ({ snapshots: state.snapshots.filter((item) => item.id !== snapshotId) }))
        if (!(await persist())) return
        try {
          await adapter.deleteCanvas(snapshotId)
        } catch {
          /* لوحة يتيمة صغيرة لا تظهر */
        }
      },

      adoptWorkspaces: async (incoming) => {
        const existing = new Set([...get().workspaces, ...get().trashed, ...get().snapshots].map((workspace) => workspace.id))
        const fresh = incoming.filter((workspace) => !existing.has(workspace.id))
        if (fresh.length === 0) return true

        set((state) => ({ workspaces: [...fresh, ...state.workspaces] }))
        if (await persist()) return true

        const added = new Set(fresh.map((workspace) => workspace.id))
        set((state) => ({ workspaces: state.workspaces.filter((workspace) => !added.has(workspace.id)) }))
        return false
      },

      togglePinned: (id) => {
        if (!get().workspaces.some((workspace) => workspace.id === id)) return
        set((state) => ({
          workspaces: state.workspaces.map((workspace) => {
            if (workspace.id !== id) return workspace
            const { pinned, ...rest } = workspace
            return pinned === true ? rest : { ...rest, pinned: true }
          }),
        }))
        void persist()
      },

      markOpened: (id) => {
        const exists = get().workspaces.some((workspace) => workspace.id === id)
        if (!exists) return
        const now = Date.now()
        set((state) => ({
          workspaces: state.workspaces.map((workspace) =>
            workspace.id === id ? { ...workspace, lastOpenedAt: now } : workspace,
          ),
        }))
        void persist()
      },

      recordCanvasSummary: (id, summary, contentChanged) => {
        const current = get().workspaces.find((workspace) => workspace.id === id)
        if (!current) return
        const next: WorkspaceMeta = {
          ...current,
          nodeCount: summary.nodeCount,
          preview: summary.preview,
          updatedAt: contentChanged ? Date.now() : current.updatedAt,
        }
        set((state) => ({ workspaces: state.workspaces.map((workspace) => (workspace.id === id ? next : workspace)) }))
        void persist()
      },

      flushSaves: () => saveQueue,
    }
  })
}

/** نسخة التطبيق الفعلية المربوطة بطبقة التخزين الحقيقية. */
export const useWorkspaceStore = createWorkspaceStore(storage, { persistent: isStoragePersistent })
