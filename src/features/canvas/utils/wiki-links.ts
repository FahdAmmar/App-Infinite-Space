import type { CanvasNode } from '../types/nodes'
import { nodeLabel } from './outline'

/**
 * روابط الأفكار بالاسم: [[عنوان البطاقة]] داخل نص أي بطاقة تشير إلى بطاقة أخرى في اللوحة نفسها،
 * و[[اسم المساحة/عنوان البطاقة]] تشير إلى بطاقة في مساحة أخرى.
 *
 * لا حقل جديد في البيانات المحفوظة: الرابط نص عادي داخل البطاقة، والوجهة تُحسب من الأسماء وقت العرض.
 * لذلك يبقى إصدار الصيغة كما هو، وتنفتح المساحات القديمة والجديدة بلا ترحيل، وإن حُذفت البطاقة الهدف
 * أو غُيّر اسمها يظهر الرابط «غير محلول» بدل أن يشير إلى شيء خاطئ بصمت.
 */

export const WIKI_MAX_LENGTH = 120
const WIKI_PATTERN = /\[\[([^[\]\n]{1,120})\]\]/g

/** تطبيع الاسم للمقارنة: بلا حساسية للحالة ولا للمسافات المتكررة. */
export function normalizeLinkName(raw: string): string {
  return raw.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase()
}

/** اسم البطاقة الذي يُربط به (عنوانها، أو نص الشكل/المجموعة)؛ فارغ إن لم يكن لها اسم أو احتوى أقواساً مربعة (لا يمكن كتابته رابطاً). */
export function linkableName(node: CanvasNode): string {
  const raw = node.type === 'shape' || node.type === 'group' ? node.data.label : node.data.title
  const name = raw.replace(/\s+/g, ' ').trim()
  return /[[\]]/.test(name) || name.length > WIKI_MAX_LENGTH ? '' : name
}

/** نصوص البطاقة التي تُفحص بحثاً عن روابط. */
export function cardTexts(node: CanvasNode): string[] {
  switch (node.type) {
    case 'sticky':
    case 'text':
      return [node.data.title, node.data.content]
    case 'link':
    case 'image':
      return [node.data.title, node.data.description]
    case 'checklist':
      return [node.data.title, ...node.data.items.map((item) => item.text)]
    case 'video':
      return [node.data.title]
    case 'shape':
    case 'group':
      return [node.data.label]
  }
}

export function extractWikiTargets(text: string): string[] {
  const out: string[] = []
  for (const match of text.matchAll(WIKI_PATTERN)) {
    const raw = (match[1] ?? '').trim()
    if (raw !== '') out.push(raw)
  }
  return out
}

export interface WikiTarget {
  /** اسم المساحة إن كُتب الرابط بصيغة «مساحة/بطاقة»، وإلا null */
  workspace: string | null
  card: string
}

export function parseWikiTarget(raw: string): WikiTarget {
  const slash = raw.indexOf('/')
  if (slash > 0) {
    const workspace = raw.slice(0, slash).trim()
    const card = raw.slice(slash + 1).trim()
    if (workspace !== '' && card !== '') return { workspace, card }
  }
  return { workspace: null, card: raw.trim() }
}

export type NameIndex = ReadonlyMap<string, string>

const indexCache = new WeakMap<readonly CanvasNode[], NameIndex>()

/** فهرس الاسم المطبَّع ← معرّف البطاقة. عند تكرار الاسم تفوز الأقدم إنشاءً (ثم المعرّف) فيبقى الحل ثابتاً. يُحفظ لكل مصفوفة عقد. */
export function buildNameIndex(nodes: readonly CanvasNode[]): NameIndex {
  const cached = indexCache.get(nodes)
  if (cached) return cached
  const best = new Map<string, CanvasNode>()
  for (const node of nodes) {
    const key = normalizeLinkName(linkableName(node))
    if (key === '') continue
    const current = best.get(key)
    if (!current || node.data.createdAt < current.data.createdAt || (node.data.createdAt === current.data.createdAt && node.id < current.id)) best.set(key, node)
  }
  const index = new Map([...best].map(([key, node]) => [key, node.id]))
  indexCache.set(nodes, index)
  return index
}

/** معرّف البطاقة التي يشير إليها النص (اسمها كاملاً) داخل هذه اللوحة، أو null. */
export function resolveLocalCard(nodes: readonly CanvasNode[], raw: string): string | null {
  return buildNameIndex(nodes).get(normalizeLinkName(raw)) ?? null
}

