import type { Edge } from '@xyflow/react'

/**
 * نموذج الوصلات. كل وصلة من نوع واحد ('connection') وبياناتها تصف شكلها فقط؛
 * أما نقطتا البداية والنهاية فيحسبهما React Flow من موضع العقدتين، فتتبعهما الوصلة أثناء السحب تلقائياً.
 */

export const EDGE_COLOR_IDS = ['gradient', 'violet', 'pink', 'blue', 'green', 'amber', 'neutral'] as const
export type EdgeColorId = (typeof EDGE_COLOR_IDS)[number]

export const EDGE_CURVES = ['curved', 'straight', 'step'] as const
export type EdgeCurve = (typeof EDGE_CURVES)[number]

export const EDGE_LINE_STYLES = ['solid', 'dashed', 'dotted'] as const
export type EdgeLineStyle = (typeof EDGE_LINE_STYLES)[number]

/** 'end' سهم عند الهدف، 'start' عند المصدر، 'both' الاثنان، 'none' خط بلا أسهم */
export const EDGE_ARROWS = ['end', 'start', 'both', 'none'] as const
export type EdgeArrow = (typeof EDGE_ARROWS)[number]

/**
 * معنى الوصلة. الغياب = وصلة عادية.
 * 'blocks': المصدر يجب أن يُنجز قبل الهدف (اعتمادية، لها أثر على الحالة والمسار الحرج).
 * البقية معانٍ دلالية للتفكير فقط، لا أثر لها على الحالة: supports يدعم، contradicts يعارض،
 * causes يؤدي إلى، example مثال على.
 */
export const EDGE_RELATIONS = ['blocks', 'supports', 'contradicts', 'causes', 'example'] as const
export type EdgeRelation = (typeof EDGE_RELATIONS)[number]

export type CanvasEdgeData = {
  curve: EdgeCurve
  lineStyle: EdgeLineStyle
  arrow: EdgeArrow
  color: EdgeColorId
  label: string
  relation?: EdgeRelation
}

/**
 * 'connection' وصلة حقيقية محفوظة. 'wikilink' خط مشتق من رابط [[…]] داخل نص بطاقة: يُحسب وقت العرض ولا يدخل المخزن
 * ولا الحفظ ولا التراجع، ولا يُحدَّد ولا يُحذف (الحذف يكون بتعديل النص). انظر utils/link-edges.ts.
 */
export type CanvasEdge = Edge<CanvasEdgeData, 'connection' | 'wikilink'>

/** جهات المقابض الأربع في كل عقدة */
export const HANDLE_SIDES = ['top', 'right', 'bottom', 'left'] as const
export type HandleSide = (typeof HANDLE_SIDES)[number]
