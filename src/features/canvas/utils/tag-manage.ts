import type { CanvasNode } from '../types/nodes'
import { normalizeTag } from './tags'

/**
 * إدارة الوسوم على مستوى اللوحة كلها: إعادة تسمية (ودمج إن كان الاسم الجديد موجوداً) وحذف.
 * الوسوم لا تفرّق بين حالة الأحرف (مثل addTag وفلتر الوسم)، فنطابق بدونها.
 * الدوال نقية: تعيد مصفوفة عقد جديدة وعدد البطاقات التي تغيّرت، ولا تمسّ البطاقات التي لا تحمل الوسم.
 */
export interface TagEditResult {
  nodes: CanvasNode[]
  /** عدد البطاقات التي تغيّرت */
  changed: number
}

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()

function withTags<T extends CanvasNode>(node: T, tags: string[], now: number): T {
  return { ...node, data: { ...node.data, tags, updatedAt: now } } as T
}

/** الاسم الذي سيصير إليه الوسم بعد التطبيع، أو null إن كان فارغاً أو لم يتغير. */
export function nextTagName(from: string, raw: string): string | null {
  const to = normalizeTag(raw)
  return to === '' || to === from ? null : to
}

export function renameTagInNodes(nodes: readonly CanvasNode[], from: string, raw: string, now: number): TagEditResult {
  const to = normalizeTag(raw)
  if (to === '' || to === from) return { nodes: [...nodes], changed: 0 }
  let changed = 0
  const out = nodes.map((node) => {
    if (!node.data.tags.some((tag) => same(tag, from))) return node
    const next: string[] = []
    for (const tag of node.data.tags) {
      const mapped = same(tag, from) ? to : tag
      if (!next.some((existing) => same(existing, mapped))) next.push(mapped) // الدمج: وسم موجود مسبقاً لا يتكرر
    }
    changed += 1
    return withTags(node, next, now)
  })
  return { nodes: out, changed }
}

export function deleteTagFromNodes(nodes: readonly CanvasNode[], tag: string, now: number): TagEditResult {
  let changed = 0
  const out = nodes.map((node) => {
    if (!node.data.tags.some((existing) => same(existing, tag))) return node
    changed += 1
    return withTags(
      node,
      node.data.tags.filter((existing) => !same(existing, tag)),
      now,
    )
  })
  return { nodes: out, changed }
}
