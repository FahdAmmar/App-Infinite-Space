import { lazy, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { DatabaseBackup, Network, Plus, SearchX } from 'lucide-react'
import { DotGridBackground } from '@/components/layout/DotGridBackground'
import { Button } from '@/components/ui/Button'
import { LazyOnOpen } from '@/components/ui/LazyOnOpen'
import { Logo } from '@/components/ui/Logo'
import { InboxSort } from '../components/InboxSort'
import { QuickCapture } from '../components/QuickCapture'
import { useDashboardIntake } from '../hooks/useDashboardIntake'
import { LanguageToggle } from '@/components/ui/LanguageToggle'
import { PalettePicker } from '@/components/ui/PalettePicker'
import { ThemeToggle } from '@/components/ui/ThemeToggle'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useNow } from '@/hooks/useNow'
import { useUiStore } from '@/stores/ui-store'
import { useWorkspaceStore } from '@/stores/workspace-store'
import { exportViewerToFile, exportWorkspaceToFile } from '../actions/transfer-actions'
import { BackupReminder } from '../components/BackupReminder'
import { DeleteWorkspaceDialog } from '../components/DeleteWorkspaceDialog'
import { EmptyState } from '../components/EmptyState'
import { CardSearchResults } from '../components/CardSearchResults'
import { RecentList } from '../components/RecentList'
import { useCardSearch } from '../hooks/useCardSearch'
import { SearchField } from '../components/SearchField'
import { SortSelect } from '../components/SortSelect'
import { WorkspaceCard } from '../components/WorkspaceCard'
import { WorkspaceFormDialog } from '../components/WorkspaceFormDialog'
import { BackgroundEffect } from '../effects/BackgroundEffect'
import { EffectsToggle } from '../effects/EffectsToggle'
import { useDashboardEntrance } from '../hooks/useDashboardEntrance'
import { useNewCardEnter } from '../hooks/useNewCardEnter'
import { useStorageWarning } from '../hooks/useStorageWarning'
import type { WorkspaceInput, WorkspaceMeta } from '../types/workspace'
import { filterWorkspaces, selectRecentWorkspaces, sortWorkspaces } from '../utils/query'
import { t, tRich } from '@/i18n'

// نافذتا «البيانات» و«اللقطات» نادرتا الاستعمال: تُحمَّلان عند أول فتح فقط كي لا تثقلا أول تحميل للوحة التحكم (ميزانية الحجم)
const DataDialog = lazy(() => import('../components/data/DataDialog').then((module) => ({ default: module.DataDialog })))
const IdeaMapDialog = lazy(() => import('../components/IdeaMapDialog').then((module) => ({ default: module.IdeaMapDialog })))
const SnapshotsDialog = lazy(() => import('../components/SnapshotsDialog').then((module) => ({ default: module.SnapshotsDialog })))
// تُطلب النافذتان فور فتح لوحة التحكم (حزمتان صغيرتان، بالتوازي مع الرسم الأول): لا تأخير عند أول فتح، وتبقيان خارج أول تحميل
const warmDialogs = () => void Promise.all([import('../components/data/DataDialog'), import('../components/SnapshotsDialog')]).catch(() => undefined)

type FormState = { mode: 'create' } | { mode: 'edit'; id: string } | null

