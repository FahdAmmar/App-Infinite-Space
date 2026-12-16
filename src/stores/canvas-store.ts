import {
  applyEdgeChanges,
  applyNodeChanges,
  type Connection,
  type EdgeChange,
  type NodeChange,
  type Viewport,
} from '@xyflow/react'
import { createStore, type StoreApi } from 'zustand'
import type { CanvasEdge, CanvasEdgeData } from '@/features/canvas/types/edges'
import type { SaveStatus } from '@/features/canvas/types/persistence'
import type { Viewpoint } from '@/features/canvas/types/viewpoints'
import type {
  CanvasNode,
  CanvasNodeType,
  CanvasTool,
  CardStatus,
  ChecklistData,
  ShapeData,
  VideoData,
  GroupData,
  ImageCardData,
  LinkCardData,
  StickyNoteData,
  TextCardData,
} from '@/features/canvas/types/nodes'
import { CANVAS_LIMITS, getResizeLimits } from '@/features/canvas/utils/constants'
import {
  collapsedGroupIds,
  isCollapsedGroup,
  isHiddenMember,
  revealNode as revealGroupOf,
  setAllGroupsCollapsed as collapseAllGroups,
  setGroupsCollapsed as collapseGroups,
} from '@/features/canvas/utils/group-collapse'
import { checkConnection, createEdge, edgeFromConnection, isHandleSide, pickHandleSides } from '@/features/canvas/utils/edge-utils'
import {
  reconcileAllMembership,
  reconcileMembership,
  releaseChildren,
  sortGroupsFirst,
} from '@/features/canvas/utils/group-utils'
import { getStatus, isLocked, nextStatus, withDueDate, withLocked, withStatus } from '@/features/canvas/utils/card-flags'
import { reorderLayers as reorderNodeLayers, type LayerMove } from '@/features/canvas/utils/layers'
import { duplicateNodes } from '@/features/canvas/utils/node-factory'
import { deleteTagFromNodes, renameTagInNodes } from '@/features/canvas/utils/tag-manage'
import { normalizeTag } from '@/features/canvas/utils/tags'
import type { TagGroupPlan } from '@/features/canvas/utils/tag-groups'
import { EMPTY_NAV, goBack, goForward, recordJump as recordNavJump, type NavEntry, type NavHistory } from '@/features/canvas/utils/nav-history'
import {
  CanvasHistory,
  classifyChange,
  deselectSnapshot,
  snapshotsEqual,
  type CanvasSnapshot,
  type HistorySteps,
} from './canvas-history'
import { t } from '@/i18n'

/** الحقول التي يجوز تعديلها لكل نوع عقدة (الباقي — التواريخ — تديره المخزن). */
export interface NodePatchMap {
  sticky: Partial<Pick<StickyNoteData, 'title' | 'content' | 'color' | 'textColor' | 'tags'>>
  text: Partial<Pick<TextCardData, 'title' | 'content' | 'tags'>>
  image: Partial<Pick<ImageCardData, 'title' | 'description' | 'tags' | 'imageId' | 'fileName' | 'naturalWidth' | 'naturalHeight' | 'appearance'>>
  link: Partial<Pick<LinkCardData, 'url' | 'title' | 'description' | 'tags'>>
  checklist: Partial<Pick<ChecklistData, 'title' | 'items' | 'tags'>>
  video: Partial<Pick<VideoData, 'url' | 'title' | 'tags'>>
  shape: Partial<Pick<ShapeData, 'shape' | 'label' | 'color' | 'tags'>>
  group: Partial<Pick<GroupData, 'label' | 'color' | 'tags' | 'column' | 'notes'>>
}

/** رسالة موحّدة عند بلوغ حد اللوحة */
export const LIMIT_REACHED = t('This workspace has reached its limit of {max} items. Delete some to add more.', { max: CANVAS_LIMITS.maxNodes.toLocaleString('en-US') })

export type ConnectResult = { ok: true; edgeId: string } | { ok: false; reason: string }

/** نتيجة نقرة بأداة الوصل: التقاط المصدر، أو إلغاؤه، أو إتمام الوصل، أو الرفض بسبب مقروء. */
export type ClickConnectResult =
  | { status: 'picked' }
  | { status: 'cleared' }
  | { status: 'connected'; edgeId: string }
  | { status: 'rejected'; reason: string }

