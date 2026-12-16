import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type MouseEvent, type PointerEvent } from 'react'
import {
  Background,
  BackgroundVariant,
  ConnectionLineType,
  ConnectionMode,
  MiniMap,
  ReactFlow,
  type Connection,
  type FinalConnectionState,
  type OnConnectEnd,
  type OnConnectStart,
  useStore,
  type OnNodeDrag,
  type ReactFlowProps,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import '../styles/canvas.css'
import { LazyOnOpen } from '@/components/ui/LazyOnOpen'
import { FindBar } from './FindBar'
import { ImagePreviewDialog } from './ImagePreviewDialog'
import { useUiStore } from '@/stores/ui-store'
import { selectSelectedCount } from '@/stores/canvas-selectors'
import { useCanvasStore, useCanvasStoreApi } from '@/stores/canvas-store-context'
import { useCanvasCommands } from '../hooks/useCanvasCommands'
import { useCardLink } from '../hooks/useCardLink'
import { useLongPress } from '../hooks/useLongPress'
import { useCanvasShortcuts } from '../hooks/useCanvasShortcuts'
import { useAlignmentGuides } from '../hooks/useAlignmentGuides'
import { useImagePaste } from '../hooks/useImagePaste'
import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { STICKY_COLORS, ZOOM_LIMITS } from '../utils/constants'
import { isIntentionalDrag } from '../utils/connected-card'
import { resolveFocus, viewDimming } from '../utils/focus-branch'
import { dimEdgesWhere, dimNodesWhere } from '../utils/tag-filter'
import { markFindMatches } from '../utils/find-marks'
import type { deriveLinkEdges } from '../utils/link-edges'
import { hideCollapsedMembers, hideEdgesOfHidden } from '../utils/group-collapse'
import { applyReplay } from '../utils/replay'
import { checkConnection, isHandleSide, rejectedDropReason } from '../utils/edge-utils'
import { eventClientPoint } from '../utils/event-point'
import { setLastPointer } from '../utils/pointer-tracker'
import { labelScale } from '../utils/semantic-zoom'
import type { MenuTarget } from '../utils/context-menu'
import { AlignmentGuides } from './AlignmentGuides'
import type { OpenMenu } from './CanvasContextMenu'
import { CreationDock } from './CreationDock'
import { loadOutlinePanel, loadPresentationMode, loadPropertiesPanel, preloadEditorPanels } from './lazy-panels'
import { SelectionToolbar } from './SelectionToolbar'
import { ToolPalette } from './ToolPalette'
import { ZoomControls } from './ZoomControls'
import { edgeTypes } from './edges/edge-types'
import { nodeTypes } from './nodes/node-types'
import { t } from '@/i18n'

// تحميل عند الطلب (انظر موضع الاستخدام أدناه)
// نصيحة اللوحة الفارغة لا يتوقف عليها أول رسم: تُحمَّل كسولاً (ميزانية حزمة المحرر بلا هامش)

const EmptyCanvasHint = lazy(() => import('./EmptyCanvasHint').then((module) => ({ default: module.EmptyCanvasHint })))
const EditorPills = lazy(() => import('./EditorPills').then((module) => ({ default: module.EditorPills })))
const OverviewPanel = lazy(() => import('./OverviewPanel').then((module) => ({ default: module.OverviewPanel })))
// قائمة السياق لا تظهر إلا بالطلب، فلا تُثقل الرسم الأول
const CanvasContextMenu = lazy(() => import('./CanvasContextMenu').then((module) => ({ default: module.CanvasContextMenu })))
const ReplayBar = lazy(() => import('./ReplayBar').then((module) => ({ default: module.ReplayBar })))
const ReviewPanel = lazy(() => import('./ReviewPanel').then((module) => ({ default: module.ReviewPanel })))
const TimelinePanel = lazy(() => import('./TimelinePanel').then((module) => ({ default: module.TimelinePanel })))
const HistoryPanel = lazy(() => import('./HistoryPanel').then((module) => ({ default: module.HistoryPanel })))
// لوحة الخصائص تحمل محررات كل أنواع البطاقات (نحو ألف سطر): تُؤجَّل إلى أول تحديد وتُسخَّن عند الخمول (ميزانية حجم حزمة المحرر)
const PropertiesPanel = lazy(loadPropertiesPanel)
const OutlinePanel = lazy(loadOutlinePanel)
const PresentationMode = lazy(loadPresentationMode)

const minimapNodeColor = (node: CanvasNode): string => {
  if (node.type === 'sticky') return STICKY_COLORS[node.data.color].bg
  if (node.type === 'group') return STICKY_COLORS[node.data.color].border
  if (node.type === 'shape') return STICKY_COLORS[node.data.color].bg
  return 'var(--c-line)'
}

/** هل في الحدث ملفات؟ (السحب من نظام الملفات؛ لا نعترض سحب نص أو عناصر الصفحة) */
function hasFiles(event: DragEvent): boolean {
  return Array.from(event.dataTransfer.types).includes('Files')
}

/**
 * نصوص مساعدة قارئ الشاشة للوحة (React Flow يقرأها عند التركيز على عنصر بلوحة المفاتيح).
 * نصف ما يفعله تطبيقنا فعلاً: الأسهم تحرّك، Enter/Space تحدد، Delete تحذف، والوصل بأداة C أو من المقابض.
 */
const ARIA_LABELS = {
  'node.a11yDescription.default':
    t('Press Enter or Space to select this card. With a card selected, use the arrow keys to move it, Delete to remove it, F2 to edit its text, and C to connect it to another card.'),
  'node.a11yDescription.keyboardDisabled': t('Press Enter or Space to select this card.'),
  'node.a11yDescription.ariaLiveMessage': ({ direction, x, y }: { direction: string; x: number; y: number }) =>
    t('Card moved {direction}. New position: {x}, {y}.', { direction, x: Math.round(x), y: Math.round(y) }),
  'edge.a11yDescription.default': t('Press Enter or Space to select this connection. Press Delete to remove it.'),
  'controls.ariaLabel': t('Canvas controls'),
  'minimap.ariaLabel': t('Canvas minimap'),
} as const

const SNAP_GRID: [number, number] = [20, 20]

const PLACEMENT_TOOLS = ['sticky', 'text', 'link', 'checklist', 'shape', 'group'] as const

function isPlacementTool(tool: string): tool is (typeof PLACEMENT_TOOLS)[number] {
  return PLACEMENT_TOOLS.some((candidate) => candidate === tool)
}

/**
 * اللوحة اللانهائية: React Flow مضبوط وفق تفاعلات المواصفات.
 * - السحب على الخلفية يحرّك اللوحة؛ Shift+سحب يحدد مجموعة؛ المسافة+سحب تحرّك مؤقتاً.
 * - أداة اليد تعطّل تحريك العقد وتحديدها (تنقّل فقط)؛ أداة الوصل تعطّل التحديد لأن النقر فيها يختار طرفي الوصلة.
 * - المقابض (النقاط على جوانب البطاقة) تُسحب لإنشاء وصلة؛ وضع الوصل «loose» يسمح بالوصل من أي مقبض إلى أي مقبض.
 * - النقر المزدوج على الخلفية أو على جسم مجموعة ينشئ ورقة (لذلك عُطّل تكبير النقر المزدوج الافتراضي).
 * - الحذف عبر أوامرنا (deleteKeyCode معطّل) كي تُطبَّق قواعد المجموعات والوصلات في مكان واحد.
 */
export function CanvasEditor() {
  const api = useCanvasStoreApi()
  const commands = useCanvasCommands()
  useCanvasShortcuts(commands)
  useImagePaste(commands)
  useCardLink(commands)
  useEffect(() => preloadEditorPanels(), [])
  // لوحة الخصائص أول ما يحتاجه من يحدد بطاقة؛ حزمتها صغيرة، فنطلبها فور فتح المحرر لا عند الخمول كي لا تتأخر عند أول تحديد
  useEffect(() => {
    void loadPropertiesPanel().catch(() => undefined)
  }, [])

  const nodes = useCanvasStore((state) => state.nodes)
  const edges = useCanvasStore((state) => state.edges)
  const tagFilter = useCanvasStore((state) => state.tagFilter)
  const overviewOpen = useCanvasStore((state) => state.overviewOpen)
  const reviewOpen = useCanvasStore((state) => state.reviewOpen)
  const timelineOpen = useCanvasStore((state) => state.timelineOpen)
  const historyOpen = useCanvasStore((state) => state.historyOpen)
  const outlineOpen = useCanvasStore((state) => state.outlineOpen)
  const hasSelection = useCanvasStore((state) => state.nodes.some((node) => node.selected) || state.edges.some((edge) => edge.selected))
  const focusId = useCanvasStore((state) => state.focusId)
  // أثناء العرض التقديمي: الواجهة المحيطة مخفية والتحرير معطّل (انظر PresentationMode)
  const presenting = useCanvasStore((state) => state.presentation !== null)
  // أثناء تصفية وسم أو التركيز على فرع نمرّر إلى React Flow نسخاً مخفّتة؛ المخزن والبيانات المحفوظة لا تتغير، وبدون أيٍّ منهما لا كلفة إضافية.
  // الفرع يُحسب فقط حين يكون التركيز فعّالاً (وبطاقته موجودة)
  const dimming = useMemo(() => viewDimming(tagFilter, resolveFocus(nodes, edges, focusId)), [nodes, edges, tagFilter, focusId])
  // أعضاء المجموعات المطوية ووصلاتهم تُخفى عند الرسم فقط (group-collapse.ts): المخزن والحفظ والتراجع لا يعرفون «المخفي»
  const findMatchIds = useCanvasStore((state) => state.findMatchIds)
  const findMatchSet = useMemo(() => new Set(findMatchIds), [findMatchIds])
  const shownNodes = useMemo(() => hideCollapsedMembers(markFindMatches(dimming === null ? nodes : dimNodesWhere(nodes, dimming), findMatchSet)), [nodes, dimming, findMatchSet])
  // خطوط روابط [[…]]: اختيارية، تُشتق من النصوص وتُلحق بالوصلات قبل التعتيم والإخفاء كي تتبع تصفية الوسوم والمجموعات المطوية.
  // لا تدخل المخزن: لا حفظ ولا تراجع ولا تصدير، وعند إيقاف الخيار لا كلفة (مصفوفة فارغة)
  const showLinkEdges = useUiStore((state) => state.showLinkEdges)
  // منطق الاشتقاق يُحمَّل عند أول تفعيل فقط (ميزانية حزمة المحرر ممتلئة)؛ قبل وصوله لا خطوط، وبعده يعمل كأنه مستورد ساكناً
  const [deriveLinks, setDeriveLinks] = useState<typeof deriveLinkEdges | null>(null)
  useEffect(() => {
    if (!showLinkEdges || deriveLinks !== null) return
    let cancelled = false
    void import('../utils/link-edges').then((module) => {
      if (!cancelled) setDeriveLinks(() => module.deriveLinkEdges)
    })
    return () => {
      cancelled = true
    }
  }, [showLinkEdges, deriveLinks])
  const linkEdges = useMemo(() => (showLinkEdges && !presenting && deriveLinks !== null ? deriveLinks(nodes, edges) : []), [showLinkEdges, presenting, deriveLinks, nodes, edges])
  const shownEdges = useMemo(() => {
    const all = linkEdges.length === 0 ? edges : [...edges, ...linkEdges]
    return hideEdgesOfHidden(dimming === null ? all : dimEdgesWhere(all, nodes, dimming), nodes)
  }, [edges, linkEdges, nodes, dimming])
  const replayStep = useCanvasStore((state) => state.replayStep)
  const replayed = useMemo(() => applyReplay(shownNodes, shownEdges, replayStep), [shownNodes, shownEdges, replayStep])
  const tool = useCanvasStore((state) => state.tool)
  const minimapVisible = useCanvasStore((state) => state.minimapVisible)
  // تحديد متعدد: نخفي مقابض الحجم والوصل عن البطاقات المحددة (ازدحام بصري، والإجراء المقصود هو التحريك الجماعي)
  const multiSelected = useCanvasStore((state) => selectSelectedCount(state) > 1)
  const applyNodeChanges = useCanvasStore((state) => state.applyNodeChanges)
  const applyEdgeChanges = useCanvasStore((state) => state.applyEdgeChanges)
  const theme = useUiStore((state) => state.theme)
  const snapToGrid = useUiStore((state) => state.snapToGrid)
  // عند التصغير الشديد تكبر عناوين المجموعات كي تبقى مقروءة (انظر semantic-zoom.ts)
  const groupLabelScale = useStore((state) => labelScale(state.transform[2]))
  const [connecting, setConnecting] = useState(false)
  const [fileDragOver, setFileDragOver] = useState(false)
  const [menu, setMenu] = useState<OpenMenu | null>(null)
  // نفكّك الكائن: دوال الخطّاف ثابتة الهوية، أما الكائن نفسه فيتغير مع كل تحديث للخطوط ولا نريد إعادة بناء المعالجات أثناء السحب
  const { lines: guideLines, begin: beginGuides, move: moveGuides, finish: finishGuides } = useAlignmentGuides()
  // العرض المحفوظ يُقرأ مرة واحدة عند الفتح؛ بعدها React Flow هو صاحب العرض ونحفظ ما ينتهي إليه
  const [initialViewport] = useState(() => api.getState().viewport)

  const handlePaneClick = useCallback(
    (event: MouseEvent) => {
      const state = api.getState()
      if (isPlacementTool(state.tool)) {
        commands.addNodeAtPoint(state.tool, { x: event.clientX, y: event.clientY })
      } else if (state.tool === 'connect') {
        state.setConnectSource(null)
      }
    },
    [api, commands],
  )

  const handleNodeClick = useCallback(
    (event: MouseEvent, node: CanvasNode) => {
      const state = api.getState()
      if (state.tool === 'connect') {
        const result = state.clickConnect(node.id)
        if (result.status === 'rejected') useUiStore.getState().pushToast('error', result.reason)
        return
      }
      // المجموعة تغطي مساحة كبيرة: النقر عليها بأداة إنشاء يجب أن يضع العنصر داخلها لا أن يُبتلع
      if (isPlacementTool(state.tool) && node.type === 'group') {
        commands.addNodeAtPoint(state.tool, { x: event.clientX, y: event.clientY })
      }
    },
    [api, commands],
  )

  const handleDoubleClick = useCallback(
    (event: MouseEvent<HTMLDivElement>) => {
      if (api.getState().tool === 'hand') return
      // المقصود الخلفية الفارغة أو جسم المجموعة؛ العقد واللوحات العائمة تتجاهل (وشريط عنوان المجموعة يوقف الحدث بنفسه)
      if (!(event.target instanceof Element)) return
      if (!event.target.classList.contains('react-flow__pane') && !event.target.classList.contains('group-body')) return
      commands.addNodeAtPoint('sticky', { x: event.clientX, y: event.clientY })
    },
    [api, commands],
  )

  // الوصلة التي يُسحب طرفها الآن: تُستثنى من فحص «المكررة» كي يمكن نقل طرفها إلى مقبض آخر في العقدة نفسها
  const reconnectingRef = useRef<string | null>(null)

  const handleReconnect = useCallback(
    (oldEdge: CanvasEdge, connection: Connection) => {
      const result = api.getState().reconnectEdge(oldEdge.id, connection)
      if (!result.ok) useUiStore.getState().pushToast('error', result.reason)
    },
    [api],
  )

  const handleConnect = useCallback(
    (connection: Connection) => {
      const result = api.getState().connectNodes(connection)
      if (!result.ok) useUiStore.getState().pushToast('error', result.reason)
    },
    [api],
  )

  const isValidConnection = useCallback(
    (connection: Connection | CanvasEdge) => {
      const state = api.getState()
      const others = state.edges.filter((edge) => edge.id !== reconnectingRef.current)
      return checkConnection(state.nodes, others, connection.source, connection.target).ok
    },
    [api],
  )

  // React Flow يرفض الإفلات غير الصالح على بطاقة بصمت (isValidConnection)، فنشرح السبب هنا بعد انتهاء السحب
  const explainRejectedDrop = useCallback(
    (state: FinalConnectionState, fixedNodeId: string, draggedEnd: 'source' | 'target', ignoreEdgeId: string | null) => {
      if (state.isValid !== false || !state.toNode) return
      const { nodes: allNodes, edges: allEdges } = api.getState()
      const others = allEdges.filter((edge) => edge.id !== ignoreEdgeId)
      const reason = rejectedDropReason(allNodes, others, fixedNodeId, state.toNode.id, draggedEnd)
      if (reason) useUiStore.getState().pushToast('error', reason)
    },
    [api],
  )

  // أين بدأ سحب المقبض (بكسل الشاشة): نقرة بسيطة على المقبض لا يجب أن تُنشئ بطاقة
  const connectStartRef = useRef<{ x: number; y: number } | null>(null)

  const handleConnectStart = useCallback<OnConnectStart>((event) => {
    setConnecting(true)
    connectStartRef.current = eventClientPoint(event)
  }, [])

  const handleConnectEnd = useCallback<OnConnectEnd>(
    (event, state) => {
      setConnecting(false)
      const start = connectStartRef.current
      connectStartRef.current = null
      if (!state.fromNode) return
      if (state.toNode) {
        // السحب بدأ من مقبض مصدر: البطاقة الهدف تصبح target، وإلا فالعكس
        explainRejectedDrop(state, state.fromNode.id, state.fromHandle?.type === 'target' ? 'source' : 'target', null)
        return
      }
      // إفلات على لوحة فارغة: بطاقة جديدة موصولة (إن كان سحباً مقصوداً من مقبض معروف)
      const end = eventClientPoint(event)
      const side = state.fromHandle?.id
      if (start && end && isHandleSide(side) && isIntentionalDrag(start, end)) {
        commands.addConnectedNode(state.fromNode.id, side, end)
      }
    },
    [commands, explainRejectedDrop],
  )

  const handleReconnectEnd = useCallback<NonNullable<ReactFlowProps<CanvasNode, CanvasEdge>['onReconnectEnd']>>(
    (_event, edge, handleType, state) => {
      reconnectingRef.current = null
      // الطرف المسحوب هو handleType؛ الطرف الآخر ثابت
      explainRejectedDrop(state, handleType === 'source' ? edge.target : edge.source, handleType, edge.id)
    },
    [explainRejectedDrop],
  )

  // بعد السحب نعيد تقييم عضوية المجموعات للعقد التي حُرِّكت
  // السحب كله (وما يتبعه من تغيير العضوية) خطوة تراجع واحدة لا مئات الخطوات
  const handleNodeDragStart = useCallback<OnNodeDrag<CanvasNode>>(
    (_event, _node, dragged) => {
      api.getState().beginTransaction()
      beginGuides(dragged)
    },
    [api, beginGuides],
  )

  const handleNodeDrag = useCallback<OnNodeDrag<CanvasNode>>(
    (_event, _node, dragged) => {
      moveGuides(dragged)
    },
    [moveGuides],
  )

  // الالتقاط بالإفلات داخل المعاملة نفسها (خطوة تراجع واحدة)؛ مع «الالتقاط للشبكة» تتولى الشبكة المحاذاة فلا نزاحمها
  const finishDrag = useCallback(
    (dragged: readonly CanvasNode[]) => {
      const placements = finishGuides(dragged)
      if (placements !== null && !useUiStore.getState().snapToGrid) api.getState().moveNodes(placements)
      api.getState().reconcileMembership(dragged.map((node) => node.id))
      api.getState().endTransaction()
    },
    [api, finishGuides],
  )

  const handleNodeDragStop = useCallback<OnNodeDrag<CanvasNode>>(
    (_event, _node, dragged) => finishDrag(dragged),
    [finishDrag],
  )

  const handleSelectionDragStart = useCallback(
    (_event: unknown, dragged: CanvasNode[]) => {
      api.getState().beginTransaction()
      beginGuides(dragged)
    },
    [api, beginGuides],
  )

  const handleSelectionDrag = useCallback(
    (_event: unknown, dragged: CanvasNode[]) => {
      moveGuides(dragged)
    },
    [moveGuides],
  )

  const handleSelectionDragStop = useCallback((_event: unknown, dragged: CanvasNode[]) => finishDrag(dragged), [finishDrag])

  // قائمة النقر الأيمن: تُحدَّد البطاقة المنقورة أولاً إن لم تكن ضمن التحديد، فتنطبق الأوامر على ما يراه المستخدم محدداً
  const openMenu = useCallback(
    (target: MenuTarget, point: { x: number; y: number }) => {
      const state = api.getState()
      if (state.presentation !== null) return
      if (target.kind === 'node' && !state.nodes.some((node) => node.id === target.id && node.selected)) state.selectNodes([target.id])
      if (target.kind === 'edge') state.selectEdge(target.id)
      setMenu({ target, point })
    },
    [api],
  )
  const closeMenu = useCallback(() => setMenu(null), [])

  const handleContextMenu = useCallback(
    (event: Pick<globalThis.MouseEvent, 'clientX' | 'clientY' | 'preventDefault'>, target: MenuTarget) => {
      event.preventDefault() // بدل قائمة المتصفح
      openMenu(target, { x: event.clientX, y: event.clientY })
    },
    [openMenu],
  )

  // اللمس: الضغط المطوّل على بطاقة أو على الخلفية يفتح القائمة نفسها
  const longPress = useLongPress(
    useCallback(
      (point: { x: number; y: number }, element: Element) => {
        const nodeElement = element.closest('.react-flow__node')
        const nodeId = nodeElement?.getAttribute('data-id')
        if (nodeId) openMenu({ kind: 'node', id: nodeId }, point)
        else if (element.classList.contains('react-flow__pane')) openMenu({ kind: 'pane' }, point)
      },
      [openMenu],
    ),
  )

  const handlePointerMove = useCallback((event: PointerEvent) => {
    setLastPointer({ x: event.clientX, y: event.clientY })
  }, [])

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    if (!hasFiles(event)) return
    event.preventDefault() // بدونه يرفض المتصفح الإفلات
    event.dataTransfer.dropEffect = 'copy'
    setFileDragOver(true)
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    if (!hasFiles(event)) return
    event.preventDefault()
    setFileDragOver(false)
    void commands.addImages(Array.from(event.dataTransfer.files), { x: event.clientX, y: event.clientY })
  }

  return (
    <div
      className="canvas-root relative h-full w-full"
      data-tool={tool}
      data-presenting={presenting ? '' : undefined}
      data-connecting={connecting}
      data-multi-select={multiSelected}
      data-file-drag={fileDragOver}
      style={{ '--label-scale': groupLabelScale } as CSSProperties}
      onPointerDown={longPress.onPointerDown}
      onPointerMove={(event) => {
        handlePointerMove(event)
        longPress.onPointerMove(event)
      }}
      onPointerUp={longPress.onPointerUp}
      onPointerCancel={longPress.onPointerCancel}
      onPointerLeave={() => setLastPointer(null)}
      onDoubleClick={handleDoubleClick}
      onDragOver={handleDragOver}
      onDragLeave={(event) => {
        // نتجاهل مغادرة العناصر الداخلية؛ المقصود الخروج من اللوحة كلها
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
        setFileDragOver(false)
      }}
      onDrop={handleDrop}
    >
      <ReactFlow
        nodes={replayed.nodes}
        edges={replayed.edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={applyNodeChanges}
        onEdgesChange={applyEdgeChanges}
        onConnect={handleConnect}
        onConnectStart={handleConnectStart}
        onConnectEnd={handleConnectEnd}
        isValidConnection={isValidConnection}
        connectionMode={ConnectionMode.Loose}
        connectionLineType={ConnectionLineType.Bezier}
        connectionLineStyle={{ stroke: 'var(--edge-to)', strokeWidth: 2.5, strokeLinecap: 'round' }}
        onPaneClick={handlePaneClick}
        onPaneContextMenu={(event) => handleContextMenu(event, { kind: 'pane' })}
        onNodeContextMenu={(event, node) => handleContextMenu(event, { kind: 'node', id: node.id })}
        onEdgeContextMenu={(event, edge) => handleContextMenu(event, { kind: 'edge', id: edge.id })}
        onSelectionContextMenu={(event, selected) => {
          const first = selected[0]
          if (first) handleContextMenu(event, { kind: 'node', id: first.id })
        }}
        onNodeClick={handleNodeClick}
        onNodeDragStart={handleNodeDragStart}
        onNodeDrag={handleNodeDrag}
        onNodeDragStop={handleNodeDragStop}
        onSelectionDragStart={handleSelectionDragStart}
        onSelectionDrag={handleSelectionDrag}
        onSelectionDragStop={handleSelectionDragStop}
        onMoveEnd={(_event, viewport) => api.getState().setViewport(viewport)}
        colorMode={theme}
        minZoom={ZOOM_LIMITS.min}
        maxZoom={ZOOM_LIMITS.max}
        defaultViewport={initialViewport}
        zoomOnDoubleClick={false}
        nodesDraggable={!presenting && tool !== 'hand' && tool !== 'connect'}
        nodesConnectable={!presenting && tool !== 'hand'}
        elementsSelectable={!presenting && tool !== 'hand' && tool !== 'connect'}
        // سحب طرف وصلة لنقلها يعمل بأداة التحديد فقط (اليد والوصل لهما معنى آخر للسحب)
        edgesReconnectable={!presenting && tool === 'select'}
        onReconnectStart={(_event, edge) => {
          reconnectingRef.current = edge.id
        }}
        onReconnect={handleReconnect}
        onReconnectEnd={handleReconnectEnd}
        // نتسامح مع اهتزاز بسيط أثناء النقر كي لا يتحول النقر إلى سحب بالخطأ
        nodeDragThreshold={3}
        // Two snap steps make one background grid cell (gap=40)
        snapToGrid={snapToGrid}
        snapGrid={SNAP_GRID}
        paneClickDistance={3}
        selectionKeyCode="Shift"
        multiSelectionKeyCode={['Meta', 'Control', 'Shift']}
        deleteKeyCode={null}
        // لا نرسم إلا العناصر الظاهرة: يبقي اللوحات الكبيرة سلسة
        onlyRenderVisibleElements
        ariaLabelConfig={ARIA_LABELS}
        proOptions={{ hideAttribution: false }}
        attributionPosition="bottom-left"
      >
        <Background variant={BackgroundVariant.Lines} gap={40} />
        <AlignmentGuides lines={guideLines} />
        {minimapVisible && !presenting && (
          <MiniMap<CanvasNode>
            pannable
            zoomable
            nodeColor={minimapNodeColor}
            nodeBorderRadius={3}
            ariaLabel={t('Canvas minimap')}
            // فوق مجموعة التحكم السفلية (وأعلى منها تحت 1100px حيث ترتفع المجموعة فوق الـ dock كي لا يتقاطعا).
            // على الهاتف تبقى المجموعة في صف واحد (انظر ZoomControls)، فلا نحتاج ارتفاعاً إضافياً
            className="mb-[68px]! max-[1100px]:mb-[152px]!"
          />
        )}
        {!presenting && (
          <>
            <ToolPalette />
            <CreationDock commands={commands} />
            <ZoomControls commands={commands} />
            {/* شارات عابرة (تنسيب، وسم، تركيز، رجوع، قائمة البدء): لا يتوقف عليها أول رسم، فتُحمَّل في حزمة منفصلة بعده */}
            <Suspense fallback={null}>
              <EditorPills commands={commands} />
            </Suspense>
            <SelectionToolbar commands={commands} />
          </>
        )}
        <LazyOnOpen open={presenting}>
          <PresentationMode />
        </LazyOnOpen>
      </ReactFlow>
      {!presenting && (
        <>
          <LazyOnOpen open={hasSelection}>
            <PropertiesPanel commands={commands} />
          </LazyOnOpen>
          <FindBar commands={commands} />
          <LazyOnOpen open={outlineOpen}>
            <OutlinePanel commands={commands} />
          </LazyOnOpen>
          {/* لوحتان تُفتحان نادراً: تُحمَّلان عند أول فتح فقط، فلا تثقلان حزمة المحرر (ميزانية الحجم). تُخزَّنان مسبقاً للعمل دون اتصال. */}
          <Suspense fallback={null}>
            {overviewOpen && <OverviewPanel commands={commands} />}
            {reviewOpen && <ReviewPanel commands={commands} />}
            {replayStep !== null && <ReplayBar />}
            {timelineOpen && <TimelinePanel commands={commands} />}
            {historyOpen && <HistoryPanel />}
          </Suspense>
          <Suspense fallback={null}>
            <EmptyCanvasHint commands={commands} />
          </Suspense>
        </>
      )}
      <ImagePreviewDialog />
      {menu !== null && (
        <Suspense fallback={null}>
          <CanvasContextMenu menu={menu} commands={commands} onClose={closeMenu} />
        </Suspense>
      )}
      {fileDragOver && (
        <div aria-hidden="true" className="drop-overlay">
          {t('Drop images to add them')}
        </div>
      )}
    </div>
  )
}