export function DashboardPage() {
  useDocumentTitle(t('InfiniteSpace'))
  const navigate = useNavigate()
  const rootRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const now = useNow()

  const status = useWorkspaceStore((state) => state.status)
  useEffect(() => {
    warmDialogs()
  }, [])
  const { focusCapture } = useDashboardIntake(status === 'ready')
  const workspaces = useWorkspaceStore((state) => state.workspaces)
  const createWorkspace = useWorkspaceStore((state) => state.createWorkspace)
  const updateWorkspace = useWorkspaceStore((state) => state.updateWorkspace)
  const duplicateWorkspace = useWorkspaceStore((state) => state.duplicateWorkspace)
  const togglePinned = useWorkspaceStore((state) => state.togglePinned)
  const deleteWorkspace = useWorkspaceStore((state) => state.deleteWorkspace)
  const restoreWorkspace = useWorkspaceStore((state) => state.restoreWorkspace)

  const sort = useUiStore((state) => state.workspaceSort)
  const setSort = useUiStore((state) => state.setWorkspaceSort)
  const pushToast = useUiStore((state) => state.pushToast)

  const [query, setQuery] = useState('')
  const [formState, setFormState] = useState<FormState>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [snapshotsId, setSnapshotsId] = useState<string | null>(null)
  const [dataOpen, setDataOpen] = useState(false)
  const [mapOpen, setMapOpen] = useState(false)

  useDashboardEntrance(rootRef, status === 'ready')
  useStorageWarning(status === 'ready')

  // الاشتقاقات تُحسب بـ useMemo (وليس داخل selector) لأن selector يعيد مصفوفة جديدة
  // في كل مرة يسبب إعادة رسم لا نهائية مع Zustand 5
  const visible = useMemo(() => sortWorkspaces(filterWorkspaces(workspaces, query), sort), [workspaces, query, sort])
  const recent = useMemo(() => selectRecentWorkspaces(workspaces), [workspaces])

  const { hits: cardHits, searching: searchingCards } = useCardSearch(workspaces, query)
  const visibleIds = useMemo(() => visible.map((w) => w.id), [visible])
  useNewCardEnter(listRef, visibleIds, status === 'ready')

  const editing = formState?.mode === 'edit' ? workspaces.find((w) => w.id === formState.id) : undefined
  const deleting = workspaces.find((w) => w.id === deletingId) ?? null
  const formOpen = formState?.mode === 'create' || editing !== undefined
  const isSearching = query.trim().length > 0
  // الحالة الفارغة تحمل زر إنشاء خاصاً بها، والبحث بلا معنى دون مساحات؛ نخفيهما من الشريط حينها
  const hasWorkspaces = status === 'ready' && workspaces.length > 0

  const handleSubmit = (input: WorkspaceInput) => {
    if (formState?.mode === 'edit') {
      updateWorkspace(formState.id, input)
      setFormState(null)
      return
    }
    const created = createWorkspace(input)
    setFormState(null)
    navigate(`/w/${created.id}`)
  }

  const handleDuplicate = async (workspace: WorkspaceMeta) => {
    const copy = await duplicateWorkspace(workspace.id)
    if (copy) pushToast('success', t('Duplicated as “{name}”.', { name: copy.name }))
  }

  const handleDelete = async (workspace: WorkspaceMeta) => {
    setDeletingId(null)
    const moved = await deleteWorkspace(workspace.id)
    if (!moved) return // فشل الحفظ: المخزن أبلغ المستخدم وأبقى المساحة
    pushToast('success', t('Moved “{name}” to the Trash.', { name: workspace.name }), {
      action: { label: t('Undo'), run: () => void restoreWorkspace(workspace.id) },
    })
  }

  return (
    <div ref={rootRef} className="relative min-h-dvh">
      <DotGridBackground />

      {/* شريط عائم ثابت (مرجع 1 و4): شعار، بحث بشكل حبّة، السمة، وزر إنشاء أبيض بارز */}
      <header className="sticky top-0 z-30 px-3 pt-[calc(0.75rem+var(--safe-top))] pe-[calc(0.75rem+var(--safe-right))] ps-[calc(0.75rem+var(--safe-left))] sm:px-6 sm:pt-[calc(1.25rem+var(--safe-top))] sm:pe-[calc(1.5rem+var(--safe-right))] sm:ps-[calc(1.5rem+var(--safe-left))]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-2.5 rounded-[28px] border border-line bg-surface/80 p-2 ps-4 shadow-pop backdrop-blur-xl">
          <Link to="/" aria-label={t('InfiniteSpace home')} className="rounded-lg">
            <Logo />
          </Link>
          {hasWorkspaces && (
            <SearchField
              value={query}
              onChange={setQuery}
              className="order-last w-full md:order-none md:mx-auto md:w-auto md:max-w-md md:flex-1"
            />
          )}
          <div className="ms-auto flex items-center gap-2">
            <EffectsToggle className="hidden md:inline-flex" />
            {/* خريطة الروابط بين المساحات: لا معنى لها بأقل من مساحتين */}
            {workspaces.length >= 2 && (
              <Button variant="secondary" size="sm" onClick={() => setMapOpen(true)} aria-label={t('Idea map')} className="h-10 px-3 sm:px-4">
                <Network className="size-4" aria-hidden="true" />
                <span className="hidden sm:inline">{t('Idea map')}</span>
              </Button>
            )}
            {/* متاح دائماً (حتى بلا مساحات): الاستيراد من ملف هو طريق استعادة العمل بعد مسح بيانات المتصفح */}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDataOpen(true)}
              aria-label={t('Data & backup')}
              className="h-10 px-3 sm:px-4"
            >
              <DatabaseBackup className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">{t('Data')}</span>
            </Button>
            {/* على الهاتف لا يتسع الرأس لزر إضافي؛ التبديل متاح هناك من نافذة «البيانات» */}
            <div className="hidden sm:block">
              <LanguageToggle />
            </div>
            <ThemeToggle />
            {/* مثل زر اللغة: يختفي على الهاتف (يتجاوز العنقود عرض الشاشة بزر إضافي) ويبقى متاحاً من قسم «ألوان السمة» في نافذة «البيانات» */}
            <div className="hidden sm:block">
              <PalettePicker />
            </div>
            {hasWorkspaces && (
              <Button variant="primary" size="sm" onClick={() => setFormState({ mode: 'create' })} className="h-10">
                <Plus className="size-4" aria-hidden="true" />
                {t('Create workspace')}
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="relative mx-auto max-w-6xl space-y-9 px-5 pt-10 pb-[calc(5rem+var(--safe-bottom))] sm:px-8 sm:pt-14">
        {/* مؤثر زخرفي اختياري خلف العنوان: يُخفى على الشاشات الصغيرة (بطارية وأداء) ولا يستقبل المؤشر */}
        <BackgroundEffect className="absolute top-0 end-0 -z-10 hidden h-[300px] w-[min(46vw,520px)] opacity-80 md:block" />
        <section aria-labelledby="page-heading" data-reveal="hero" className="max-w-2xl">
          <h1
            id="page-heading"
            className="font-display text-[clamp(2rem,4.6vw,3.1rem)] leading-[1.04] font-bold tracking-[-0.03em]"
          >
            {t('Your workspaces')}
          </h1>
          <p className="mt-3 max-w-xl leading-relaxed text-muted">
            {t('Each workspace is an unlimited canvas for notes, images, links, and the connections between them.')}
          </p>
        </section>

        {status !== 'loading' && <QuickCapture focusRequest={focusCapture} />}
        {status !== 'loading' && <InboxSort />}

        {status === 'loading' ? (
          <div role="status" aria-busy="true" className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <span className="sr-only">{t('Loading your workspaces…')}</span>
            {[0, 1, 2].map((key) => (
              <div key={key} aria-hidden="true" className="h-72 animate-pulse rounded-[22px] border border-line bg-surface" />
            ))}
          </div>
        ) : workspaces.length === 0 ? (
          <div data-reveal="card">
            <EmptyState onCreate={() => setFormState({ mode: 'create' })} />
          </div>
        ) : (
          <>
            <BackupReminder workspaces={workspaces} now={now} onOpenBackup={() => setDataOpen(true)} />
            {/* حين تظهر كل المساحات في «الأحدث» يكرر الصف القائمة التي تحته فلا نعرضه */}
            {!isSearching && workspaces.length > recent.length && <RecentList workspaces={recent} now={now} />}

            <section aria-labelledby="all-heading" className="space-y-5">
              <div data-reveal="hero" className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
                <h2 id="all-heading" className="font-display text-xl font-semibold tracking-tight">
                  {isSearching ? t('Search results') : t('All workspaces')}
                  <span className="ms-2.5 font-mono text-sm font-normal text-muted">
                    {isSearching ? t('{shown} of {total}', { shown: visible.length, total: workspaces.length }) : workspaces.length}
                  </span>
                </h2>
                <SortSelect value={sort} onChange={setSort} />
              </div>

              {visible.length === 0 ? (
                <div className="mx-auto flex max-w-md flex-col items-center gap-3 rounded-[24px] border border-dashed border-line px-6 py-14 text-center">
                  <SearchX className="size-8 text-muted" aria-hidden="true" />
                  <p className="font-medium">{tRich('No workspaces match “{query}”', { query: <bdi>{query.trim()}</bdi> })}</p>
                  <p className="text-sm text-muted">{t('Check the spelling, or search for a word from the description.')}</p>
                  <Button variant="secondary" size="sm" onClick={() => setQuery('')}>
                    {t('Clear search')}
                  </Button>
                </div>
              ) : (
                <ul ref={listRef} className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {visible.map((workspace) => (
                    <li key={workspace.id} data-reveal="card" data-workspace-id={workspace.id}>
                      <WorkspaceCard
                        workspace={workspace}
                        now={now}
                        onEdit={(w) => setFormState({ mode: 'edit', id: w.id })}
                        onDuplicate={(w) => void handleDuplicate(w)}
                        onTogglePin={(w) => togglePinned(w.id)}
                        onExport={(w) => void exportWorkspaceToFile(w)}
                        onExportViewer={(w) => void exportViewerToFile(w)}
                        onSnapshots={(w) => setSnapshotsId(w.id)}
                        onDelete={(w) => setDeletingId(w.id)}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {isSearching && <CardSearchResults hits={cardHits} searching={searchingCards} query={query} />}
          </>
        )}
      </main>

      <WorkspaceFormDialog
        open={formOpen}
        mode={formState?.mode ?? 'create'}
        workspace={editing}
        onClose={() => setFormState(null)}
        onSubmit={handleSubmit}
      />
      <LazyOnOpen open={dataOpen}>
        <DataDialog open={dataOpen} onClose={() => setDataOpen(false)} />
      </LazyOnOpen>
      <LazyOnOpen open={mapOpen}>
        <IdeaMapDialog open={mapOpen} workspaces={workspaces} onClose={() => setMapOpen(false)} />
      </LazyOnOpen>
      <LazyOnOpen open={snapshotsId !== null}>
        <SnapshotsDialog workspace={workspaces.find((workspace) => workspace.id === snapshotsId) ?? null} onClose={() => setSnapshotsId(null)} />
      </LazyOnOpen>
      <DeleteWorkspaceDialog
        workspace={deleting}
        onCancel={() => setDeletingId(null)}
        onConfirm={(workspace) => void handleDelete(workspace)}
      />
    </div>
  )
}
