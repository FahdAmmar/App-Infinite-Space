import type { CanvasNode } from '../types/nodes'
import { getDueDate, getStatus } from './card-flags'
import { nodeLabel } from './outline'

/**
 * ما يظهر في معاينة بطاقة عند التمرير على رابط [[ ]] إليها: عنوانها وبداية نصها ووسومها وحالتها وموعدها.
 * نصّ خام مقصوص (لا Markdown مرسوم)، فالمعاينة تبقى خفيفة ولا تحتاج مكوّن العرض الكامل.
 */
export interface CardPreview {
  kind: CanvasNode['type']
  title: string
  snippet: string
  tags: string[]
  status: ReturnType<typeof getStatus>
  due: string | null
}

export const PREVIEW_SNIPPET_MAX = 160

function bodyOf(node: CanvasNode): string {
  switch (node.type) {
    case 'sticky':
    case 'text':
      return node.data.content
    case 'link':
    case 'image':
      return node.data.description
    case 'checklist':
      return node.data.items.map((item) => `${item.done ? '✓' : '○'} ${item.text}`).join('  ')
    default:
      return ''
  }
}

export function cardPreview(node: CanvasNode): CardPreview {
  const flat = bodyOf(node).replace(/\s+/g, ' ').trim()
  return {
    kind: node.type,
    title: nodeLabel(node),
    snippet: flat.length > PREVIEW_SNIPPET_MAX ? `${flat.slice(0, PREVIEW_SNIPPET_MAX - 1)}…` : flat,
    tags: node.data.tags.slice(0, 4),
    status: getStatus(node),
    due: getDueDate(node),
  }
}
