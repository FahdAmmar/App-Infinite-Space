import { useReactFlow } from '@xyflow/react'
import { useCallback, useMemo } from 'react'
import { useNavigate } from 'react-router'
import { selectSelectedIds } from '@/stores/canvas-selectors'
import { LIMIT_REACHED } from '@/stores/canvas-store'
import { useCanvasStore, useCanvasStoreApi } from '@/stores/canvas-store-context'
import { useUiStore } from '@/stores/ui-store'
import { PALETTES } from '@/lib/palette'
import { paletteLabel } from '@/components/ui/palette-label'
import { exportViewerToFile } from '@/features/workspaces/actions/transfer-actions'
import { usePersistence } from '../persistence/persistence-context'
import { useSnippetStore } from '@/stores/snippet-store'
import { useSavedSearchStore } from '@/stores/saved-search-store'
import { useWorkspaceStore } from '@/stores/workspace-store'
import { createId } from '@/lib/id'
import { downloadBlob } from '@/lib/download'
import type { CanvasEdge } from '../types/edges'
import { layoutColumnsByStatus, layoutRadial, layoutTree, resolveOverlaps } from '../utils/arrange'
import { setHeldClipboard } from '../utils/clipboard'
import { planTagGroups } from '../utils/tag-groups'
import { createSnippet, snippetToClipboard, type Snippet } from '../utils/snippets'
import { useCanvasCommands } from '../hooks/useCanvasCommands'
import type { CanvasNode } from '../types/nodes'
import { criticalPath } from '../utils/dependencies'
import { addDays, formatDateLong, todayKey } from '../utils/due-dates'
import { filterCommands } from '../utils/command-search'
import { parseNaturalDate } from '../utils/natural-date'
import { buildOutlineMarkdown, outlineFileName } from '../utils/outline-export'
import { orderSlides } from '../utils/presentation'
import { withArabicKeywords } from '../utils/command-keywords-ar'
import { snapshotLabel } from '../utils/snapshot-label'
import { groupCollapseStats } from '../utils/group-collapse-stats'
import { jumpToViewpoint } from '../utils/viewpoints'
import { collectTags } from '../utils/tag-filter'
import { CommandPaletteView, type PaletteItem } from './CommandPaletteView'
import { t, tn } from '@/i18n'

const EMPTY_NODES: readonly CanvasNode[] = []

/**
 * لوحة الأوامر (Ctrl/⌘+K): كل ما يمكن فعله من الأزرار والاختصارات في مكان واحد قابل للبحث، وقفز إلى مساحة أخرى.
 * لا منطق جديداً هنا: كل أمر يستدعي الدالة نفسها التي يستدعيها زره أو اختصاره، فلا يختلف سلوكه.
 * تُركّب داخل ReactFlowProvider و CanvasStoreProvider لأن الأوامر تحتاج كليهما.
 */
const REASONS = {
  'nothing-selected': t('Select some cards first.'),
  'only-images': t('Image cards can’t be saved in a snippet. Select some notes, text or links too.'),
  'too-large': t('That selection is too large for a snippet.'),
} as const

function saveSnippet(nodes: readonly CanvasNode[], edges: readonly CanvasEdge[]): void {
  const toast = useUiStore.getState().pushToast
  const result = createSnippet(nodes, edges, createId(), Date.now())
  if (!result.ok) return toast('error', REASONS[result.reason])
  if (!useSnippetStore.getState().addSnippet(result.snippet)) return toast('error', t('You have reached the snippet limit. Delete one from the command palette first.'))
  const skipped = result.skippedImages > 0 ? ` ${tn(result.skippedImages, '1 image card was left out.', '{count} image cards were left out.')}` : ''
  toast('success', `${t('Saved snippet “{name}”. Find it in the command palette.', { name: result.snippet.name })}${skipped}`)
}

/** مجموعة لكل وسم: على المحدد إن وُجد، وإلا على كل اللوحة. دالة على مستوى الملف لأن الوقت يُقرأ عند التنفيذ لا أثناء الرسم. */
function groupByTag(api: ReturnType<typeof useCanvasStoreApi>, fitAll: () => void): void {
  const toast = useUiStore.getState().pushToast
  const { nodes, applyTagGroups } = api.getState()
  const picked = nodes.filter((node) => node.selected && node.type !== 'group').map((node) => node.id)
  const plan = planTagGroups(nodes, picked.length > 0 ? new Set(picked) : null, Date.now())
  if (!plan) return toast('info', t('No cards with tags to group. Add a tag to some cards first.'))
  if (!applyTagGroups(plan)) return toast('error', LIMIT_REACHED)
  toast('success', tn(plan.groups.length, 'Made 1 group from your tags.', 'Made {count} groups from your tags.'))
  window.setTimeout(fitAll, 0)
}

