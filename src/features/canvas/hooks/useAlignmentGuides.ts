import { useCallback, useRef, useState } from 'react'
import { useReactFlow, type XYPosition } from '@xyflow/react'
import { useCanvasStoreApi } from '@/stores/canvas-store-context'
import type { CanvasNode } from '../types/nodes'
import { collapsedGroupIds, isHiddenMember } from '../utils/group-collapse'
import type * as Guides from '../utils/alignment-guides'
import type { GuideLine, GuideResult, Rect } from '../utils/alignment-guides'
import { getAbsolutePosition, getNodeSize } from '../utils/group-utils'

const NO_GUIDES: readonly GuideLine[] = []

type GuidesModule = typeof Guides
let guidesModule: GuidesModule | null = null

/**
 * حساب الخطوط يُحمَّل كسولاً (ويُسخَّن عند الخمول، انظر lazy-panels): نحو كيلوبايت ونصف لا يلزم قبل أول سحب،
 * فلا نحمّل به حزمة المحرر الحرجة. قبل اكتمال التحميل يعمل السحب بلا خطوط، ولا يتعطل شيء.
 */
export const loadAlignmentGuides = (): Promise<GuidesModule> => import('../utils/alignment-guides').then((module) => (guidesModule = module))

function sameLines(a: readonly GuideLine[], b: readonly GuideLine[]): boolean {
  return a.length === b.length && a.every((line, i) => {
    const other = b[i]
    return other !== undefined && other.axis === line.axis && other.position === line.position && other.from === line.from && other.to === line.to
  })
}

/**
 * خطوط المحاذاة أثناء سحب البطاقات.
 *
 * عند بدء السحب نلتقط مستطيلات البطاقات الأخرى مرة واحدة (لا تتحرك أثناء السحب)، فتكلفة كل حركة مقارنة خطية بلا بناء خرائط.
 * أثناء السحب نرسم الخطوط فقط؛ الالتقاط الفعلي (الإزاحة) يُطبَّق عند الإفلات داخل معاملة السحب نفسها،
 * فيبقى السحب والالتقاط خطوة تراجع واحدة ولا يتصارع الالتقاط مع حركة المؤشر.
 */
export function useAlignmentGuides() {
  const api = useCanvasStoreApi()
  const flow = useReactFlow()
  const [lines, setLines] = useState<readonly GuideLine[]>(NO_GUIDES)
  const others = useRef<Rect[]>([])
  const parents = useRef<Map<string, XYPosition>>(new Map())

  const begin = useCallback(
    (dragged: readonly CanvasNode[]) => {
      void loadAlignmentGuides().catch(() => undefined)
      const ids = new Set(dragged.map((node) => node.id))
      const { nodes } = api.getState()
      const byId = new Map(nodes.map((node) => [node.id, node]))
      parents.current = new Map(nodes.filter((node) => node.type === 'group').map((group) => [group.id, group.position]))
      // المجموعات لا تُرشد (إطارات كبيرة تُنتج خطوطاً كثيرة بلا فائدة) وأبناء المجموعة المسحوبة يتحركون معها،
      // وأعضاء المجموعات المطوية مخفيون فلا يُرشد إلى ما لا يراه المستخدم
      const collapsed = collapsedGroupIds(nodes)
      others.current = nodes
        .filter((node) => !ids.has(node.id) && node.type !== 'group' && !(node.parentId !== undefined && ids.has(node.parentId)) && !isHiddenMember(node, collapsed))
        .map((node) => ({ ...getAbsolutePosition(node, byId), ...getNodeSize(node) }))
    },
    [api],
  )

  const movingRect = useCallback((dragged: readonly CanvasNode[]): Rect | null => {
    if (guidesModule === null) return null
    const ids = new Set(dragged.map((node) => node.id))
    const rects = dragged
      .filter((node) => node.parentId === undefined || !ids.has(node.parentId))
      .map((node): Rect => {
        const offset = node.parentId !== undefined ? parents.current.get(node.parentId) : undefined
        return { x: node.position.x + (offset?.x ?? 0), y: node.position.y + (offset?.y ?? 0), ...getNodeSize(node) }
      })
    return guidesModule.boundingRect(rects)
  }, [])

  const solve = useCallback(
    (dragged: readonly CanvasNode[]): GuideResult | null => {
      const rect = movingRect(dragged)
      if (guidesModule === null || rect === null || others.current.length === 0) return null
      return guidesModule.computeGuides(rect, others.current, guidesModule.GUIDE_THRESHOLD_PX / Math.max(flow.getZoom(), 0.01))
    },
    [flow, movingRect],
  )

  const move = useCallback(
    (dragged: readonly CanvasNode[]) => {
      const result = solve(dragged)
      const next = result?.lines ?? NO_GUIDES
      setLines((current) => (sameLines(current, next) ? current : next))
    },
    [solve],
  )

  /** ينهي السحب ويعيد المواضع المُلتقَطة (أو null إن لم توجد حافة قريبة) لتُطبَّق قبل إغلاق المعاملة */
  const finish = useCallback(
    (dragged: readonly CanvasNode[]): { id: string; position: XYPosition }[] | null => {
      setLines(NO_GUIDES)
      const result = solve(dragged)
      others.current = []
      if (result === null || (result.dx === 0 && result.dy === 0)) return null
      const ids = new Set(dragged.map((node) => node.id))
      // نبني من حالة المخزن لا من وسيط الحدث: هي المصدر الذي سيُحفظ
      return api
        .getState()
        .nodes.filter((node) => ids.has(node.id) && !(node.parentId !== undefined && ids.has(node.parentId)))
        .map((node) => ({ id: node.id, position: { x: node.position.x + result.dx, y: node.position.y + result.dy } }))
    },
    [api, solve],
  )

  return { lines, begin, move, finish }
}
