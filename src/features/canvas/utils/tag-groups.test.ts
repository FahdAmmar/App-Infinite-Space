import { describe, expect, it } from 'vitest'
import type { CanvasNode } from '../types/nodes'
import { createStickyNote } from './node-factory'
import { planTagGroups } from './tag-groups'

const card = (id: string, tags: string[], extra: Partial<CanvasNode['data']> = {}): CanvasNode => {
  const base = createStickyNote({ x: 0, y: 0 }, 1)
  return { ...base, id, position: { x: Number(id.length) * 10, y: 0 }, data: { ...base.data, tags, ...extra } }
}

describe('planTagGroups', () => {
  it('makes one group per first tag, biggest first, and ignores untagged and locked cards', () => {
    const nodes = [card('a', ['Work']), card('b', ['work']), card('c', ['Home']), card('d', []), card('e', ['Work'], { locked: true })]
    const plan = planTagGroups(nodes, null, 5)
    expect(plan?.groups.map((group) => group.data.label)).toEqual(['Work', 'Home'])
    expect(plan?.moved).toBe(3)
    expect(plan?.placements.map((placement) => placement.id).sort()).toEqual(['a', 'b', 'c'])
  })

  it('uses only the selected cards when a selection is given', () => {
    const nodes = [card('a', ['x']), card('b', ['y'])]
    const plan = planTagGroups(nodes, new Set(['b']), 5)
    expect(plan?.groups.map((group) => group.data.label)).toEqual(['y'])
  })

  it('returns null when nothing has a tag', () => {
    expect(planTagGroups([card('a', [])], null, 5)).toBeNull()
  })

  it('places every card inside its group, and the groups to the right of existing content without overlap', () => {
    const nodes = Array.from({ length: 7 }, (_, index) => card(`n${index}`, [index % 2 === 0 ? 'even' : 'odd']))
    const plan = planTagGroups(nodes, null, 5)!
    const contentRight = Math.max(...nodes.map((node) => node.position.x + (node.width ?? 232)))
    for (const group of plan.groups) expect(group.position.x).toBeGreaterThan(contentRight)
    for (const placement of plan.placements) {
      const owner = plan.groups.find((group) => {
        const { x, y } = placement.position
        return x >= group.position.x && y >= group.position.y && x < group.position.x + (group.width ?? 0) && y < group.position.y + (group.height ?? 0)
      })
      expect(owner).toBeDefined()
    }
    const [first, second] = plan.groups
    const overlap = first!.position.x < second!.position.x + (second!.width ?? 0) && second!.position.x < first!.position.x + (first!.width ?? 0) && first!.position.y < second!.position.y + (second!.height ?? 0) && second!.position.y < first!.position.y + (first!.height ?? 0)
    expect(overlap).toBe(false)
  })
})