export interface CanvasState {
  // ── المحتوى ──
  nodes: CanvasNode[]
  edges: CanvasEdge[]
  // ── حالة المحرر (واجهة فقط، لا تُحفظ مع المساحة) ──
  tool: CanvasTool
  /** العقدة التي يجري تحرير نصها الآن (واحدة كحد أقصى) */
  editingNodeId: string | null
  /** مصدر الوصل المنتظر الهدف عند استخدام أداة الوصل بالنقر */
  connectSource: string | null
  /** بطاقة الصورة المفتوحة في المعاينة الكبيرة */
  previewNodeId: string | null
  minimapVisible: boolean
  panelCollapsed: boolean
  shortcutsOpen: boolean
  /** لوحة الأوامر (Ctrl/⌘+K) */
  paletteOpen: boolean
  /** وسم يُظهر البطاقات الحاملة له ويخفّت الباقي؛ null = لا تصفية. حالة عرض فقط: لا تُحفظ ولا تدخل في التراجع. */
  tagFilter: string | null
  /** بطاقة يُركَّز على فرعها (ما قبلها وما بعدها على الوصلات) ويُخفَّت الباقي؛ null = لا تركيز. حالة عرض فقط: لا تُحفظ ولا تدخل في التراجع. */
  focusId: string | null
  /** لوحة «المخطط» (قائمة بالمجموعات والبطاقات للتنقل) مفتوحة؟ واجهة مؤقتة لا تُحفظ. */
  outlineOpen: boolean
  /** لوحة «نظرة عامة» (تقدّم المجموعات وأعداد الحالات والبطاقات المنفردة) مفتوحة؟ تتبادل المكان مع المخطط؛ لا تُحفظ. */
  overviewOpen: boolean
  /** لوحة المواعيد (Timeline) مفتوحة؟ لا تُحفظ. */
  timelineOpen: boolean
  /** قائمة سجل التراجع مفتوحة؟ لا تُحفظ. */
  historyOpen: boolean
  /** نافذة ترتيب الشرائح مفتوحة؟ لا تُحفظ. */
  slidesOpen: boolean
  /** نافذة إدارة الوسوم (إعادة تسمية ودمج وحذف) مفتوحة؟ لا تُحفظ. */
  tagsOpen: boolean
  /** نافذة «نقل إلى مساحة» مفتوحة؟ لا تُحفظ. */
  moveOpen: boolean
  /** نافذة «المشاهد المحفوظة» مفتوحة؟ لا تُحفظ. */
  viewpointsOpen: boolean
  /** لوحة «مراجعة الأفكار» (أفكار منسية وبطاقات معزولة) مفتوحة؟ تتبادل المكان مع المخطط والنظرة العامة؛ لا تُحفظ. */
  reviewOpen: boolean
  /** عدد البطاقات الظاهرة أثناء إعادة عرض النمو؛ null خارج العرض. حالة عابرة لا تُحفظ */
  replayStep: number | null
  /** لوحة المراجعة تعرض المراجعة الأسبوعية الموجّهة بدل المراجعة العادية */
  reviewWeekly: boolean
  /** إبراز المسار الحرج للاعتماديات على اللوحة؟ حالة عرض لا تُحفظ. */
  criticalPathOn: boolean
  /** عرض تقديمي فعّال: معرّفات المجموعات بترتيب الشرائح والشريحة الحالية. حالة عرض فقط: لا تُحفظ ولا تدخل في التراجع. */
  presentation: { slideIds: string[]; index: number } | null
  /** شريط «بحث على اللوحة» مفتوح؟ (حالة واجهة مؤقتة، لا تُحفظ) */
  findOpen: boolean
  /** استعلام يفتح به شريط البحث (بحث محفوظ من لوحة الأوامر)؛ nonce يتبدل مع كل فتح فيُعاد تركيب الشريط. */
  findSeed: { query: string; nonce: number }
  /** معرّفات البطاقات المطابقة للبحث المفتوح: تُبرز كلها على اللوحة. يملؤها شريط البحث ويفرغها عند إغلاقه؛ حالة عرض لا تُحفظ. */
  findMatchIds: readonly string[]
  /** سجل «رجوع/تقدّم» بين أماكن القفز (رابط، مخطط، بحث). حالة عرض فقط: لا تُحفظ ولا تدخل في التراجع. */
  nav: NavHistory
  // ── عرض اللوحة والحفظ والتاريخ ──
  /** آخر عرض (إزاحة وتكبير) للوحة؛ يُحفظ مع المحتوى ويُستعاد عند الفتح. تغييره لا يدخل سجل التراجع. */
  viewport: Viewport
  /** أماكن مسمّاة على اللوحة؛ تُحفظ مع اللوحة ولا تدخل سجل التراجع (تغيير العرض ليس تحريراً للمحتوى). */
  viewpoints: Viewpoint[]
  saveStatus: SaveStatus
  canUndo: boolean
  canRedo: boolean

  /** يطبّق تغييرات React Flow (سحب، تحديد، تغيير حجم، حذف) على العقد. */
  applyNodeChanges: (changes: NodeChange<CanvasNode>[]) => void
  applyEdgeChanges: (changes: EdgeChange<CanvasEdge>[]) => void
  /** هل يتسع حد اللوحة لإضافة هذا العدد من العقد (ومعها هذا العدد من الوصلات)؟ */
  canAdd: (nodeCount: number, edgeCount?: number) => boolean
  /** يضيف عقدة ويحدّدها وحدها. */
  addNode: (node: CanvasNode) => void
  /** يضيف عدة عقد دفعة واحدة ويحدّدها كلها. */
  addNodes: (nodes: CanvasNode[]) => void
  /** يلصق بطاقات مع وصلاتها (من الحافظة) ويحددها؛ يعيد معرّفاتها، أو [] إن لم تتسع اللوحة */
  pasteItems: (items: { nodes: CanvasNode[]; edges: CanvasEdge[] }) => string[]
  /** ينقل بطاقات إلى مواضع جديدة (محاذاة/توزيع) في خطوة تراجع واحدة، ثم يعيد تقييم عضوية المجموعات */
  /** يقدّم البطاقات أو يؤخّرها في الطبقات (ترتيب الرسم)؛ المجموعات تبقى خلف العناصر دائماً */
  reorderLayers: (ids: readonly string[], move: LayerMove) => void
  moveNodes: (placements: readonly { id: string; position: { x: number; y: number } }[]) => void
  /** يضيف مجموعات «حسب الوسم» وينقل بطاقاتها إليها بخطوة تراجع واحدة. false إن تجاوز حد اللوحة. */
  applyTagGroups: (plan: TagGroupPlan) => boolean
  updateNodeData: <K extends CanvasNodeType>(id: string, type: K, patch: NodePatchMap[K]) => void
  updateStickyNote: (id: string, patch: NodePatchMap['sticky']) => void
  updateTextCard: (id: string, patch: NodePatchMap['text']) => void
  /** يغيّر الحجم ضمن حدود النوع. الصور: العرض فقط (الارتفاع يتبع النسبة). */
  resizeNode: (id: string, size: { width?: number; height?: number }) => void
  /** يحذف البطاقات المعطاة؛ المقفلة تُترك (تُفكّ أقفالها أولاً). */
  removeNodes: (ids: readonly string[]) => void
  /** يضبط حالة البطاقات (لا شيء/قيد العمل/تم)؛ المجموعات تُتجاهل. خطوة تراجع واحدة. */
  setNodesDueDate: (ids: readonly string[], dueDate: string | null) => void
  setNodesStatus: (ids: readonly string[], status: CardStatus) => void
  /** ينقل حالة بطاقة إلى التالية: لا شيء ← قيد العمل ← تم ← لا شيء */
  cycleNodeStatus: (id: string) => void
  /** يقفل البطاقات أو يفكّ قفلها. خطوة تراجع واحدة. */
  setNodesLocked: (ids: readonly string[], locked: boolean) => void
  removeEdges: (ids: readonly string[]) => void
  /** يحذف كل ما هو محدد: عقداً ووصلات. */
  removeSelection: () => void
  /** يكرّر العقد المحددة (ومعها أعضاء المجموعات والوصلات الداخلية) ويحدّد النسخ؛ يعيد معرّفاتها. */
  duplicateSelected: () => string[]
  selectAll: () => void
  clearSelection: () => void
  selectEdge: (id: string) => void