/** يضع المقتطف في الحافظة الداخلية ثم يلصقه: يحصل على المعرّفات الجديدة والإزاحة نفسها كأي لصق، ويمكن لصقه ثانية بـ Ctrl/⌘+V. */
function insertSnippet(snippet: Snippet, paste: () => boolean): void {
  const clip = snippetToClipboard(snippet, Date.now())
  if (clip === null) return useUiStore.getState().pushToast('error', t('That snippet is empty or damaged.'))
  setHeldClipboard(clip)
  paste()
}

export function CommandPalette({ workspaceId }: { workspaceId: string }) {
  const api = useCanvasStoreApi()
  const flow = useReactFlow()
  const navigate = useNavigate()
  const commands = useCanvasCommands()
  const open = useCanvasStore((state) => state.paletteOpen)
  const hasSelection = useCanvasStore((state) => selectSelectedIds(state).length > 0)
  const minimapVisible = useCanvasStore((state) => state.minimapVisible)
  const tagFilter = useCanvasStore((state) => state.tagFilter)
  const focusId = useCanvasStore((state) => state.focusId)
  const canGoBack = useCanvasStore((state) => state.nav.back.length > 0)
  const canGoForward = useCanvasStore((state) => state.nav.forward.length > 0)
  // أمر التركيز يخص بطاقة واحدة غير مجموعة محددة
  const focusTargetId = useCanvasStore((state) => {
    const ids = selectSelectedIds(state)
    const only = ids.length === 1 ? state.nodes.find((node) => node.id === ids[0]) : undefined
    return only && only.type !== 'group' ? only.id : null
  })
  // الوسوم لا تُحسب إلا والحوار مفتوح: القائمة تُبنى عند كل تغيّر في اللوحة، ومسح كل البطاقات مكلف على لوحة كبيرة
  const nodesWhileOpen = useCanvasStore((state) => (state.paletteOpen ? state.nodes : EMPTY_NODES))
  const tags = useMemo(() => collectTags(nodesWhileOpen), [nodesWhileOpen])
  const groupStats = useMemo(() => groupCollapseStats(nodesWhileOpen), [nodesWhileOpen])
  const viewpoints = useCanvasStore((state) => state.viewpoints)
  const theme = useUiStore((state) => state.theme)
  const themeMode = useUiStore((state) => state.themeMode)
  const palette = useUiStore((state) => state.palette)
  const highContrast = useUiStore((state) => state.highContrast)
  const snapToGrid = useUiStore((state) => state.snapToGrid)
  const showLinkEdges = useUiStore((state) => state.showLinkEdges)
  const compressImages = useUiStore((state) => state.compressImages)
  const workspaces = useWorkspaceStore((state) => state.workspaces)
  const { flush } = usePersistence()
  const snippets = useSnippetStore((state) => state.snippets)
  const savedSearches = useSavedSearchStore((state) => state.searches)

  const items = useMemo<PaletteItem[]>(() => {
    const state = () => api.getState()
    const ui = () => useUiStore.getState()
    const arrangeSelection = (mode: 'tree' | 'radial' | 'columns') => {
      const { nodes, edges, moveNodes } = state()
      const selected = nodes.filter((node) => node.selected)
      const placements =
        mode === 'tree' ? layoutTree(selected, nodes, edges) : mode === 'radial' ? layoutRadial(selected, nodes, edges) : layoutColumnsByStatus(selected, nodes)
      if (placements.length > 0) moveNodes(placements)
      else ui().pushToast('info', selected.filter((node) => node.type !== 'group').length < 2 ? t('Select at least two cards to arrange.') : t('The cards are already arranged.'))
    }
    const selectedIds = () => state().nodes.filter((node) => node.selected).map((node) => node.id)
    /** يفصل المتراكب في المحدد، أو في كل البطاقات إن لم يُحدَّد شيء */
    const separateOverlaps = () => {
      const { nodes, moveNodes } = state()
      const picked = nodes.filter((node) => node.selected)
      const placements = resolveOverlaps(picked.length > 0 ? picked : nodes, nodes)
      if (placements.length > 0) moveNodes(placements)
      else ui().pushToast('info', t('No cards are overlapping.'))
    }
    const insight = (kind: 'next' | 'calendar' | 'replay') => () => void import('./insight-commands').then((module) => module.runInsight(kind, api, flow))
    const setDue = (offsetDays: number | null) => state().setNodesDueDate(selectedIds(), offsetDays === null ? null : addDays(todayKey(), offsetDays))
    const toggleCriticalPath = () => {
      const { nodes, edges, criticalPathOn, setCriticalPathOn } = state()
      if (!criticalPathOn && criticalPath(nodes, edges).nodeIds.length === 0) {
        ui().pushToast('info', t('No dependency chain yet. Select a connection and choose Blocks to make one.'))
        return
      }
      setCriticalPathOn(!criticalPathOn)
    }
    const workspaceName = () => workspaces.find((workspace) => workspace.id === workspaceId)?.name ?? ''
    const outlineText = () => buildOutlineMarkdown(workspaceName(), state().nodes, state().edges)
    const copyOutline = () => {
      if (state().nodes.length === 0) return ui().pushToast('info', t('The canvas is empty.'))
      const text = outlineText()
      // الحافظة قد تُرفض (سياق غير آمن أو إذن): نُبلغ المستخدم ونقترح التنزيل بدل الصمت
      const write = navigator.clipboard?.writeText(text)
      if (!write) return ui().pushToast('error', t('Copying is not available here. Use the download command instead.'))
      write.then(
        () => ui().pushToast('success', t('Copied the canvas as a Markdown outline.')),
        () => ui().pushToast('error', t('The browser blocked copying. Use the download command instead.')),
      )
    }
    const downloadOutline = () => {
      if (state().nodes.length === 0) return ui().pushToast('info', t('The canvas is empty.'))
      downloadBlob(new Blob([outlineText()], { type: 'text/markdown;charset=utf-8' }), outlineFileName(workspaceName()))
    }
    // الحزمة الثقيلة نسبياً (مُنشئ SVG وخوارزميات الوصلات) تُحمَّل عند أول تصدير فقط
    const downloadImage = (format: 'svg' | 'png') => {
      if (state().nodes.length === 0) return ui().pushToast('info', t('The canvas is empty.'))
      void import('../utils/canvas-export')
        .then(({ exportCanvasImage }) => exportCanvasImage(format, { workspaceName: workspaceName(), nodes: state().nodes, edges: state().edges }))
        .then(({ blob, fileName }) => downloadBlob(blob, fileName))
        .catch(() => ui().pushToast('error', t('The canvas image couldn\'t be created.')))
    }
    // عرض الشرائح كصفحة HTML مستقلة (ترتيب العرض + ملاحظات المتحدث)؛ كسول مثل تصدير الصور
    const downloadDeck = () => {
      if (orderSlides(state().nodes).length === 0) return ui().pushToast('info', t('Add a group first: each group becomes one slide.'))
      void import('../utils/canvas-export')
        .then(({ exportSlideDeck }) => exportSlideDeck({ workspaceName: workspaceName(), nodes: state().nodes, edges: state().edges }))
        .then(({ blob, fileName }) => downloadBlob(blob, fileName))
        .catch(() => ui().pushToast('error', t('The slide deck couldn\'t be created.')))
    }
    const addByKeyboard = (kind: 'child' | 'sibling') => {
      const selected = state().nodes.filter((node) => node.selected)
      const anchor = selected.length === 1 ? selected[0] : undefined
      if (!anchor) return ui().pushToast('info', t('Select one card first.'))
      commands.addByKeyboard(kind, anchor.id)
    }
    const list: PaletteItem[] = [
      { id: 'add-sticky', title: t('Add sticky note'), group: t('Create'), hint: 'N', keywords: ['card', 'new'], run: () => commands.addNodeAtPointer('sticky') },
      { id: 'add-text', title: t('Add text card'), group: t('Create'), hint: 'T', keywords: ['card', 'new', 'writing'], run: () => commands.addNodeAtPointer('text') },
      { id: 'add-link', title: t('Add link card'), group: t('Create'), hint: 'L', keywords: ['url', 'web', 'address'], run: () => commands.addNodeAtPointer('link') },
      { id: 'add-checklist', title: t('Add checklist'), group: t('Create'), hint: 'K', keywords: ['todo', 'tasks', 'list', 'checkbox'], run: () => commands.addNodeAtPointer('checklist') },
      { id: 'add-video', title: t('Add YouTube video card'), group: t('Create'), hint: 'Y', keywords: ['youtube', 'movie', 'embed', 'clip'], run: () => commands.addNodeAtPointer('video') },
      { id: 'add-shape', title: t('Add shape'), group: t('Create'), hint: 'S', keywords: ['rectangle', 'ellipse', 'circle', 'diamond', 'box'], run: () => commands.addNodeAtPointer('shape') },
      { id: 'add-child', title: t('Add a connected card to the right'), group: t('Create'), hint: 'Alt + Enter', keywords: ['child', 'branch', 'mind map', 'connect', 'next'], run: () => addByKeyboard('child') },
      { id: 'add-sibling', title: t('Add a card below, linked to the same parent'), group: t('Create'), hint: 'Alt + Shift + Enter', keywords: ['sibling', 'branch', 'mind map', 'same level'], run: () => addByKeyboard('sibling') },
      { id: 'add-image', title: t('Add image…'), group: t('Create'), keywords: ['picture', 'photo', 'upload'], run: () => void commands.pickAndAddImages('center') },
      { id: 'add-group', title: t('Add group'), group: t('Create'), keywords: ['frame', 'container', 'section'], run: () => commands.addNodeAtPointer('group') },
      { id: 'undo', title: t('Undo'), group: t('Edit'), hint: 'Ctrl/⌘ Z', run: () => state().undo() },
      { id: 'redo', title: t('Redo'), group: t('Edit'), hint: 'Ctrl/⌘ ⇧ Z', run: () => state().redo() },
      { id: 'select-all', title: t('Select all'), group: t('Edit'), hint: 'Ctrl/⌘ A', run: () => state().selectAll() },
    ]
    if (hasSelection) {
      list.push(
        { id: 'duplicate', title: t('Duplicate selection'), group: t('Edit'), hint: 'Ctrl/⌘ D', keywords: ['copy', 'clone'], run: commands.duplicateSelection },
        { id: 'move-selection', title: t('Move selection to another workspace…'), group: t('Edit'), keywords: ['send', 'transfer', 'inbox', 'sort', 'relocate'], run: () => state().setMoveOpen(true) },
        { id: 'delete', title: t('Delete selection'), group: t('Edit'), hint: 'Del', keywords: ['remove'], run: commands.deleteSelection },
        { id: 'arrange-tree', title: t('Arrange selection as a tree'), group: t('Edit'), keywords: ['mind map', 'layout', 'hierarchy', 'connections'], run: () => arrangeSelection('tree') },
        { id: 'arrange-radial', title: t('Arrange selection as a radial mind map'), group: t('Edit'), keywords: ['circle', 'layout', 'hierarchy', 'connections', 'orbit'], run: () => arrangeSelection('radial') },
        { id: 'arrange-columns', title: t('Arrange selection in columns by status'), group: t('Edit'), keywords: ['kanban', 'board', 'layout', 'done', 'todo'], run: () => arrangeSelection('columns') },
        { id: 'status-done', title: t('Mark selection as done'), group: t('Edit'), keywords: ['complete', 'finished', 'check', 'status'], run: () => state().setNodesStatus(selectedIds(), 'done') },
        { id: 'status-doing', title: t('Mark selection as in progress'), group: t('Edit'), keywords: ['working', 'status', 'doing'], run: () => state().setNodesStatus(selectedIds(), 'doing') },
        { id: 'due-today', title: t('Due today'), group: t('Edit'), keywords: ['deadline', 'date', 'schedule', 'due'], run: () => setDue(0) },
        { id: 'due-tomorrow', title: t('Due tomorrow'), group: t('Edit'), keywords: ['deadline', 'date', 'schedule', 'due'], run: () => setDue(1) },
        { id: 'due-next-week', title: t('Due in one week'), group: t('Edit'), keywords: ['deadline', 'date', 'schedule', 'due', 'next week'], run: () => setDue(7) },
        { id: 'due-clear', title: t('Clear due date'), group: t('Edit'), keywords: ['deadline', 'date', 'remove', 'due'], run: () => setDue(null) },
        { id: 'status-none', title: t('Clear status of selection'), group: t('Edit'), keywords: ['reset', 'status'], run: () => state().setNodesStatus(selectedIds(), 'none') },
        { id: 'lock', title: t('Lock selection'), group: t('Edit'), keywords: ['freeze', 'pin', 'protect'], run: () => state().setNodesLocked(selectedIds(), true) },
        { id: 'unlock', title: t('Unlock selection'), group: t('Edit'), keywords: ['unfreeze', 'unpin'], run: () => state().setNodesLocked(selectedIds(), false) },
        { id: 'zoom-selection', title: t('Zoom to selection'), group: t('View'), hint: '⇧ 2', keywords: ['focus', 'center'], run: commands.centerOnSelection },
      )
    }
    if (focusTargetId !== null && focusId !== focusTargetId) {
      list.push({ id: 'focus-branch', title: t('Focus on this card’s branch'), group: t('Filter'), hint: 'F', keywords: ['connected', 'upstream', 'downstream', 'isolate', 'path'], run: () => state().setFocusId(focusTargetId) })
    }
    if (canGoBack) list.push({ id: 'nav-back', title: t('Go back to the previous place'), group: t('View'), hint: 'Alt + ←', keywords: ['return', 'previous', 'history', 'jump'], run: () => commands.goBack() })
    if (canGoForward) list.push({ id: 'nav-forward', title: t('Go forward again'), group: t('View'), hint: 'Alt + →', keywords: ['next', 'history', 'jump'], run: () => commands.goForward() })
    if (focusId !== null) {
      list.push({ id: 'focus-clear', title: t('Clear focus (show all cards)'), group: t('Filter'), hint: 'Esc', keywords: ['branch', 'reset'], run: () => state().setFocusId(null) })
    }
    if (tagFilter !== null) {
      list.push({ id: 'tag-clear', title: t('Show all cards (clear the tag filter)'), group: t('Filter'), hint: 'Esc', keywords: ['tag', 'reset'], run: () => state().setTagFilter(null) })
    }
    if (groupStats.selectedOpen.length > 0) {
      list.push({ id: 'collapse-selected-groups', title: tn(groupStats.selectedOpen.length, 'Collapse the selected group', 'Collapse the selected groups'), group: t('Edit'), keywords: ['fold', 'hide', 'close', 'group'], run: () => state().setGroupsCollapsed(groupStats.selectedOpen, true) })
    }
    if (groupStats.selectedCollapsed.length > 0) {
      list.push({ id: 'expand-selected-groups', title: tn(groupStats.selectedCollapsed.length, 'Expand the selected group', 'Expand the selected groups'), group: t('Edit'), keywords: ['unfold', 'show', 'open', 'group'], run: () => state().setGroupsCollapsed(groupStats.selectedCollapsed, false) })
    }
    if (groupStats.groups > groupStats.collapsed) {
      list.push({ id: 'collapse-all-groups', title: t('Collapse all groups'), group: t('View'), keywords: ['fold', 'hide', 'tidy', 'overview', 'group'], run: () => state().setAllGroupsCollapsed(true) })
    }
    if (groupStats.collapsed > 0) {
      list.push({ id: 'expand-all-groups', title: t('Expand all groups'), group: t('View'), keywords: ['unfold', 'show', 'open', 'group'], run: () => state().setAllGroupsCollapsed(false) })
    }
    list.push({ id: 'saved-views', title: t('Saved views…'), group: t('View'), keywords: ['viewpoint', 'bookmark', 'camera', 'position', 'place', 'save view'], run: () => state().setViewpointsOpen(true) })
    for (const view of viewpoints) {
      list.push({ id: `view-${view.id}`, title: t('Go to view: {name}', { name: view.name !== '' ? view.name : t('Unnamed view') }), group: t('View'), keywords: ['viewpoint', 'bookmark', 'jump', 'saved view'], run: () => jumpToViewpoint(flow, api, view) })
    }
    list.push({ id: 'manage-tags', title: t('Manage tags…'), group: t('Filter'), keywords: ['tag', 'rename', 'merge', 'delete', 'label', 'labels'], run: () => state().setTagsOpen(true) })
    for (const { tag, count } of tags) {
      list.push({
        id: `tag-${tag.toLowerCase()}`,
        title: t('Show only #{tag} ({cards})', { tag, cards: tn(count, '1 card', '{count} cards') }),
        group: t('Filter'),
        keywords: ['tag', 'filter', 'label'],
        run: () => state().setTagFilter(tag),
      })
    }
    list.push(
      {
        id: 'snapshot',
        title: t('Save a snapshot of this workspace'),
        group: t('File'),
        keywords: ['restore point', 'backup', 'version', 'checkpoint', 'save point'],
        run: () =>
          // نُفرغ الحفظ المؤجل أولاً كي تشمل اللقطة آخر تعديل، ثم نحفظ نسخة كاملة من اللوحة المحفوظة
          void flush().then(async () => {
            const snapshot = await useWorkspaceStore.getState().createSnapshot(workspaceId, snapshotLabel())
            if (snapshot) useUiStore.getState().pushToast('success', t('Snapshot saved. Restore it from the workspace menu on the dashboard.'))
          }),
      },
      {
        id: 'what-next',
        title: t('What should I do now?'),
        group: t('View'),
        keywords: ['next', 'focus', 'today', 'priority', 'ماذا أعمل', 'التالي'],
        run: insight('next'),
      },
      {
        id: 'export-calendar',
        title: t('Export due dates to a calendar (.ics)'),
        group: t('View'),
        keywords: ['ics', 'calendar', 'reminder', 'تقويم', 'تذكير'],
        run: insight('calendar'),
      },
      { id: 'argument-balance', title: t('Argument balance: what supports and opposes each idea'), group: t('View'), keywords: ['supports', 'contradicts', 'evidence', 'objection', 'ميزان', 'حجج'], run: () => state().setReviewOpen(true) },
      {
        id: 'replay-growth',
        title: t('Replay how this canvas grew'),
        group: t('View'),
        keywords: ['replay', 'timeline', 'history', 'growth', 'نمو', 'إعادة'],
        run: insight('replay'),
      },
      { id: 'review', title: t('Review ideas: forgotten and unconnected cards'), group: t('View'), keywords: ['stale', 'old', 'orphan', 'resurface', 'revisit', 'random', 'remind'], run: () => state().setReviewOpen(true) },
      { id: 'weekly-review', title: t('Start the weekly review (step by step)'), group: t('View'), keywords: ['routine', 'habit', 'overdue', 'forgotten', 'inbox', 'summary', 'week'], run: () => state().openWeeklyReview() },
      { id: 'present', title: t('Start presentation (each group is a slide)'), group: t('View'), hint: 'P', keywords: ['slides', 'present', 'show', 'talk', 'deck'], run: commands.startPresentation },
      {
        id: 'export-viewer',
        title: t('Save a read-only copy as an HTML page'),
        group: t('File'),
        keywords: ['export', 'share', 'download', 'html', 'archive', 'viewer'],
        run: () => {
          const current = workspaces.find((workspace) => workspace.id === workspaceId)
          if (!current) return
          // نكتب آخر تعديل أولاً: التصدير يقرأ من التخزين لا من الذاكرة
          void flush().then(() => exportViewerToFile(current))
        },
      },
      { id: 'export-deck', title: t('Download slides as an HTML deck'), group: t('File'), keywords: ['export', 'presentation', 'slideshow', 'html', 'share', 'deck', 'present'], run: downloadDeck },
      { id: 'slide-order', title: t('Arrange slide order…'), group: t('View'), keywords: ['slides', 'presentation', 'reorder', 'sequence', 'deck', 'order'], run: () => state().setSlidesOpen(true) },
      { id: 'history', title: t('Show undo history'), group: t('View'), keywords: ['undo', 'redo', 'steps', 'changes', 'revert', 'back'], run: () => state().setHistoryOpen(!state().historyOpen) },
      { id: 'timeline', title: t('Show timeline of due dates'), group: t('View'), keywords: ['calendar', 'schedule', 'deadline', 'weeks', 'gantt', 'agenda'], run: () => state().setTimelineOpen(!state().timelineOpen) },
      { id: 'critical-path', title: t('Highlight the critical path of dependencies'), group: t('View'), keywords: ['blocks', 'depends', 'chain', 'bottleneck', 'dependency'], run: toggleCriticalPath },
      { id: 'overview', title: t('Show project overview (progress, status, loose cards)'), group: t('View'), keywords: ['stats', 'summary', 'progress', 'dashboard', 'percent', 'status'], run: () => state().setOverviewOpen(!state().overviewOpen) },
      { id: 'group-by-tag', title: t('Group cards by tag (one group per tag)'), group: t('Edit'), keywords: ['arrange', 'organize', 'sort', 'cluster', 'label', 'labels', 'layout'], run: () => groupByTag(api, commands.fitAll) },
      { id: 'separate-overlaps', title: t('Separate overlapping cards (selection, or all cards)'), group: t('Edit'), keywords: ['tidy', 'spread', 'collision', 'layout', 'clean up'], run: separateOverlaps },
      { id: 'copy-outline', title: t('Copy the canvas as a Markdown outline'), group: t('File'), keywords: ['export', 'text', 'list', 'clipboard', 'notes'], run: copyOutline },
      { id: 'download-png', title: t('Download the canvas as an image (PNG)'), group: t('File'), keywords: ['export', 'picture', 'image', 'screenshot', 'png'], run: () => downloadImage('png') },
      { id: 'download-svg', title: t('Download the canvas as a vector image (SVG)'), group: t('File'), keywords: ['export', 'picture', 'image', 'vector', 'svg'], run: () => downloadImage('svg') },
      { id: 'download-outline', title: t('Download the canvas as a Markdown outline (.md)'), group: t('File'), keywords: ['export', 'text', 'list', 'file', 'notes'], run: downloadOutline },
      { id: 'outline', title: t('Show outline (list of groups and cards)'), group: t('View'), hint: 'O', keywords: ['navigator', 'list', 'jump', 'tree', 'screen reader', 'accessible'], run: () => state().setOutlineOpen(!state().outlineOpen) },
      { id: 'find', title: t('Find on canvas'), group: t('Search'), hint: 'Ctrl/⌘ F', keywords: ['search', 'tag'], run: () => state().setFindOpen(true) },
      { id: 'fit', title: t('Fit all content'), group: t('View'), hint: '⇧ 1', keywords: ['overview', 'zoom'], run: commands.fitAll },
      { id: 'zoom-reset', title: t('Reset zoom to 100%'), group: t('View'), run: commands.resetZoom },
      { id: 'zoom-in', title: t('Zoom in'), group: t('View'), hint: '+', run: commands.zoomIn },
      { id: 'zoom-out', title: t('Zoom out'), group: t('View'), hint: '−', run: commands.zoomOut },
      { id: 'minimap', title: minimapVisible ? t('Hide minimap') : t('Show minimap'), group: t('View'), keywords: ['map', 'overview'], run: () => state().toggleMinimap() },
      { id: 'link-lines', title: showLinkEdges ? t('Hide link lines') : t('Show link lines'), group: t('View'), keywords: ['links', 'wiki', 'lines', 'graph', 'connections'], run: () => ui().setShowLinkEdges(!showLinkEdges) },
      { id: 'snap', title: snapToGrid ? t('Turn off snap to grid') : t('Turn on snap to grid'), group: t('View'), keywords: ['align', 'dots'], run: () => ui().setSnapToGrid(!snapToGrid) },
      { id: 'theme', title: theme === 'dark' ? t('Switch to light theme') : t('Switch to dark theme'), group: t('View'), keywords: ['mode', 'appearance', 'dark', 'light'], run: () => ui().toggleTheme() },
      { id: 'theme-system', title: themeMode === 'system' ? t('Following the system appearance (switch the theme to stop)') : t('Follow the system appearance'), group: t('View'), keywords: ['theme', 'auto', 'automatic', 'dark', 'light', 'os'], run: () => ui().setThemeMode('system') },
      // لوحات الألوان: على الهاتف لا يتسع الشريط العلوي لزر المنتقي، فهذه الأوامر طريقه هناك. تُستثنى الحالية لأن اختيارها بلا أثر.
      // العنوان «Color palette» لا «Theme color» عمداً: البحث بكلمة theme يجب أن يبقى أول نتائجه أمر تبديل الفاتح/الداكن
      ...PALETTES.filter((id) => id !== palette).map((id) => ({
        id: `palette-${id}`,
        title: t('Color palette: {name}', { name: paletteLabel(id) }),
        group: t('View'),
        keywords: ['theme', 'color', 'colour', 'palette', 'accent', 'appearance', id],
        run: () => ui().setPalette(id),
      })),
      { id: 'contrast', title: highContrast ? t('Turn off high contrast') : t('Turn on high contrast'), group: t('View'), keywords: ['accessibility', 'readable', 'appearance', 'borders'], run: () => ui().setHighContrast(!highContrast) },
      {
        id: 'compress-images',
        title: compressImages ? t('Keep original quality for new images') : t('Compress new images to save space'),
        group: t('Settings'),
        keywords: ['picture', 'photo', 'webp', 'size', 'storage', 'export'],
        run: () => ui().setCompressImages(!compressImages),
      },
      { id: 'shortcuts', title: t('Show keyboard shortcuts'), group: t('Help'), hint: '?', keywords: ['keys', 'help'], run: () => state().setShortcutsOpen(true) },
      { id: 'all-workspaces', title: t('Go to all workspaces'), group: t('Go'), keywords: ['dashboard', 'home', 'back'], run: () => navigate('/') },
    )
    // مقتطفات شخصية: حفظ التحديد، ثم إدراج كل مقتطف أو حذفه (الاسم من أول بطاقة؛ الحذف وإعادة الحفظ بديل إعادة التسمية)
    if (hasSelection) {
      list.push({
        id: 'save-snippet',
        title: t('Save selection as a snippet'),
        group: t('Snippets'),
        keywords: ['template', 'reuse', 'library', 'save', 'copy'],
        run: () => saveSnippet(api.getState().nodes, api.getState().edges),
      })
    }
    for (const snippet of snippets) {
      list.push({ id: `snippet-insert-${snippet.id}`, title: t('Insert snippet: {name}', { name: snippet.name }), group: t('Snippets'), keywords: ['paste', 'template'], run: () => insertSnippet(snippet, commands.pasteClipboard) })
      list.push({ id: `snippet-delete-${snippet.id}`, title: t('Delete snippet: {name}', { name: snippet.name }), group: t('Snippets'), keywords: ['remove'], run: () => useSnippetStore.getState().removeSnippet(snippet.id) })
    }
    // عمليات البحث المحفوظة: تشغيل (يفتح شريط البحث باستعلامها) أو حذف
    for (const search of savedSearches) {
      list.push({ id: `search-run-${search.id}`, title: t('Run saved search: {name}', { name: search.name }), group: t('Search'), keywords: ['find', 'filter', 'query', 'saved'], run: () => state().openFindWith(search.query) })
      list.push({ id: `search-delete-${search.id}`, title: t('Delete saved search: {name}', { name: search.name }), group: t('Search'), keywords: ['remove', 'find'], run: () => useSavedSearchStore.getState().removeSearch(search.id) })
    }
    // أحدث المساحات أولاً؛ المساحة الحالية لا تُعرض (أنت فيها)
    for (const workspace of [...workspaces].sort((a, b) => b.updatedAt - a.updatedAt)) {
      if (workspace.id === workspaceId) continue
      list.push({ id: `open-${workspace.id}`, title: t('Open workspace: {name}', { name: workspace.name }), group: t('Go'), run: () => navigate(`/w/${workspace.id}`) })
    }
    return list.map(withArabicKeywords)
  }, [api, canGoBack, canGoForward, savedSearches, commands, compressImages, flush, flow, focusId, groupStats, snippets, focusTargetId, hasSelection, minimapVisible, navigate, showLinkEdges, snapToGrid, tagFilter, tags, theme, themeMode, palette, highContrast, viewpoints, workspaceId, workspaces])

  // موعد بلغة طبيعية: «الجمعة» أو «بعد أسبوعين» أو "next friday" تعرض صفاً يضبط موعد البطاقات المحددة.
  // الأوامر الثابتة (اليوم، غداً، بعد أسبوع) تغطي حالاتها فلا نكرر صفاً مطابقاً لها.
  const extraItems = useCallback(
    (query: string): PaletteItem[] => {
      if (!hasSelection) return []
      const parsed = parseNaturalDate(query, todayKey())
      if (!parsed || filterCommands(items, query).some((item) => item.id.startsWith('due-'))) return []
      const run = () => {
        const ids = api.getState().nodes.filter((node) => node.selected).map((node) => node.id)
        api.getState().setNodesDueDate(ids, parsed.date)
      }
      return [{ id: 'due-natural', title: t('Set due date: {date}', { date: formatDateLong(parsed.date) }), group: t('Edit'), run }]
    },
    [api, hasSelection, items],
  )

  const close = () => api.getState().setPaletteOpen(false)

  return (
    <CommandPaletteView
      open={open}
      items={items}
      extraItems={extraItems}
      onClose={close}
      onRun={(item) => {
        close()
        // بعد إغلاق الحوار بدورة واحدة: يعيد المتصفح التركيز للعنصر السابق عند الإغلاق، وهذا ما يسرق التركيز
        // من أوامر تفتح حقلاً (البحث) إن نُفذت في الدورة نفسها
        window.setTimeout(item.run, 0)
      }}
    />
  )
}
