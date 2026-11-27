import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { getDueDate, getStatus } from './card-flags'
import { addDays, SOON_DAYS, type DueKey } from './due-dates'
import { parseNaturalDate } from './natural-date'
import { cardTexts, extractWikiTargets } from './wiki-links'

/**
 * لغة بحث صغيرة فوق البحث النصي: كلمات عادية (AND) مع مرشحات بصيغة مفتاح:قيمة.
 *   status:done|doing|none|open      tag:وسم أو #وسم      type:sticky|text|link|checklist|shape|video|image|group
 *   due:today|overdue|soon|none|any|<7d|>2w|friday|2026-12-24     has:due|tag|link|image|connection
 * البادئة «-» تنفي المرشح (-has:connection = بطاقات بلا وصلات). كل المرشحات تجتمع بـ AND.
 * «due:<7d» = موعده خلال سبعة أيام من اليوم (ويشمل المتأخر)، و«due:>7d» = بعد سبعة أيام.
 * رمز بمفتاح غير معروف أو قيمة لا نفهمها (status:foo، أو رابط http://x) يبقى كلمة بحث عادية: لا مرشح يضيع بصمت.
 */
export interface SearchContext {
  today: DueKey
  /** بطاقات لها وصلة واحدة على الأقل */
  connected: ReadonlySet<string>
}

export type CardPredicate = (node: CanvasNode, context: SearchContext) => boolean

export interface ParsedSearch {
  /** كلمات النص (بعد التطبيع بيد المستدعي) */
  terms: string[]
  /** «#وسم» داخل الاستعلام المتقدم: جزء من الوسم يكفي */
  tagTerms: string[]
  predicates: CardPredicate[]
}

const STATUS_VALUES = new Set(['done', 'doing', 'none', 'open'])
const TYPE_ALIASES: Record<string, string> = { note: 'sticky', task: 'checklist', tasks: 'checklist', list: 'checklist', picture: 'image', url: 'link', youtube: 'video', frame: 'group' }
const TYPES = new Set(['sticky', 'text', 'link', 'checklist', 'shape', 'video', 'image', 'group'])

export function buildSearchContext(edges: readonly CanvasEdge[], today: DueKey): SearchContext {
  const connected = new Set<string>()
  for (const edge of edges) {
    connected.add(edge.source)
    connected.add(edge.target)
  }
  return { today, connected }
}

function duePredicate(value: string, today: DueKey): CardPredicate | null {
  if (value === 'none') return (node) => getDueDate(node) === null
  if (value === 'any') return (node) => getDueDate(node) !== null
  if (value === 'today') return (node) => getDueDate(node) === today
  if (value === 'overdue') return (node) => {
    const due = getDueDate(node)
    return due !== null && due < today && getStatus(node) !== 'done'
  }
  if (value === 'soon') return (node) => {
    const due = getDueDate(node)
    return due !== null && due >= today && due <= addDays(today, SOON_DAYS) && getStatus(node) !== 'done'
  }
  const relative = /^([<>])=?(\d+)([dw])?$/.exec(value)
  if (relative) {
    const days = Number(relative[2]) * (relative[3] === 'w' ? 7 : 1)
    const limit = addDays(today, days)
    return relative[1] === '<' ? (node) => {
      const due = getDueDate(node)
      return due !== null && due <= limit
    } : (node) => {
      const due = getDueDate(node)
      return due !== null && due > limit
    }
  }
  const exact = parseNaturalDate(value, today)
  return exact ? (node) => getDueDate(node) === exact.date : null
}

function hasPredicate(value: string): CardPredicate | null {
  switch (value) {
    case 'due':
      return (node) => getDueDate(node) !== null
    case 'tag':
    case 'tags':
      return (node) => node.data.tags.length > 0
    case 'link':
      return (node) => node.type === 'link' || cardTexts(node).some((text) => extractWikiTargets(text).length > 0)
    case 'image':
      return (node) => node.type === 'image'
    case 'connection':
    case 'connections':
      return (node, context) => context.connected.has(node.id)
    default:
      return null
  }
}

function filterPredicate(key: string, rawValue: string, today: DueKey): CardPredicate | null {
  const value = rawValue.toLowerCase()
  switch (key) {
    case 'status':
      if (!STATUS_VALUES.has(value)) return null
      return value === 'open' ? (node) => getStatus(node) !== 'done' : (node) => getStatus(node) === value
    case 'tag': {
      const needle = value.replace(/^#/, '')
      return needle === '' ? null : (node) => node.data.tags.some((tag) => tag.toLowerCase().includes(needle))
    }
    case 'type': {
      const type = TYPE_ALIASES[value] ?? value
      return TYPES.has(type) ? (node) => node.type === type : null
    }
    case 'due':
      return duePredicate(value, today)
    case 'has':
      return hasPredicate(value)
    default:
      return null
  }
}

export function parseSearch(raw: string, today: DueKey): ParsedSearch {
  const parsed: ParsedSearch = { terms: [], tagTerms: [], predicates: [] }
  for (const token of raw.trim().split(/\s+/)) {
    if (token === '') continue
    const match = /^(-?)(status|tag|type|due|has):(.+)$/i.exec(token)
    const predicate = match ? filterPredicate((match[2] ?? '').toLowerCase(), match[3] ?? '', today) : null
    if (match && predicate) {
      parsed.predicates.push(match[1] === '-' ? (node, context) => !predicate(node, context) : predicate)
    } else if (token.startsWith('#') && token.length > 1) {
      parsed.tagTerms.push(token.slice(1).toLowerCase())
    } else {
      parsed.terms.push(token)
    }
  }
  return parsed
}

/** هل في الاستعلام مرشح أو وسم صريح (فيستعمل البحث المتقدم)، أم هو نص عادي يبقى على المسار القديم؟ */
export function isAdvancedSearch(parsed: ParsedSearch): boolean {
  return parsed.predicates.length > 0
}
