import { describe, expect, it } from 'vitest'
import type { CanvasNode } from '../types/nodes'
import { createTextCard } from './node-factory'
import { deleteTagFromNodes, nextTagName, renameTagInNodes } from './tag-manage'

function card(id: string, tags: string[]): CanvasNode {
  const base = createTextCard({ x: 0, y: 0 }, 1)
  return { ...base, id, data: { ...base.data, tags } }
}

describe('renameTagInNodes', () => {
  const nodes = [card('a', ['Design', 'x']), card('b', ['design']), card('c', ['other'])]

  it('renames the tag on every card that has it, ignoring case', () => {
    const result = renameTagInNodes(nodes, 'Design', 'ux', 50)
    expect(result.changed).toBe(2)
    expect(result.nodes[0]?.data.tags).toEqual(['ux', 'x'])
    expect(result.nodes[1]?.data.tags).toEqual(['ux'])
    expect(result.nodes[0]?.data.updatedAt).toBe(50)
  })

  it('leaves other cards untouched (same object)', () => {
    const result = renameTagInNodes(nodes, 'Design', 'ux', 50)
    expect(result.nodes[2]).toBe(nodes[2])
  })

  it('merges into an existing tag without duplicating it', () => {
    const merged = renameTagInNodes([card('a', ['one', 'two'])], 'one', 'TWO', 9)
    expect(merged.nodes[0]?.data.tags).toEqual(['TWO'])
  })

  it('cleans the new name like any typed tag and refuses empty or identical names', () => {
    expect(renameTagInNodes(nodes, 'Design', '#new tag', 1).nodes[0]?.data.tags[0]).toBe('new-tag')
    expect(renameTagInNodes(nodes, 'Design', '  ', 1).changed).toBe(0)
    expect(renameTagInNodes(nodes, 'Design', 'Design', 1).changed).toBe(0)
  })

  it('allows changing only the letter case', () => {
    expect(renameTagInNodes(nodes, 'design', 'DESIGN', 1).nodes[1]?.data.tags).toEqual(['DESIGN'])
  })
})

describe('deleteTagFromNodes', () => {
  it('removes the tag everywhere and counts the cards', () => {
    const nodes = [card('a', ['Design', 'x']), card('b', ['design']), card('c', ['other'])]
    const result = deleteTagFromNodes(nodes, 'DESIGN', 7)
    expect(result.changed).toBe(2)
    expect(result.nodes.map((node) => node.data.tags)).toEqual([['x'], [], ['other']])
  })
})

describe('nextTagName', () => {
  it('returns the cleaned name, or null when nothing would change', () => {
    expect(nextTagName('old', ' #new ')).toBe('new')
    expect(nextTagName('old', 'old')).toBeNull()
    expect(nextTagName('old', '   ')).toBeNull()
  })
})
