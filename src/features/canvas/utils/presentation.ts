import type { CanvasNode } from '../types/nodes'
import { getNodeSize } from './group-utils'
import { t } from '@/i18n'

export interface SlideRect {
  x: number
  y: number
  width: number
  height: number
}

/** ترتيب القراءة: صفوف من الأعلى إلى الأسفل، وداخل الصف من اليسار إلى اليمين. */
function readingOrder(groups: CanvasNode[]): CanvasNode[] {
  const sorted = [...groups].sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x)
  const rows: CanvasNode[][] = []
  for (const group of sorted) {
    const row = rows[rows.length - 1]
    const first = row?.[0]
    if (row && first && group.position.y - first.position.y < getNodeSize(first).height / 2) row.push(group)
    else rows.push([group])
  }
  return rows.flatMap((row) => row.sort((a, b) => a.position.x - b.position.x))
}

/**
 * ترتيب العرض: المجموعات فقط. الأصل ترتيب القراءة: مجموعتان تُعدّان في صف واحد إن كان فرق أعلاهما أقل من نصف
 * ارتفاع أول مجموعة في الصف، فلا يقلب انزياح بسيط بين مجموعتين متجاورتين ترتيب الشرائح.
 * وإن رتّب المستخدم الشرائح يدوياً (حقل slide) سبقت المرتَّبة يدوياً بحسب رقمها، ثم يتبعها ما لم يُرتَّب بترتيب القراءة
 * (مجموعة جديدة تُضاف في النهاية لا في وسط عرض مرتّب). تساوي الأرقام (مجموعة منسوخة) يُحسم بترتيب القراءة.
 */
export function orderSlides(nodes: readonly CanvasNode[]): CanvasNode[] {
  const ordered = readingOrder(nodes.filter((node) => node.type === 'group'))
  const manual = (node: CanvasNode): number => (node.type === 'group' && node.data.slide !== undefined ? node.data.slide : Number.POSITIVE_INFINITY)
  // الفرز مستقر في JavaScript: التساوي يُبقي ترتيب القراءة
  return ordered.sort((a, b) => {
    const left = manual(a)
    const right = manual(b)
    return left === right ? 0 : left < right ? -1 : 1
  })
}

/** هل لهذه الشريحة ملاحظات متحدث؟ */
export function hasSlideNotes(group: CanvasNode): boolean {
  return group.type === 'group' && (group.data.notes ?? '').trim() !== ''
}

/** المدة المنقضية بصيغة m:ss (أو h:mm:ss بعد الساعة) لمؤقت العرض. */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const pad = (value: number): string => String(value).padStart(2, '0')
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`
}

/** إطار الشريحة على اللوحة (المجموعات لا تتداخل ولا تتداخل، فموضعها مطلق). */
export function slideRect(group: CanvasNode): SlideRect {
  const { width, height } = getNodeSize(group)
  return { x: group.position.x, y: group.position.y, width, height }
}

/** عنوان الشريحة: اسم المجموعة، أو «Slide N» إن كان فارغاً. */
export function slideTitle(group: CanvasNode, index: number): string {
  const label = group.type === 'group' ? group.data.label.trim() : ''
  return label === '' ? t('Slide {index}', { index: index + 1 }) : label
}

export type SlideStep = 1 | -1 | 'first' | 'last'

/** الشريحة التالية دون التفاف (آخر شريحة تبقى آخر شريحة): عرض يعود فجأة للأول يربك الجمهور. */
export function stepSlide(index: number, count: number, step: SlideStep): number {
  if (count <= 0) return 0
  if (step === 'first') return 0
  if (step === 'last') return count - 1
  return Math.min(count - 1, Math.max(0, index + step))
}