export type WikiResolution = { kind: 'local'; id: string } | { kind: 'workspace'; workspace: string; card: string } | { kind: 'missing'; name: string }

export function resolveWikiTarget(nodes: readonly CanvasNode[], raw: string): WikiResolution {
  const local = resolveLocalCard(nodes, raw)
  if (local !== null) return { kind: 'local', id: local }
  const target = parseWikiTarget(raw)
  if (target.workspace !== null) return { kind: 'workspace', workspace: target.workspace, card: target.card }
  return { kind: 'missing', name: target.card }
}

export interface WikiMention {
  id: string
  label: string
}

export interface NodeMentions {
  /** بطاقات تذكر هذه البطاقة برابط [[…]] (الروابط الواردة) */
  mentionedIn: WikiMention[]
  /** روابط [[…]] داخل هذه البطاقة: الوجهة المحلية إن وُجدت، وإلا الاسم غير المحلول */
  mentions: Array<{ raw: string; resolution: WikiResolution }>
}

/** الروابط الواردة والصادرة لبطاقة واحدة. تُحسب عند الطلب فقط (عند فتح الخصائص)، لا في كل رسم. */
export function getNodeMentions(nodeId: string, nodes: readonly CanvasNode[]): NodeMentions {
  const mentionedIn: WikiMention[] = []
  const mentions: NodeMentions['mentions'] = []
  const seenOut = new Set<string>()
  for (const node of nodes) {
    const raws = new Set<string>()
    for (const text of cardTexts(node)) for (const raw of extractWikiTargets(text)) raws.add(raw)
    if (raws.size === 0) continue
    if (node.id === nodeId) {
      for (const raw of raws) {
        const key = normalizeLinkName(raw)
        if (seenOut.has(key)) continue
        seenOut.add(key)
        const resolution = resolveWikiTarget(nodes, raw)
        if (resolution.kind === 'local' && resolution.id === nodeId) continue // إشارة إلى نفسها لا تفيد
        mentions.push({ raw, resolution })
      }
      continue
    }
    if ([...raws].some((raw) => resolveLocalCard(nodes, raw) === nodeId)) mentionedIn.push({ id: node.id, label: nodeLabel(node) })
  }
  return { mentionedIn, mentions }
}

export interface WikiSuggestion {
  id: string
  name: string
}

/** اقتراحات أثناء كتابة [[…: ما يبدأ بالنص أولاً ثم ما يحتويه، دون البطاقة الحالية وبلا أسماء مكررة. */
export function suggestCards(nodes: readonly CanvasNode[], query: string, excludeId: string | null, limit = 6): WikiSuggestion[] {
  const needle = normalizeLinkName(query)
  const seen = new Set<string>()
  const starts: WikiSuggestion[] = []
  const contains: WikiSuggestion[] = []
  for (const node of nodes) {
    if (node.id === excludeId) continue
    const name = linkableName(node)
    const key = normalizeLinkName(name)
    if (key === '' || seen.has(key)) continue
    if (needle !== '' && !key.includes(needle)) continue
    seen.add(key)
    ;(key.startsWith(needle) ? starts : contains).push({ id: node.id, name })
  }
  const byName = (a: WikiSuggestion, b: WikiSuggestion) => a.name.localeCompare(b.name)
  return [...starts.sort(byName), ...contains.sort(byName)].slice(0, limit)
}

/** هل المؤشر داخل «[[…» مفتوحة؟ يعيد موضع بدايتها والنص المكتوب بعدها. */
export function wikiQueryAt(text: string, caret: number): { start: number; query: string } | null {
  const match = /\[\[([^[\]\n]{0,120})$/.exec(text.slice(0, caret))
  return match ? { start: match.index, query: match[1] ?? '' } : null
}

/** يستبدل «[[نص» المفتوحة باسم البطاقة المختارة مغلقاً بـ ]]، ويعيد النص الجديد وموضع المؤشر بعد الرابط. */
export function applyWikiSuggestion(text: string, caret: number, start: number, name: string): { text: string; caret: number } {
  const after = text.slice(caret)
  const rest = after.startsWith(']]') ? after.slice(2) : after // لا نكرر الإغلاق إن وُجد
  const link = `[[${name}]]`
  return { text: text.slice(0, start) + link + rest, caret: start + link.length }
}
