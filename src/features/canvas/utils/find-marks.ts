import type { CanvasNode } from '../types/nodes'

/**
 * ملف مستقل عن find.ts عمداً: المحرر يستورد هذه الدالة ساكناً، أما find.ts (مطابقة النص والتطبيع) فيُحمَّل عند فتح شريط البحث فقط.
 * جمعهما في ملف واحد يُدخل وحدة البحث كلها في حزمة المحرر الحرجة، وميزانيتها بلا هامش.
 */
export const FIND_MATCH_CLASS = 'is-find-match'

/**
 * يوسم كل بطاقة مطابقة للبحث بصنف يُبرزها على اللوحة (حلقة)، فيرى المستخدم كل النتائج معاً لا واحدة في كل مرة.
 * نسخ جديدة للمطابقة فقط (كإخفات الوسوم): المخزن والحفظ والتراجع لا يعرفون هذا الوسم.
 */
export function markFindMatches(nodes: readonly CanvasNode[], ids: ReadonlySet<string>): CanvasNode[] {
  if (ids.size === 0) return nodes as CanvasNode[]
  return nodes.map((node) => (ids.has(node.id) ? { ...node, className: node.className ? `${node.className} ${FIND_MATCH_CLASS}` : FIND_MATCH_CLASS } : node))
}
