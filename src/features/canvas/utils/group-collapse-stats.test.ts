import { describe, expect, it } from 'vitest'
import type { GroupContainer, StickyNote } from '../types/nodes'
import { groupCollapseStats } from './group-collapse-stats'
import { setGroupsCollapsed } from './group-collapse'
import { createGroup, createStickyNote } from './node-factory'

const group = (id: string, x: number, y: number): GroupContainer => ({ ...createGroup({ x: 0, y: 0 }, 1), id, position: { x, y }, width: 600, height: 400 })
const sticky = (id: string, x: number, y: number): StickyNote => ({ ...createStickyNote({ x: 0, y: 0 }, 1), id, position: { x, y } })

describe('groupCollapseStats', () => {
  it('counts groups and splits the selection by state', () => {
    const nodes = [{ ...group('g1', 0, 0), selected: true }, { ...group('g2', 800, 0), selected: true }, group('g3', 0, 800), sticky('c', 5, 5)]
    const collapsed = setGroupsCollapsed(nodes, new Set(['g2', 'g3']), true)
    const stats = groupCollapseStats(collapsed)
    expect(stats.groups).toBe(3)
    expect(stats.collapsed).toBe(2)
    expect(stats.selectedOpen).toEqual(['g1'])
    expect(stats.selectedCollapsed).toEqual(['g2'])
  })
})
