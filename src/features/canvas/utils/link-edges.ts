import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { DEFAULT_EDGE_DATA } from './constants'
import { pickHandleSides } from './edge-utils'
import { buildNameIndex, cardTexts, extractWikiTargets, normalizeLinkName } from './wiki-links'

/**
 * خطوط الروابط: كل [[اسم بطاقة]] داخل نص بطاقة يشير إلى بطاقة أخرى في اللوحة نفسها يُرسم خطاً خفيفاً بينهما.
 * مشتقة بالكامل من النص وقت العرض، فلا حقل جديد في البيانات المحفوظة ولا أثر على التراجع أو التصدير،
 * وإن عُدّل النص أو حُذفت البطاقة الهدف اختفى الخط وحده بلا ترحيل.
 */

export const LINK_EDGE_PREFIX = 'link:'
/** سقف للخطوط المرسومة: لوحة بآلاف الروابط تصير غير مقروءة قبل أن تصير بطيئة */
export const MAX_LINK_EDGES = 1500

/** الأهداف الخام لكل بطاقة، تُحفظ بحسب كائن data نفسه: سحب بطاقة يغيّر موضعها لا data، فلا نعيد فحص النصوص كل إطار */
const rawCache = new WeakMap<object, readonly string[]>()

function rawTargets(node: CanvasNode): readonly string[] {
  const cached = rawCache.get(node.data)
  if (cached) return cached
  const found = new Set<string>()
  for (const text of cardTexts(node)) for (const raw of extractWikiTargets(text)) found.add(raw)
  const list = [...found]
  rawCache.set(node.data, list)
  return list
}

const pairKey = (a: string, b: string) => (a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`)

export function isLinkEdge(edge: Pick<CanvasEdge, 'type'>): boolean {
  return edge.type === 'wikilink'
}

/**
 * يشتق خطوط الروابط من نصوص البطاقات. تُستثنى المجموعات (بلا مقابض ولا تُوصل)، والإشارة إلى النفس،
 * والزوج الموصول أصلاً بوصلة حقيقية (لا نرسم خطاً ثانياً فوق الأول)، ويُدمج تكرار الرابط نفسه في خط واحد.
 */
export function deriveLinkEdges(nodes: readonly CanvasNode[], edges: readonly CanvasEdge[]): CanvasEdge[] {
  const index = buildNameIndex(nodes)
  const byId = new Map(nodes.map((node) => [node.id, node] as const))
  const connected = new Set<string>()
  for (const edge of edges) connected.add(pairKey(edge.source, edge.target))
  const seen = new Set<string>()
  const out: CanvasEdge[] = []
  for (const node of nodes) {
    if (node.type === 'group') continue
    for (const raw of rawTargets(node)) {
      const targetId = index.get(normalizeLinkName(raw))
      if (targetId === undefined || targetId === node.id) continue
      const target = byId.get(targetId)
      if (target === undefined || target.type === 'group') continue
      const key = `${node.id}\u0000${targetId}`
      if (seen.has(key) || connected.has(pairKey(node.id, targetId))) continue
      seen.add(key)
      const sides = pickHandleSides(node, target, byId)
      out.push({
        id: `${LINK_EDGE_PREFIX}${node.id}:${targetId}`,
        type: 'wikilink',
        source: node.id,
        target: targetId,
        sourceHandle: sides.sourceHandle,
        targetHandle: sides.targetHandle,
        selectable: false,
        focusable: false,
        deletable: false,
        reconnectable: false,
        data: { ...DEFAULT_EDGE_DATA, lineStyle: 'dotted', arrow: 'end', color: 'violet' },
      })
      if (out.length >= MAX_LINK_EDGES) return out
    }
  }
  return out
}
