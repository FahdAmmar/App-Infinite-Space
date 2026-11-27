import type { CanvasNode } from '../types/nodes'
import { nodeLabel } from './outline'
import { cardTexts, extractWikiTargets, linkableName, normalizeLinkName, parseWikiTarget, resolveLocalCard } from './wiki-links'

/**
 * الارتباطات العكسية القادمة من مساحات أخرى: بطاقة في مساحة «أفكار» كتبت [[الكتب/قراءة]] تظهر في بطاقة «قراءة» داخل مساحة «الكتب».
 *
 * لا حقل جديد ولا فهرس محفوظ: الرابط نص داخل البطاقة، ونبني الفهرس في الذاكرة من لوحات المساحات الأخرى عند الطلب،
 * فلا يمكن أن يبقى فهرس قديم يشير إلى رابط حُذف. القاعدة نفسها لحل الاسم المحلي (الأقدم يفوز عند تكرار الاسم).
 */

/** سقف الأسطر المعروضة في اللوحة: الأمر مرجع للتنقل لا تقرير كامل. */
export const EXTERNAL_BACKLINK_LIMIT = 30

export interface ExternalSource {
  id: string
  name: string
  nodes: readonly CanvasNode[]
}

export interface ExternalMention {
  workspaceId: string
  workspaceName: string
  cardId: string
  label: string
}

/** مفتاح الوجهة: اسم المساحة واسم البطاقة بعد التطبيع (فاصل \u0000 لا يظهر في الأسماء) */
export function targetKey(workspaceName: string, cardName: string): string {
  return `${normalizeLinkName(workspaceName)}\u0000${normalizeLinkName(cardName)}`
}

export type CrossLinkIndex = ReadonlyMap<string, readonly ExternalMention[]>

/**
 * يبني فهرس «الوجهة ← من يذكرها» لمساحة واحدة: يمرّ مرة واحدة على بطاقاتها ونصوصها.
 * الروابط المحلية (بلا اسم مساحة) لا تدخل الفهرس: لها قسم «مذكورة في» الموجود.
 * بطاقة تكرر الرابط نفسه مرات تظهر مرة واحدة.
 */
export function indexCrossLinks(source: ExternalSource): CrossLinkIndex {
  const index = new Map<string, ExternalMention[]>()
  for (const node of source.nodes) {
    const keys = new Set<string>()
    for (const text of cardTexts(node)) {
      if (!text.includes('[[')) continue // فحص رخيص قبل التعبير النمطي
      for (const raw of extractWikiTargets(text)) {
        const target = parseWikiTarget(raw)
        if (target.workspace !== null) keys.add(targetKey(target.workspace, target.card))
      }
    }
    if (keys.size === 0) continue
    const mention: ExternalMention = { workspaceId: source.id, workspaceName: source.name, cardId: node.id, label: nodeLabel(node) }
    for (const key of keys) {
      const list = index.get(key)
      if (list) list.push(mention)
      else index.set(key, [mention])
    }
  }
  return index
}

/**
 * من يذكر هذه البطاقة من مساحات أخرى؟
 * شرطان: للبطاقة اسم يمكن ربطه، وهذا الاسم يحلّ إليها هي (عند تكرار الاسم يشير الرابط إلى الأقدم فقط، فلا ننسب إلينا ما ليس لنا).
 * `indexes` مرتبة بالأهمية (الأحدث تعديلاً أولاً)، والمساحة الحالية لا تدخل فيها.
 */
export function findExternalBacklinks(
  current: { workspaceName: string; nodeId: string; nodes: readonly CanvasNode[] },
  indexes: readonly CrossLinkIndex[],
  limit: number = EXTERNAL_BACKLINK_LIMIT,
): ExternalMention[] {
  const card = current.nodes.find((node) => node.id === current.nodeId)
  if (!card) return []
  const name = linkableName(card)
  if (name === '' || resolveLocalCard(current.nodes, name) !== card.id) return []
  const key = targetKey(current.workspaceName, name)
  const out: ExternalMention[] = []
  for (const index of indexes) {
    for (const mention of index.get(key) ?? []) {
      out.push(mention)
      if (out.length >= limit) return out
    }
  }
  return out
}
