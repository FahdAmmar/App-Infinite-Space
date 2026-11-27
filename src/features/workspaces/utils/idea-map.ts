import type { CanvasEdge } from '@/features/canvas/types/edges'
import type { CanvasNode } from '@/features/canvas/types/nodes'
import { cardTexts, extractWikiTargets, normalizeLinkName, parseWikiTarget, resolveLocalCard } from '@/features/canvas/utils/wiki-links'

/**
 * «خريطة الأفكار»: مساحات العمل عقد، والروابط [[مساحة/بطاقة]] بينها حواف. مشتقة من اللوحات المحفوظة وقت الفتح؛ لا يُخزَّن منها شيء.
 * رابط إلى مساحة موجودة تحسب حافة (resolved إن وُجدت البطاقة الهدف)، ورابط إلى اسم مساحة غير موجود لا يحسب شيئاً (هو رابط مكسور لا حافة).
 * الروابط داخل المساحة نفسها (بلا اسم مساحة) ليست جزءاً من هذه الخريطة: لها «روابط الأفكار» داخل المحرر.
 */
export interface MapWorkspace {
  id: string
  name: string
  nodes: readonly CanvasNode[]
  /** الوصلات الحقيقية (اختيارية): تحتاجها خريطة البطاقات فقط، أما خريطة المساحات فتكتفي بالروابط النصية */
  edges?: readonly CanvasEdge[]
}

export interface MapEdge {
  from: string
  to: string
  /** عدد الروابط من المساحة المصدر إلى الهدف */
  count: number
  /** كم منها يشير إلى بطاقة موجودة فعلاً */
  resolved: number
}

export interface IdeaMap {
  edges: MapEdge[]
  /** روابط واردة إلى كل مساحة (من مساحات أخرى) */
  incoming: ReadonlyMap<string, number>
}

export function buildIdeaMap(workspaces: readonly MapWorkspace[]): IdeaMap {
  // عند تشابه اسمين تفوز أول مساحة في القائمة (المستدعي يرتبها بالأحدث تعديلاً)، كما يفعل فتح الرابط
  const byName = new Map<string, MapWorkspace>()
  for (const workspace of workspaces) {
    const key = normalizeLinkName(workspace.name)
    if (!byName.has(key)) byName.set(key, workspace)
  }
  const edges = new Map<string, MapEdge>()
  const incoming = new Map<string, number>()
  for (const source of workspaces) {
    for (const node of source.nodes) {
      for (const text of cardTexts(node)) {
        for (const raw of extractWikiTargets(text)) {
          const { workspace: targetName, card } = parseWikiTarget(raw)
          if (targetName === null) continue
          const target = byName.get(normalizeLinkName(targetName))
          if (!target || target.id === source.id) continue
          const key = `${source.id}\u0000${target.id}`
          const edge = edges.get(key) ?? { from: source.id, to: target.id, count: 0, resolved: 0 }
          edge.count += 1
          if (resolveLocalCard(target.nodes, card) !== null) edge.resolved += 1
          edges.set(key, edge)
          incoming.set(target.id, (incoming.get(target.id) ?? 0) + 1)
        }
      }
    }
  }
  return { edges: [...edges.values()].sort((a, b) => b.count - a.count || a.from.localeCompare(b.from) || a.to.localeCompare(b.to)), incoming }
}

export interface PlacedWorkspace {
  id: string
  x: number
  y: number
  radius: number
}

/** توزيع دائري ثابت (لا عشوائية): الأكثر ارتباطاً أولاً. حجم الدائرة من عدد البطاقات (مقيّد). */
export function layoutIdeaMap(workspaces: readonly { id: string; cardCount: number }[], map: IdeaMap, size = 520): PlacedWorkspace[] {
  const degree = new Map<string, number>()
  for (const edge of map.edges) {
    degree.set(edge.from, (degree.get(edge.from) ?? 0) + edge.count)
    degree.set(edge.to, (degree.get(edge.to) ?? 0) + edge.count)
  }
  const ordered = [...workspaces].sort((a, b) => (degree.get(b.id) ?? 0) - (degree.get(a.id) ?? 0) || a.id.localeCompare(b.id))
  const center = size / 2
  const orbit = size / 2 - 60
  const maxCards = Math.max(1, ...ordered.map((workspace) => workspace.cardCount))
  return ordered.map((workspace, index) => {
    const angle = (index / Math.max(1, ordered.length)) * Math.PI * 2 - Math.PI / 2
    const single = ordered.length === 1
    return {
      id: workspace.id,
      x: single ? center : center + Math.cos(angle) * orbit,
      y: single ? center : center + Math.sin(angle) * orbit,
      radius: 14 + Math.round((workspace.cardCount / maxCards) * 14),
    }
  })
}