  connectNodes: (connection: Connection) => ConnectResult
  /** ينقل طرف وصلة قائمة إلى عقدة أو مقبض آخر (خطوة تراجع واحدة)؛ تبقى بياناتها (اللون والنمط والتسمية) */
  reconnectEdge: (edgeId: string, connection: Connection) => ConnectResult
  clickConnect: (nodeId: string) => ClickConnectResult
  /** يوصل بطاقتين بمعرّفيهما (من اقتراح، مثلاً) دون لمس التحديد أو الأداة. يستعمل فحص الوصلات نفسه. */
  connectCards: (sourceId: string, targetId: string) => ConnectResult
  setConnectSource: (id: string | null) => void
  updateEdge: (id: string, patch: Partial<CanvasEdgeData>) => void

  /** إعادة تقييم عضوية المجموعات للعقد المعطاة (بعد السحب) أو لكلها (بعد تغيير حجم مجموعة). */
  reconcileMembership: (ids: readonly string[]) => void
  reconcileAllMembership: () => void

  setTool: (tool: CanvasTool) => void
  startEditing: (id: string) => void
  stopEditing: (id?: string) => void
  setPreviewNode: (id: string | null) => void
  toggleMinimap: () => void
  togglePanel: () => void
  setShortcutsOpen: (open: boolean) => void
  setPaletteOpen: (open: boolean) => void
  setTagFilter: (tag: string | null) => void
  setTagsOpen: (open: boolean) => void
  setMoveOpen: (open: boolean) => void
  setReviewOpen: (open: boolean) => void
  setReplayStep: (step: number | null) => void
  setReviewWeekly: (weekly: boolean) => void
  /** يفتح لوحة المراجعة على المراجعة الأسبوعية */
  openWeeklyReview: () => void
  /** يعيد تسمية وسم في كل البطاقات (ويدمجه إن كان الاسم الجديد موجوداً)؛ خطوة تراجع واحدة. يعيد عدد البطاقات التي تغيّرت. */
  renameTag: (from: string, to: string) => number
  /** يحذف وسماً من كل البطاقات؛ خطوة تراجع واحدة. يعيد عدد البطاقات التي تغيّرت. */
  deleteTag: (tag: string) => number
  setFocusId: (id: string | null) => void
  setOutlineOpen: (open: boolean) => void
  setOverviewOpen: (open: boolean) => void
  setTimelineOpen: (open: boolean) => void
  setHistoryOpen: (open: boolean) => void
  setSlidesOpen: (open: boolean) => void
  /** يثبّت ترتيب الشرائح (معرّفات مجموعات بالترتيب المطلوب) بخطوة تراجع واحدة */
  setSlideOrder: (ids: readonly string[]) => void
  /** يمحو الترتيب اليدوي: تعود الشرائح لترتيب القراءة */
  resetSlideOrder: () => void
  setCriticalPathOn: (on: boolean) => void
  startPresentation: (slideIds: string[], index?: number) => void
  setSlideIndex: (index: number) => void
  endPresentation: () => void
  setFindOpen: (open: boolean) => void
  setFindMatchIds: (ids: readonly string[]) => void
  /** يفتح شريط البحث باستعلام جاهز ويقفز إلى أول نتيجة */
  openFindWith: (query: string) => void
  /** يحدد هذه البطاقات فقط (ويلغي أي تحديد آخر، وتحديد الوصلات) */
  selectNodes: (ids: readonly string[]) => void

  setViewport: (viewport: Viewport) => void
  /** يستبدل قائمة المشاهد؛ منطقها (إضافة، تسمية، حذف، حد أقصى) في utils/viewpoints.ts */
  setViewpoints: (viewpoints: Viewpoint[]) => void
  setViewpointsOpen: (open: boolean) => void
  /** يطوي أو يفتح المجموعات المذكورة (خطوة تراجع واحدة) */
  setGroupsCollapsed: (ids: string[], collapsed: boolean) => void
  setAllGroupsCollapsed: (collapsed: boolean) => void
  /** يفتح المجموعة المطوية التي تضم هذه البطاقة؛ true إن فُتحت (للقفز إلى بطاقة مخفية) */
  revealNode: (nodeId: string) => boolean
  /** يسجل المكان الذي نغادره قبل قفزة (يمحو «التقدّم») */
  recordJump: (from: NavEntry) => void
  /** يرجع خطوة: يعيد المكان الهدف (ومكانك الحالي ينتقل إلى «التقدّم») أو null إن لم يبقَ شيء */
  navBack: (current: NavEntry) => NavEntry | null
  navForward: (current: NavEntry) => NavEntry | null
  setSaveStatus: (status: SaveStatus) => void
  /** يتراجع عن آخر عملية. يعيد false إن لم يكن هناك ما يُتراجع عنه. */
  undo: () => boolean
  redo: () => boolean
  /**
   * أسماء خطوات التراجع والإعادة للقائمة (تُحسب عند الطلب). دالة الوصف تُمرَّر من لوحة السجل (المحمّلة كسولاً)
   * كي لا تدخل منطق الأسماء والنصوص في حزمة المحرر الحرجة.
   */
  getHistorySteps: (describe: (before: CanvasSnapshot, after: CanvasSnapshot) => string) => HistorySteps
  /** يتراجع عدة خطوات دفعة واحدة */
  undoSteps: (count: number) => boolean
  redoSteps: (count: number) => boolean
  /**
   * يجمع كل ما يحدث بين begin و end في خطوة تراجع واحدة (سحب عقدة، تغيير حجم): التغييرات الوسيطة
   * (كل حركة مؤشر) لا تُسجَّل، وعند end تُسجَّل خطوة واحدة إن تغيّر شيء فعلاً.
   */
  beginTransaction: () => void
  endTransaction: () => void
}

