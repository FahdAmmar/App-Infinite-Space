import type { CanvasNode } from '../types/nodes'

/** ما تحتاجه لوحة الأوامر وحدها، فيبقى خارج الكود المحمَّل مع المحرر (group-collapse.ts) */
export interface GroupCollapseStats {
  groups: number
  collapsed: number
  /** المحددة المفتوحة (يمكن طيّها) والمحددة المطوية (يمكن فتحها) */
  selectedOpen: string[]
  selectedCollapsed: string[]
}

export const EMPTY_GROUP_STATS: GroupCollapseStats = { groups: 0, collapsed: 0, selectedOpen: [], selectedCollapsed: [] }

/** ما تحتاجه لوحة الأوامر لتعرض «اطوِ/افتح» المناسب فقط */
export function groupCollapseStats(nodes: readonly CanvasNode[]): GroupCollapseStats {
  const stats: GroupCollapseStats = { groups: 0, collapsed: 0, selectedOpen: [], selectedCollapsed: [] }
  for (const node of nodes) {
    if (node.type !== 'group') continue
    stats.groups += 1
    const collapsed = node.data.collapsed === true
    if (collapsed) stats.collapsed += 1
    if (node.selected) (collapsed ? stats.selectedCollapsed : stats.selectedOpen).push(node.id)
  }
  return stats
}
