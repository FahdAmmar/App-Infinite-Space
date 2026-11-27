import { describe, expect, it } from 'vitest'
import { createEdge } from './edge-utils'
import { planKeyboardCard } from './keyboard-card'
import { createGroup, createStickyNote } from './node-factory'

const note = (x: number, y: number) => createStickyNote({ x: x + 116, y: y + 104 }, 1) // أعلى يسار (x, y) لأن الحجم 232×208

describe('planKeyboardCard', () => {
  it('puts a child to the right of the card and connects it', () => {
    const anchor = note(0, 0)
    const plan = planKeyboardCard(anchor, [anchor], [], 'child', 2)
    expect(plan).not.toBeNull()
    const child = plan?.nodes[0]
    expect(child?.position.x).toBeGreaterThan(anchor.position.x + 232)
    expect(child?.position.y).toBe(anchor.position.y)
    expect(plan?.edges[0]).toMatchObject({ source: anchor.id, target: child?.id, sourceHandle: 'right', targetHandle: 'left' })
  })

  it('keeps the colour of a sticky parent along the branch', () => {
    const anchor = createStickyNote({ x: 0, y: 0 }, 1, 'blue')
    expect(planKeyboardCard(anchor, [anchor], [], 'child', 2)?.nodes[0]).toMatchObject({ data: { color: 'blue' } })
  })

  it('slides a second child below the first instead of covering it', () => {
    const anchor = note(0, 0)
    const first = planKeyboardCard(anchor, [anchor], [], 'child', 2)
    const firstChild = first!.nodes[0]!
    const second = planKeyboardCard(anchor, [anchor, firstChild], first!.edges, 'child', 3)!.nodes[0]!
    expect(second.position.x).toBe(firstChild.position.x)
    expect(Math.abs(second.position.y - firstChild.position.y)).toBeGreaterThanOrEqual(208)
  })

  it('puts a sibling below the card and connects it to the same parent', () => {
    const parent = note(0, 0)
    const child = note(400, 0)
    const edge = createEdge(parent.id, child.id, 'right', 'left')
    const plan = planKeyboardCard(child, [parent, child], [edge], 'sibling', 2)!
    const sibling = plan.nodes[0]!
    expect(sibling.position.x).toBe(child.position.x)
    expect(sibling.position.y).toBeGreaterThan(child.position.y + 208)
    expect(plan.edges[0]).toMatchObject({ source: parent.id, target: sibling.id })
  })

  it('makes a free-standing sibling when the card has no parent', () => {
    const lone = note(0, 0)
    const plan = planKeyboardCard(lone, [lone], [], 'sibling', 2)!
    expect(plan.nodes).toHaveLength(1)
    expect(plan.edges).toEqual([])
  })

  it('skips cards that already occupy the target spot', () => {
    const anchor = note(0, 0)
    const blocker = note(232 + 80, 0)
    const child = planKeyboardCard(anchor, [anchor, blocker], [], 'child', 2)!.nodes[0]!
    expect(child.position.y).not.toBe(blocker.position.y)
  })

  it('refuses groups', () => {
    const group = createGroup({ x: 0, y: 0 }, 1)
    expect(planKeyboardCard(group, [group], [], 'child', 2)).toBeNull()
  })
})