export type CanvasStoreApi = StoreApi<CanvasState>

interface CanvasStoreOptions {
  initialNodes?: CanvasNode[]
  initialEdges?: CanvasEdge[]
  initialViewport?: Viewport
  initialViewpoints?: Viewpoint[]
  /** حدود الحجم (تُخفَّض في الاختبارات فقط) */
  limits?: { maxNodes: number; maxEdges: number }
  minimapVisible?: boolean
  panelCollapsed?: boolean
}

/** وصلات سليمة فقط: لا تبقى وصلة طرفها عقدة محذوفة. تعيد المصفوفة نفسها إن لم يتغير شيء. */
function dropDanglingEdges(edges: CanvasEdge[], nodes: readonly CanvasNode[]): CanvasEdge[] {
  const ids = new Set(nodes.map((node) => node.id))
  const kept = edges.filter((edge) => ids.has(edge.source) && ids.has(edge.target))
  return kept.length === edges.length ? edges : kept
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/**
 * مخزن اللوحة: نسخة مستقلة لكل محرر مفتوح (انظر CanvasStoreProvider).
 * سبب النسخة لكل محرر بدل مخزن عام: فتح مساحة ثانية يبدأ من حالة نظيفة بدل تسرّب عقد المساحة السابقة،
 * ويسهل اختبار المخزن بمعزل. كل تعديل للعقد والوصلات يمر عبر الأفعال أدناه فقط، فيمكن في المرحلة 4
 * تغليفها بسجل التراجع/الإعادة دون لمس المكوّنات.
 */
export function createCanvasStore(options: CanvasStoreOptions = {}): CanvasStoreApi {
  const history = new CanvasHistory()
  const limits = options.limits ?? CANVAS_LIMITS
  // لقطة «قبل» لأول تغيير في الدفعة الحالية (تُسجَّل في نهاية الدفعة)، ولقطة المعاملة الجارية
  let pendingBefore: CanvasSnapshot | null = null
  let transactionBefore: CanvasSnapshot | null = null
  let applyingHistory = false
  let readState: () => CanvasState = () => {
    throw new Error('canvas store is not initialized')
  }

  const currentSnapshot = (): CanvasSnapshot => {
    const { nodes, edges } = readState()
    return { nodes, edges }
  }

  const record = (before: CanvasSnapshot): void => {
    const after = currentSnapshot()
    if (snapshotsEqual(before, after)) return
    history.record(before, classifyChange(before, after), Date.now())
  }

  /**
   * كل تعديلات المخزن المتزامنة (دفعة واحدة، مثل حذف عقد ووصلاتها بخطوتين) تصبح خطوة تراجع واحدة:
   * نلتقط الحالة قبل أول تغيير ونسجّلها عند نهاية الدفعة. ننهيها يدوياً قبل أي تراجع/إعادة
   * كي لا يفوت الأمر تغييراً لم تنتهِ دفعته بعد.
   */
  const flushPending = (): void => {
    const before = pendingBefore
    pendingBefore = null
    if (before) record(before)
  }

  const store = createStore<CanvasState>()((set, get) => {
    readState = get
    const syncHistoryFlags = (): void => {
      const { canUndo, canRedo } = get()
      if (canUndo !== history.canUndo || canRedo !== history.canRedo) {
        set({ canUndo: history.canUndo, canRedo: history.canRedo })
      }
    }

    const applySnapshot = (snapshot: CanvasSnapshot): void => {
      const restored = deselectSnapshot(snapshot)
      const ids = new Set(restored.nodes.map((node) => node.id))
      applyingHistory = true
      try {
        set((state) => ({
          nodes: restored.nodes,
          edges: restored.edges,
          editingNodeId: null,
          connectSource: null,
          previewNodeId: state.previewNodeId && ids.has(state.previewNodeId) ? state.previewNodeId : null,
          canUndo: history.canUndo,
          canRedo: history.canRedo,
        }))
      } finally {
        applyingHistory = false
      }
    }

    return {
    nodes: options.initialNodes ?? [],
    edges: options.initialEdges ?? [],
    tool: 'select',
    editingNodeId: null,
    connectSource: null,
    previewNodeId: null,
    minimapVisible: options.minimapVisible ?? true,
    panelCollapsed: options.panelCollapsed ?? false,
    shortcutsOpen: false,
    paletteOpen: false,
    tagFilter: null,
    focusId: null,
    outlineOpen: false,
    overviewOpen: false,
    timelineOpen: false,
    historyOpen: false,
    slidesOpen: false,
    tagsOpen: false,
    moveOpen: false,
    viewpointsOpen: false,
    reviewOpen: false,
    replayStep: null,
    reviewWeekly: false,
    criticalPathOn: false,
    presentation: null,
    findOpen: false,
    findSeed: { query: '', nonce: 0 },
    findMatchIds: [],
    nav: EMPTY_NAV,
    viewport: options.initialViewport ?? { x: 0, y: 0, zoom: 1 },
    viewpoints: options.initialViewpoints ?? [],
    saveStatus: { kind: 'saved', at: null },
    canUndo: false,
    canRedo: false,

    applyNodeChanges: (changes) =>
      set((state) => {
        // حذف مجموعة عبر React Flow يجب ألا يجرف أعضاءها: نطلقهم أولاً (قاعدة 4 في group-utils)
        const removed = new Set(changes.flatMap((change) => (change.type === 'remove' ? [change.id] : [])))
        const removedGroups = new Set(
          state.nodes.filter((node) => node.type === 'group' && removed.has(node.id)).map((node) => node.id),
        )
        const base = releaseChildren(state.nodes, removedGroups, removed)
        const nodes = applyNodeChanges(changes, base)
        const ids = new Set(nodes.map((node) => node.id))
        return {
          nodes,
          edges: removed.size > 0 ? dropDanglingEdges(state.edges, nodes) : state.edges,
          // إن حُذفت العقدة قيد التحرير ننهي التحرير كي لا يبقى المؤشر يشير إلى عقدة غير موجودة
          editingNodeId: state.editingNodeId && ids.has(state.editingNodeId) ? state.editingNodeId : null,
          connectSource: state.connectSource && ids.has(state.connectSource) ? state.connectSource : null,
          previewNodeId: state.previewNodeId && ids.has(state.previewNodeId) ? state.previewNodeId : null,
        }
      }),

    applyEdgeChanges: (changes) => set((state) => ({ edges: applyEdgeChanges(changes, state.edges) })),

    canAdd: (nodeCount, edgeCount = 0) =>
      get().nodes.length + nodeCount <= limits.maxNodes && get().edges.length + edgeCount <= limits.maxEdges,

    addNode: (node) => get().addNodes([node]),

    addNodes: (added) =>
      set((state) => {
        if (added.length === 0) return state
        // حد حجم اللوحة (انظر CANVAS_LIMITS): لا نضيف شيئاً إن كان سيتجاوزه. المستدعي يُبلغ المستخدم عبر canAddNodes.
        if (state.nodes.length + added.length > limits.maxNodes) return state
        // نُنشئ كائنات جديدة فقط للعناصر التي كانت محددة؛ الباقي يحتفظ بمراجعه فلا يُعاد رسمه
        const deselectedNodes = state.nodes.map((existing) => (existing.selected ? { ...existing, selected: false } : existing))
        const deselectedEdges = state.edges.map((edge) => (edge.selected ? { ...edge, selected: false } : edge))
        const combined = sortGroupsFirst([...deselectedNodes, ...added.map((node) => ({ ...node, selected: true }))])
        // عقدة تُنشأ فوق مجموعة تنضم إليها فوراً (قاعدة العضوية بالمركز)
        const nodes = reconcileMembership(combined, new Set(added.map((node) => node.id)))
        return { nodes, edges: deselectedEdges }
      }),

    pasteItems: ({ nodes: added, edges: addedEdges }) => {
      if (added.length === 0 || !get().canAdd(added.length, addedEdges.length)) return []
      set((state) => {
        const deselectedNodes = state.nodes.map((existing) => (existing.selected ? { ...existing, selected: false } : existing))
        const deselectedEdges = state.edges.map((edge) => (edge.selected ? { ...edge, selected: false } : edge))
        const combined = sortGroupsFirst([...deselectedNodes, ...added.map((node) => ({ ...node, selected: true }))])
        // الأعضاء يبقون في مجموعاتهم المنسوخة؛ البطاقات الجذرية قد تقع داخل مجموعة موجودة فتنضم إليها
        const roots = new Set(added.filter((node) => node.parentId === undefined).map((node) => node.id))
        return {
          nodes: reconcileMembership(combined, roots),
          edges: [...deselectedEdges, ...addedEdges.map((edge) => ({ ...edge, selected: false }))],
        }
      })
      return added.map((node) => node.id)
    },

    reorderLayers: (ids, move) =>
      set((state) => {
        const next = reorderNodeLayers(state.nodes, new Set(ids), move)
        return next === state.nodes ? state : { nodes: next }
      }),

    moveNodes: (placements) =>
      set((state) => {
        if (placements.length === 0) return state
        const target = new Map(placements.map((placement) => [placement.id, placement.position]))
        const moved = state.nodes.map((node) => {
          const position = target.get(node.id)
          // البطاقة المقفلة لا تتحرك حتى بالمحاذاة والتوزيع
          return position && !isLocked(node) ? { ...node, position: { x: position.x, y: position.y } } : node
        })
        return { nodes: reconcileMembership(moved, new Set(target.keys())) }
      }),

    applyTagGroups: (plan) => {
      if (plan.groups.length === 0 || !get().canAdd(plan.groups.length)) return false
      set((state) => {
        const target = new Map(plan.placements.map((placement) => [placement.id, placement.position]))
        const moved = state.nodes.map((node) => {
          const position = target.get(node.id)
          if (!position || isLocked(node)) return node
          // نُخرج البطاقة من مجموعتها القديمة بموضع مطلق، وعضويتها في المجموعة الجديدة تحسبها reconcileMembership بالمركز
          const { parentId, ...rest } = node
          void parentId
          return { ...rest, position: { x: position.x, y: position.y } } as CanvasNode
        })
        const combined = sortGroupsFirst([...moved, ...plan.groups])
        return { nodes: reconcileMembership(combined, new Set(target.keys())) }
      })
      return true
    },

    updateNodeData: (id, type, patch) =>
      set((state) => ({
        nodes: state.nodes.map((node) =>
          node.id === id && node.type === type
            ? // التعديل يبقى ضمن حقول النوع نفسه (يضمنه NodePatchMap)، لكن TypeScript لا يتتبع الارتباط بين
              // type و data عبر التوزيع على الاتحاد، فنؤكد النوع هنا في موضع واحد بدل تكراره في كل فعل.
              ({ ...node, data: { ...node.data, ...patch, updatedAt: Date.now() } } as CanvasNode)
            : node,
        ),
      })),

    updateStickyNote: (id, patch) => get().updateNodeData(id, 'sticky', patch),
    updateTextCard: (id, patch) => get().updateNodeData(id, 'text', patch),

    resizeNode: (id, size) =>
      set((state) => ({
        nodes: state.nodes.map((node) => {
          if (node.id !== id || isLocked(node)) return node
          const limits = getResizeLimits(node.type)
          const width = size.width === undefined ? node.width : clamp(Math.round(size.width), limits.minWidth, limits.maxWidth)
          if (node.type === 'image') return { ...node, width }
          // ارتفاع المجموعة المطوية هو الشريط؛ الارتفاع الحقيقي يعود عند الفتح (expandedHeight)
          if (isCollapsedGroup(node)) return { ...node, width }
          const height =
            size.height === undefined ? node.height : clamp(Math.round(size.height), limits.minHeight, limits.maxHeight)
          return { ...node, width, height }
        }),
      })),

    removeNodes: (ids) =>
      set((state) => {
        const protectedIds = new Set(state.nodes.filter(isLocked).map((node) => node.id))
        const doomed = new Set(ids.filter((id) => !protectedIds.has(id)))
        if (doomed.size === 0) return state
        const doomedGroups = new Set(
          state.nodes.filter((node) => node.type === 'group' && doomed.has(node.id)).map((node) => node.id),
        )
        const released = releaseChildren(state.nodes, doomedGroups, doomed)
        const nodes = released.filter((node) => !doomed.has(node.id))
        return {
          nodes,
          edges: dropDanglingEdges(state.edges, nodes),
          editingNodeId: state.editingNodeId && doomed.has(state.editingNodeId) ? null : state.editingNodeId,
          connectSource: state.connectSource && doomed.has(state.connectSource) ? null : state.connectSource,
          previewNodeId: state.previewNodeId && doomed.has(state.previewNodeId) ? null : state.previewNodeId,
        }
      }),

    setNodesDueDate: (ids, dueDate) =>
      set((state) => {
        const target = new Set(ids)
        const now = Date.now()
        let changed = false
        const nodes = state.nodes.map((node) => {
          if (!target.has(node.id)) return node
          const next = withDueDate(node, dueDate, now)
          if (next !== node) changed = true
          return next
        })
        return changed ? { nodes } : state
      }),

    setNodesStatus: (ids, status) =>
      set((state) => {
        const target = new Set(ids)
        const now = Date.now()
        let changed = false
        const nodes = state.nodes.map((node) => {
          if (!target.has(node.id)) return node
          const next = withStatus(node, status, now)
          if (next !== node) changed = true
          return next
        })
        return changed ? { nodes } : state
      }),

    cycleNodeStatus: (id) => {
      const node = get().nodes.find((candidate) => candidate.id === id)
      if (node && node.type !== 'group') get().setNodesStatus([id], nextStatus(getStatus(node)))
    },

    setNodesLocked: (ids, locked) =>
      set((state) => {
        const target = new Set(ids)
        const now = Date.now()
        let changed = false
        const nodes = state.nodes.map((node) => {
          if (!target.has(node.id)) return node
          const next = withLocked(node, locked, now)
          if (next !== node) changed = true
          return next
        })
        return changed ? { nodes } : state
      }),

    removeEdges: (ids) =>
      set((state) => {
        const doomed = new Set(ids)
        return { edges: state.edges.filter((edge) => !doomed.has(edge.id)) }
      }),

    removeSelection: () => {
      const { nodes, edges } = get()
      const nodeIds = nodes.filter((node) => node.selected).map((node) => node.id)
      const edgeIds = edges.filter((edge) => edge.selected).map((edge) => edge.id)
      if (nodeIds.length > 0) get().removeNodes(nodeIds)
      if (edgeIds.length > 0) get().removeEdges(edgeIds)
    },

    duplicateSelected: () => {
      const { nodes, edges } = get()
      const selected = nodes.filter((node) => node.selected)
      if (selected.length === 0) return []
      const copy = duplicateNodes(selected, nodes, edges, Date.now())
      if (!get().canAdd(copy.nodes.length, copy.edges.length)) return []
      set((state) => ({
        nodes: sortGroupsFirst([
          ...state.nodes.map((node) => (node.selected ? { ...node, selected: false } : node)),
          ...copy.nodes,
        ]),
        edges: [...state.edges.map((edge) => (edge.selected ? { ...edge, selected: false } : edge)), ...copy.edges],
      }))
      return copy.nodes.map((node) => node.id)
    },

    selectAll: () =>
      set((state) => {
        // أعضاء المجموعات المطوية مخفيون: تحديدهم ثم حذفهم أو تحريكهم كان سيمسّ ما لا يراه المستخدم
        const collapsed = collapsedGroupIds(state.nodes)
        return { nodes: state.nodes.map((node) => (node.selected || isHiddenMember(node, collapsed) ? node : { ...node, selected: true })) }
      }),

    clearSelection: () =>
      set((state) => ({
        nodes: state.nodes.map((node) => (node.selected ? { ...node, selected: false } : node)),
        edges: state.edges.map((edge) => (edge.selected ? { ...edge, selected: false } : edge)),
      })),

    selectEdge: (id) =>
      set((state) => ({
        nodes: state.nodes.map((node) => (node.selected ? { ...node, selected: false } : node)),
        edges: state.edges.map((edge) => (edge.selected === (edge.id === id) ? edge : { ...edge, selected: edge.id === id })),
      })),

    connectNodes: (connection) => {
      const { nodes, edges } = get()
      const check = checkConnection(nodes, edges, connection.source, connection.target)
      if (!check.ok) return check
      if (!get().canAdd(0, 1)) return { ok: false, reason: LIMIT_REACHED }
      const edge = edgeFromConnection(connection)
      set((state) => ({
        edges: [...state.edges.map((e) => (e.selected ? { ...e, selected: false } : e)), { ...edge, selected: true }],
        nodes: state.nodes.map((node) => (node.selected ? { ...node, selected: false } : node)),
      }))
      return { ok: true, edgeId: edge.id }
    },

    reconnectEdge: (edgeId, connection) => {
      const { nodes, edges } = get()
      const existing = edges.find((edge) => edge.id === edgeId)
      if (!existing) return { ok: false, reason: t('That connection no longer exists.') }
      // الوصلة نفسها لا تُحسب «مكررة»: يجوز نقل طرفها إلى مقبض آخر في العقدة نفسها
      const check = checkConnection(
        nodes,
        edges.filter((edge) => edge.id !== edgeId),
        connection.source,
        connection.target,
      )
      if (!check.ok) return check
      const sourceHandle = isHandleSide(connection.sourceHandle) ? connection.sourceHandle : existing.sourceHandle
      const targetHandle = isHandleSide(connection.targetHandle) ? connection.targetHandle : existing.targetHandle
      set((state) => ({
        edges: state.edges.map((edge) =>
          edge.id === edgeId
            ? { ...edge, source: connection.source, target: connection.target, sourceHandle, targetHandle, selected: true }
            : edge.selected
              ? { ...edge, selected: false }
              : edge,
        ),
        nodes: state.nodes.map((node) => (node.selected ? { ...node, selected: false } : node)),
      }))
      return { ok: true, edgeId }
    },

    clickConnect: (nodeId) => {
      const { nodes, edges, connectSource } = get()
      const node = nodes.find((n) => n.id === nodeId)
      if (!node) return { status: 'rejected', reason: t('That item no longer exists.') }
      if (node.type === 'group') {
        return { status: 'rejected', reason: t('Groups organize items and cannot be connected. Pick an item inside it.') }
      }
      if (connectSource === null) {
        set({ connectSource: nodeId })
        return { status: 'picked' }
      }
      if (connectSource === nodeId) {
        set({ connectSource: null })
        return { status: 'cleared' }
      }
      const check = checkConnection(nodes, edges, connectSource, nodeId)
      if (!check.ok) return { status: 'rejected', reason: check.reason }
      if (!get().canAdd(0, 1)) return { status: 'rejected', reason: LIMIT_REACHED }
      const source = nodes.find((n) => n.id === connectSource)
      if (!source) return { status: 'rejected', reason: t('The first item no longer exists.') }
      const sides = pickHandleSides(source, node, new Map(nodes.map((n) => [n.id, n])))
      const edge = createEdge(source.id, node.id, sides.sourceHandle, sides.targetHandle)
      set((state) => ({
        edges: [...state.edges.map((e) => (e.selected ? { ...e, selected: false } : e)), { ...edge, selected: true }],
        nodes: state.nodes.map((n) => (n.selected ? { ...n, selected: false } : n)),
        connectSource: null,
        tool: 'select',
      }))
      return { status: 'connected', edgeId: edge.id }
    },

    connectCards: (sourceId, targetId) => {
      const { nodes, edges } = get()
      const check = checkConnection(nodes, edges, sourceId, targetId)
      if (!check.ok) return check
      if (!get().canAdd(0, 1)) return { ok: false, reason: LIMIT_REACHED }
      const source = nodes.find((n) => n.id === sourceId)
      const target = nodes.find((n) => n.id === targetId)
      if (!source || !target) return { ok: false, reason: t('That item no longer exists.') }
      const sides = pickHandleSides(source, target, new Map(nodes.map((n) => [n.id, n])))
      const edge = createEdge(source.id, target.id, sides.sourceHandle, sides.targetHandle)
      set((state) => ({ edges: [...state.edges, { ...edge, selected: false }] }))
      return { ok: true, edgeId: edge.id }
    },

    setConnectSource: (connectSource) => set({ connectSource }),

    updateEdge: (id, patch) =>
      set((state) => ({
        edges: state.edges.map((edge) =>
          edge.id === id && edge.data ? { ...edge, data: { ...edge.data, ...patch } } : edge,
        ),
      })),

    reconcileMembership: (ids) => set((state) => ({ nodes: reconcileMembership(state.nodes, new Set(ids)) })),
    reconcileAllMembership: () => set((state) => ({ nodes: reconcileAllMembership(state.nodes) })),

    // مغادرة أداة الوصل تُسقط المصدر المعلّق كي لا يبقى مميّزاً بلا سبب
    setTool: (tool) => set((state) => ({ tool, connectSource: tool === 'connect' ? state.connectSource : null })),
    startEditing: (id) => set({ editingNodeId: id, tool: 'select', connectSource: null }),
    // stopEditing(id) لا يفعل شيئاً إن كان التحرير انتقل لعقدة أخرى (يمنع سباق blur/focus بين عقدتين)
    stopEditing: (id) => set((state) => (id === undefined || state.editingNodeId === id ? { editingNodeId: null } : state)),
    setPreviewNode: (previewNodeId) => set({ previewNodeId }),
    toggleMinimap: () => set((state) => ({ minimapVisible: !state.minimapVisible })),
    togglePanel: () => set((state) => ({ panelCollapsed: !state.panelCollapsed })),
    setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
    setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
    setTagFilter: (tagFilter) => set({ tagFilter }),
    setTagsOpen: (tagsOpen) => set({ tagsOpen }),
    setMoveOpen: (moveOpen) => set({ moveOpen }),
    renameTag: (from, to) => {
      const result = renameTagInNodes(get().nodes, from, to, Date.now())
      if (result.changed === 0) return 0
      // إن كان فلتر الوسم يشير إلى الاسم القديم ننقله إلى الجديد كي لا يبقى الفلتر على وسم لم يعد موجوداً
      set((state) => ({ nodes: result.nodes, tagFilter: state.tagFilter !== null && state.tagFilter.toLowerCase() === from.toLowerCase() ? normalizeTag(to) : state.tagFilter }))
      return result.changed
    },
    deleteTag: (tag) => {
      const result = deleteTagFromNodes(get().nodes, tag, Date.now())
      if (result.changed === 0) return 0
      set((state) => ({ nodes: result.nodes, tagFilter: state.tagFilter !== null && state.tagFilter.toLowerCase() === tag.toLowerCase() ? null : state.tagFilter }))
      return result.changed
    },
    setFocusId: (focusId) => set({ focusId }),
    // المخطط والنظرة العامة والمراجعة تحتل المكان نفسه: فتح إحداها يغلق الأخريين
    setOutlineOpen: (outlineOpen) => set(outlineOpen ? { outlineOpen, overviewOpen: false, reviewOpen: false } : { outlineOpen }),
    setOverviewOpen: (overviewOpen) => set(overviewOpen ? { overviewOpen, outlineOpen: false, reviewOpen: false } : { overviewOpen }),
    // الإغلاق يعيد المراجعة إلى وضعها العادي: الفتح التالي (R أو الأمر) يبدأ منها لا من الأسبوعية
    setReplayStep: (replayStep) => set({ replayStep }),
    setReviewOpen: (reviewOpen) => set(reviewOpen ? { reviewOpen, outlineOpen: false, overviewOpen: false } : { reviewOpen, reviewWeekly: false }),
    setReviewWeekly: (reviewWeekly) => set({ reviewWeekly }),
    openWeeklyReview: () => set({ reviewOpen: true, reviewWeekly: true, outlineOpen: false, overviewOpen: false }),
    setTimelineOpen: (timelineOpen) => set({ timelineOpen }),
    // القائمتان تشغلان المكان نفسه: فتح السجل يغلق المواعيد
    setSlidesOpen: (slidesOpen) => set({ slidesOpen }),
    setSlideOrder: (ids) =>
      set((state) => {
        const rank = new Map(ids.map((id, index) => [id, index]))
        let changed = false
        const nodes = state.nodes.map((node) => {
          const slide = rank.get(node.id)
          if (node.type !== 'group' || slide === undefined || node.data.slide === slide) return node
          changed = true
          return { ...node, data: { ...node.data, slide, updatedAt: Date.now() } }
        })
        return changed ? { nodes } : state
      }),
    resetSlideOrder: () =>
      set((state) => {
        let changed = false
        const nodes = state.nodes.map((node) => {
          if (node.type !== 'group' || node.data.slide === undefined) return node
          changed = true
          const data = { ...node.data }
          delete data.slide
          return { ...node, data: { ...data, updatedAt: Date.now() } }
        })
        return changed ? { nodes } : state
      }),
    setHistoryOpen: (historyOpen) => set(historyOpen ? { historyOpen, timelineOpen: false } : { historyOpen }),
    setCriticalPathOn: (criticalPathOn) => set({ criticalPathOn }),
    startPresentation: (slideIds, index = 0) => {
      if (slideIds.length === 0) return
      // العرض للقراءة: نغلق ما يشتت (بحث، أداة إنشاء) ونفرّغ التحديد كي لا يظهر شريط إجراءات فوق الشريحة
      get().clearSelection()
      set({ presentation: { slideIds, index: Math.min(Math.max(0, index), slideIds.length - 1) }, tool: 'select', findOpen: false })
    },
    setSlideIndex: (index) =>
      set((state) =>
        state.presentation
          ? { presentation: { ...state.presentation, index: Math.min(Math.max(0, index), state.presentation.slideIds.length - 1) } }
          : {},
      ),
    endPresentation: () => set({ presentation: null }),
    setFindOpen: (findOpen) => set({ findOpen }),
    setFindMatchIds: (findMatchIds) => set({ findMatchIds }),
    openFindWith: (query) => set((state) => ({ findOpen: true, findSeed: { query, nonce: state.findSeed.nonce + 1 } })),
    selectNodes: (ids) =>
      set((state) => {
        const wanted = new Set(ids)
        return {
          nodes: state.nodes.map((node) => (node.selected === wanted.has(node.id) ? node : { ...node, selected: wanted.has(node.id) })),
          edges: state.edges.map((edge) => (edge.selected ? { ...edge, selected: false } : edge)),
        }
      }),

    setViewport: (viewport) => set({ viewport }),
    setViewpoints: (viewpoints) => set({ viewpoints }),
    setViewpointsOpen: (viewpointsOpen) => set({ viewpointsOpen }),
    setGroupsCollapsed: (ids, collapsed) => set((state) => {
      const nodes = collapseGroups(state.nodes, new Set(ids), collapsed)
      return nodes === state.nodes ? state : { nodes }
    }),
    setAllGroupsCollapsed: (collapsed) => set((state) => {
      const nodes = collapseAllGroups(state.nodes, collapsed)
      return nodes === state.nodes ? state : { nodes }
    }),
    revealNode: (nodeId) => {
      const result = revealGroupOf(get().nodes, nodeId)
      if (result.revealed) set({ nodes: result.nodes })
      return result.revealed
    },
    recordJump: (from) => set((state) => {
      const nav = recordNavJump(state.nav, from)
      return nav === state.nav ? state : { nav }
    }),
    navBack: (current) => {
      const step = goBack(get().nav, current)
      if (!step) return null
      set({ nav: step.history })
      return step.target
    },
    navForward: (current) => {
      const step = goForward(get().nav, current)
      if (!step) return null
      set({ nav: step.history })
      return step.target
    },
    setSaveStatus: (saveStatus) => set({ saveStatus }),

    undo: () => {
      flushPending()
      const target = history.undo(currentSnapshot(), Date.now())
      if (!target) return false
      applySnapshot(target)
      return true
    },
    redo: () => {
      flushPending()
      const target = history.redo(currentSnapshot(), Date.now())
      if (!target) return false
      applySnapshot(target)
      return true
    },
    getHistorySteps: (describe) => {
      flushPending()
      return history.describeSteps(currentSnapshot(), describe)
    },
    undoSteps: (count) => {
      flushPending()
      const target = history.undoMany(count, currentSnapshot(), Date.now())
      if (!target) return false
      applySnapshot(target)
      return true
    },
    redoSteps: (count) => {
      flushPending()
      const target = history.redoMany(count, currentSnapshot(), Date.now())
      if (!target) return false
      applySnapshot(target)
      return true
    },
    beginTransaction: () => {
      flushPending()
      // معاملة قائمة (لم تُغلق لسبب ما) تُمدَّد بدل أن نفقد لقطة بدايتها
      transactionBefore ??= currentSnapshot()
    },
    endTransaction: () => {
      const before = transactionBefore
      transactionBefore = null
      if (before) {
        record(before)
        syncHistoryFlags()
      }
    },
    }
  })

  // تسجيل التاريخ: نراقب تغيّر العقد/الوصلات (المحتوى فقط) ونجمع الدفعة المتزامنة في خطوة واحدة
  store.subscribe((state, previous) => {
    if (applyingHistory) return
    if (state.nodes === previous.nodes && state.edges === previous.edges) return
    const before: CanvasSnapshot = { nodes: previous.nodes, edges: previous.edges }
    if (snapshotsEqual(before, { nodes: state.nodes, edges: state.edges })) return // تحديد/قياس فقط
    if (transactionBefore) return // داخل معاملة: تُسجَّل عند endTransaction
    if (pendingBefore === null) {
      pendingBefore = before
      queueMicrotask(() => {
        flushPending()
        const { canUndo, canRedo } = store.getState()
        if (canUndo !== history.canUndo || canRedo !== history.canRedo) {
          store.setState({ canUndo: history.canUndo, canRedo: history.canRedo })
        }
      })
    }
  })

  return store
}
