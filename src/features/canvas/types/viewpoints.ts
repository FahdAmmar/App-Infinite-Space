/**
 * مشهد محفوظ: مكان مسمّى على اللوحة (إزاحة وتكبير) يُرجع إليه بنقرة، كإشارة مرجعية للكاميرا.
 * يُحفظ مع اللوحة (لا مع التراجع: تغيير العرض ليس تحريراً للمحتوى).
 */
export interface Viewpoint {
  id: string
  name: string
  x: number
  y: number
  zoom: number
}
