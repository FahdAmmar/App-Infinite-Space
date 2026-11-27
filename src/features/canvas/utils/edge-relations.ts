import type { CanvasEdgeData, EdgeRelation } from '../types/edges'

/**
 * مظهر مقترح لكل معنى: يُطبَّق عند اختيار المعنى فقط إن كانت الوصلة ما زالت بالمظهر الافتراضي (تدرج + خط متصل)،
 * فلا نمحو تخصيصاً أجراه المستخدم. الهدف أن يُقرأ المعنى من النظرة الأولى دون الاعتماد على اللون وحده
 * (النمط المتقطع للمعارضة، والنقطي للأمثلة، إضافة إلى أيقونة المعنى على الوصلة).
 */
type Look = Partial<Pick<CanvasEdgeData, 'color' | 'lineStyle' | 'arrow'>>

const LOOKS: Readonly<Record<EdgeRelation, Look>> = {
  blocks: {},
  supports: { color: 'green' },
  contradicts: { color: 'pink', lineStyle: 'dashed' },
  causes: { color: 'amber' },
  example: { color: 'blue', lineStyle: 'dotted' },
}

const isDefaultLook = (data: Pick<CanvasEdgeData, 'color' | 'lineStyle'>): boolean => data.color === 'gradient' && data.lineStyle === 'solid'

/** الحقول التي تتغير عند اختيار معنى (relation = undefined لوصلة عادية) */
export function relationPatch(relation: EdgeRelation | undefined, current: Pick<CanvasEdgeData, 'color' | 'lineStyle'>): Partial<CanvasEdgeData> {
  if (relation === undefined) return { relation: undefined }
  return isDefaultLook(current) ? { relation, ...LOOKS[relation] } : { relation }
}
