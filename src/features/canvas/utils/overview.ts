import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { getAbsolutePosition } from './group-utils'
import { blockedIds as findBlocked, hasDependencyLoop } from './dependencies'
import { dueState, todayKey, type DueKey } from './due-dates'
import { getDueDate, getStatus, isLocked } from './card-flags'
import { nodeLabel } from './outline'
import { isDone, summarizeProgress, type Progress } from './progress'

export interface GroupOverview {
  id: string
  label: string
  cards: number
  progress: Progress
}

/** نظرة شاملة على اللوحة تُحسب من البيانات الحالية فقط (لا حقول جديدة ولا تخزين). */
export interface Overview {
  cards: number
  groups: GroupOverview[]
  status: { none: number; doing: number; done: number }
  progress: Progress
  checklist: { done: number; total: number }
  connections: number
  /** بطاقات لا يصلها أي سهم؛ مرشّحة للربط أو الحذف */
  unconnectedIds: string[]
  locked: number
  /** غير منجزة وموعدها قبل اليوم / اليوم أو خلال 3 أيام (للتحديد بنقرة) */
  overdueIds: string[]
  soonIds: string[]
  /** بطاقات تنتظر بطاقة تحجبها */
  blockedIds: string[]
  /** اعتماديات تدور في حلقة (لا شيء فيها يمكن أن يبدأ) */
  dependencyLoop: boolean
  tags: Array<{ tag: string; count: number }>
}

const TOP_TAGS = 6

export function buildOverview(nodes: readonly CanvasNode[], edges: readonly CanvasEdge[], today: DueKey = todayKey()): Overview {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  const cards = nodes.filter((node) => node.type !== 'group')
  const status = { none: 0, doing: 0, done: 0 }
  let locked = 0
  let checklistDone = 0
  let checklistTotal = 0
  const tagCounts = new Map<string, number>()
  const overdueIds: string[] = []
  const soonIds: string[] = []
  for (const card of cards) {
    status[getStatus(card)] += 1
    if (isLocked(card)) locked += 1
    if (card.type === 'checklist') {
      checklistTotal += card.data.items.length
      checklistDone += card.data.items.filter((item) => item.done).length
    }
    const due = getDueDate(card)
    if (due !== null) {
      const state = dueState(due, isDone(card), today)
      if (state === 'overdue') overdueIds.push(card.id)
      else if (state === 'today' || state === 'soon') soonIds.push(card.id)
    }
    for (const tag of card.data.tags) tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1)
  }

  const connected = new Set<string>()
  for (const edge of edges) {
    connected.add(edge.source)
    connected.add(edge.target)
  }

  const members = new Map<string, CanvasNode[]>()
  for (const card of cards) {
    if (card.parentId === undefined) continue
    members.set(card.parentId, [...(members.get(card.parentId) ?? []), card])
  }
  const groups = nodes
    .filter((node) => node.type === 'group')
    .sort((a, b) => {
      const pa = getAbsolutePosition(a, byId)
      const pb = getAbsolutePosition(b, byId)
      return pa.y - pb.y || pa.x - pb.x
    })
    .map((group) => {
      const list = members.get(group.id) ?? []
      return { id: group.id, label: nodeLabel(group), cards: list.length, progress: summarizeProgress(list) }
    })

  return {
    cards: cards.length,
    groups,
    status,
    progress: summarizeProgress(cards),
    checklist: { done: checklistDone, total: checklistTotal },
    connections: edges.length,
    unconnectedIds: cards.filter((card) => !connected.has(card.id)).map((card) => card.id),
    locked,
    overdueIds,
    soonIds,
    blockedIds: [...findBlocked(nodes, edges)],
    dependencyLoop: hasDependencyLoop(nodes, edges),
    tags: [...tagCounts]
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
      .slice(0, TOP_TAGS),
  }
}
