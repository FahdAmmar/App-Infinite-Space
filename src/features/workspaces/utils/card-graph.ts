import type { CanvasNode } from '@/features/canvas/types/nodes'
import { nodeLabel } from '@/features/canvas/utils/outline'
import { buildNameIndex, cardTexts, extractWikiTargets, normalizeLinkName, parseWikiTarget, resolveLocalCard } from '@/features/canvas/utils/wiki-links'
import type { MapWorkspace } from './idea-map'

/**
 * «خريطة البطاقات»: كل بطاقة عقدة، وكل وصلة حقيقية أو رابط [[…]] بين بطاقتين خط. تشمل كل المساحات،
 * فيظهر الرابط العابر للمساحات [[مساحة/بطاقة]] خطاً بين بطاقتين في مساحتين. مشتقة من اللوحات المحفوظة وقت الفتح؛ لا يُخزَّن منها شيء.
 * المجموعات (إطارات) لا تدخل الخريطة: هي حاويات لا أفكار. رابط لا يُحل إلى بطاقة موجودة لا يرسم خطاً (يبقى مكسوراً في موضعه).
 */

export const GRAPH_CARD_CAP = 300

export type GraphLinkKind = 'connection' | 'link'

export interface GraphCard {
  /** `${workspaceId}:${nodeId}`: معرّف فريد عبر المساحات (النسخ والنقل قد يكرران معرّف البطاقة) */
  key: string
  workspaceId: string
  nodeId: string
  label: string
  /** عدد الخطوط المتصلة بالبطاقة؛ يحدد حجمها وأولويتها حين تُقصّ الخريطة */
  degree: number
}

export interface GraphLink {
  from: string
  to: string
  kind: GraphLinkKind
}

export interface CardGraph {
  cards: GraphCard[]
  links: GraphLink[]
  /** كم بطاقة أُسقطت لأن عددها فاق السقف (الأقل ارتباطاً أولاً) */
  omitted: number
}

export const cardKey = (workspaceId: string, nodeId: string) => `${workspaceId}:${nodeId}`

/** مفتاح الزوج بلا اتجاه: وصلة ورابط بين البطاقتين نفسيهما يُرسمان خطاً واحداً (الوصلة الحقيقية تغلب) */
const pairKey = (a: string, b: string) => (a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`)

export interface BuildCardGraphOptions {
  /** تضمين البطاقات بلا أي خط (الافتراضي: تُستبعد، فالخريطة عن الصلات) */
  includeUnlinked?: boolean
  cap?: number
}

export function buildCardGraph(workspaces: readonly MapWorkspace[], options: BuildCardGraphOptions = {}): CardGraph {
  const cap = options.cap ?? GRAPH_CARD_CAP
  // عند تشابه اسمين تفوز أول مساحة في القائمة (المستدعي يرتبها بالأحدث تعديلاً)، كما في خريطة المساحات وفتح الرابط
  const byName = new Map<string, MapWorkspace>()
  for (const workspace of workspaces) {
    const key = normalizeLinkName(workspace.name)
    if (!byName.has(key)) byName.set(key, workspace)
  }

  const labels = new Map<string, { workspaceId: string; nodeId: string; label: string }>()
  for (const workspace of workspaces) {
    for (const node of workspace.nodes) {
      if (node.type === 'group') continue
      labels.set(cardKey(workspace.id, node.id), { workspaceId: workspace.id, nodeId: node.id, label: nodeLabel(node) })
    }
  }
  const isCard = (node: CanvasNode | undefined): node is CanvasNode => node !== undefined && node.type !== 'group'

  const links = new Map<string, GraphLink>()
  const add = (from: string, to: string, kind: GraphLinkKind) => {
    if (from === to || !labels.has(from) || !labels.has(to)) return
    const key = pairKey(from, to)
    const existing = links.get(key)
    if (existing === undefined || (existing.kind === 'link' && kind === 'connection')) links.set(key, { from, to, kind })
  }

  for (const workspace of workspaces) {
    const byId = new Map(workspace.nodes.map((node) => [node.id, node] as const))
    for (const edge of workspace.edges ?? []) {
      if (isCard(byId.get(edge.source)) && isCard(byId.get(edge.target))) add(cardKey(workspace.id, edge.source), cardKey(workspace.id, edge.target), 'connection')
    }
    const localIndex = buildNameIndex(workspace.nodes)
    for (const node of workspace.nodes) {
      if (node.type === 'group') continue
      const seen = new Set<string>()
      for (const text of cardTexts(node)) {
        for (const raw of extractWikiTargets(text)) {
          if (seen.has(raw)) continue
          seen.add(raw)
          // الاسم الكامل يُحل محلياً أولاً (كالمحرر)، ثم «مساحة/بطاقة»
          const local = localIndex.get(normalizeLinkName(raw))
          if (local !== undefined) {
            if (isCard(byId.get(local))) add(cardKey(workspace.id, node.id), cardKey(workspace.id, local), 'link')
            continue
          }
          const target = parseWikiTarget(raw)
          if (target.workspace === null) continue
          const other = byName.get(normalizeLinkName(target.workspace))
          if (other === undefined) continue
          const cardId = resolveLocalCard(other.nodes, target.card)
          if (cardId !== null && isCard(other.nodes.find((candidate) => candidate.id === cardId))) {
            add(cardKey(workspace.id, node.id), cardKey(other.id, cardId), 'link')
          }
        }
      }
    }
  }

  const degree = new Map<string, number>()
  for (const link of links.values()) {
    degree.set(link.from, (degree.get(link.from) ?? 0) + 1)
    degree.set(link.to, (degree.get(link.to) ?? 0) + 1)
  }
  let cards: GraphCard[] = [...labels.entries()]
    .map(([key, info]) => ({ key, ...info, degree: degree.get(key) ?? 0 }))
    .filter((card) => options.includeUnlinked === true || card.degree > 0)
  // ترتيب ثابت: الأكثر ارتباطاً أولاً ثم بالمفتاح، فتبقى الخريطة هي نفسها عند كل فتح
  cards.sort((a, b) => b.degree - a.degree || a.key.localeCompare(b.key))
  const omitted = Math.max(0, cards.length - cap)
  if (omitted > 0) cards = cards.slice(0, cap)
  const kept = new Set(cards.map((card) => card.key))
  const keptLinks = [...links.values()].filter((link) => kept.has(link.from) && kept.has(link.to)).sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to))
  return { cards, links: keptLinks, omitted }
}
