import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { todayKey } from './due-dates'
import { getAbsolutePosition } from './group-utils'
import { buildSearchContext, isAdvancedSearch, parseSearch } from './search-query'

/**
 * البحث في محتوى البطاقات. المطابقة بلا حساسية لحالة الأحرف ولا للتشكيل (الحركات والعلامات فوق الحروف):
 * «cafe» تجد «café»، والبحث بكلمة عربية يجد النص المشكَّل. يحدث ذلك بتطبيع الطرفين بالطريقة نفسها.
 */

/** تطبيع للمقارنة فقط (لا يُعرض): تفكيك الحروف المركّبة، حذف علاماتها، ثم أحرف صغيرة. */
export function normalizeForSearch(text: string): string {
  return text.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase()
}

function textFields(node: CanvasNode): string[] {
  switch (node.type) {
    case 'sticky':
    case 'text':
      return [node.data.title, node.data.content]
    case 'image':
      return [node.data.title, node.data.description, node.data.fileName]
    case 'link':
      return [node.data.title, node.data.description, node.data.url]
    case 'video':
      return [node.data.title, node.data.url]
    case 'shape':
      return [node.data.label]
    case 'checklist':
      return [node.data.title, ...node.data.items.map((item) => item.text)]
    case 'group':
      return [node.data.label]
  }
}

/**
 * معرّفات البطاقات المطابقة مرتبة من أعلى اللوحة إلى أسفلها (ثم من اليسار)، فيمشي المستخدم عليها بترتيب مقروء.
 *  - «#وسم» يطابق الوسوم فقط (جزء من الوسم يكفي).
 *  - غير ذلك: كل كلمة في الاستعلام يجب أن توجد في نص البطاقة أو وسومها (AND).
 */
export function findMatches(nodes: readonly CanvasNode[], query: string, edges: readonly CanvasEdge[] = [], today: string = todayKey()): string[] {
  const trimmed = query.trim()
  if (trimmed === '') return []

  // استعلام فيه مرشحات (status: due: has: …) يمر بالمسار المتقدم؛ النص العادي و«#وسم» وحده يبقيان كما كانا
  const parsed = parseSearch(trimmed, today)
  if (isAdvancedSearch(parsed)) {
    const context = buildSearchContext(edges, today)
    const terms = parsed.terms.map(normalizeForSearch)
    const tagTerms = parsed.tagTerms.map(normalizeForSearch)
    const byIdAdvanced = new Map(nodes.map((node) => [node.id, node]))
    const found: Array<{ id: string; x: number; y: number }> = []
    for (const node of nodes) {
      if (!parsed.predicates.every((predicate) => predicate(node, context))) continue
      const tags = node.data.tags.map(normalizeForSearch)
      if (!tagTerms.every((term) => tags.some((tag) => tag.includes(term)))) continue
      if (terms.length > 0) {
        const haystack = normalizeForSearch([...textFields(node), ...node.data.tags].join('\n'))
        if (!terms.every((term) => haystack.includes(term))) continue
      }
      const { x, y } = getAbsolutePosition(node, byIdAdvanced)
      found.push({ id: node.id, x, y })
    }
    return found.sort((a, b) => a.y - b.y || a.x - b.x).map((hit) => hit.id)
  }

  const tagMode = trimmed.startsWith('#')
  const needle = normalizeForSearch(tagMode ? trimmed.slice(1).trim() : trimmed)
  if (needle === '') return []
  const terms = needle.split(/\s+/)

  const byId = new Map(nodes.map((node) => [node.id, node]))
  const hits: Array<{ id: string; x: number; y: number }> = []
  for (const node of nodes) {
    const tags = node.data.tags.map(normalizeForSearch)
    const matched = tagMode
      ? tags.some((tag) => tag.includes(needle))
      : (() => {
          const haystack = normalizeForSearch([...textFields(node), ...node.data.tags].join('\n'))
          return terms.every((term) => haystack.includes(term))
        })()
    if (matched) {
      const { x, y } = getAbsolutePosition(node, byId)
      hits.push({ id: node.id, x, y })
    }
  }
  return hits.sort((a, b) => a.y - b.y || a.x - b.x).map((hit) => hit.id)
}
