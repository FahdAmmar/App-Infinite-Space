import { describe, expect, it } from 'vitest'
import type { CanvasNode } from '../types/nodes'
import { findExternalBacklinks, indexCrossLinks, targetKey, type CrossLinkIndex, type ExternalSource } from './cross-backlinks'
import { createTextCard } from './node-factory'

function text(id: string, title: string, content = '', createdAt = 1): CanvasNode {
  const card = createTextCard({ x: 0, y: 0 }, createdAt)
  return { ...card, id, data: { ...card.data, title, content } }
}

function source(id: string, name: string, nodes: CanvasNode[]): ExternalSource {
  return { id, name, nodes }
}

describe('indexCrossLinks', () => {
  it('indexes only links that name a workspace', () => {
    const index = indexCrossLinks(source('w2', 'Ideas', [text('a', 'Note', 'see [[Books/Reading]] and [[Local card]]')]))
    expect([...index.keys()]).toEqual([targetKey('Books', 'Reading')])
    expect(index.get(targetKey('books', ' reading '))).toEqual([{ workspaceId: 'w2', workspaceName: 'Ideas', cardId: 'a', label: 'Note' }])
  })

  it('lists a card once even when it repeats the same link', () => {
    const index = indexCrossLinks(source('w2', 'Ideas', [text('a', 'Note', '[[Books/Reading]] again [[books/reading]]')]))
    expect(index.get(targetKey('Books', 'Reading'))).toHaveLength(1)
  })

  it('reads links from the title as well as the content', () => {
    const index = indexCrossLinks(source('w2', 'Ideas', [text('a', 'See [[Books/Reading]]', '')]))
    expect(index.get(targetKey('Books', 'Reading'))).toHaveLength(1)
  })

  it('finds Arabic workspace and card names', () => {
    const index = indexCrossLinks(source('w2', 'أفكار', [text('a', 'ملاحظة', 'راجع [[كتب/القراءة]]')]))
    expect(index.get(targetKey('كتب', 'القراءة'))).toHaveLength(1)
  })

  it('returns an empty index for a workspace with no cross links', () => {
    expect(indexCrossLinks(source('w2', 'Ideas', [text('a', 'Plain', 'nothing here')])).size).toBe(0)
  })
})

describe('findExternalBacklinks', () => {
  const reading = text('r', 'Reading', 'my list')
  const current = { workspaceName: 'Books', nodeId: 'r', nodes: [reading, text('x', 'Other')] }
  const fromIdeas = indexCrossLinks(source('w2', 'Ideas', [text('a', 'Note', '[[Books/Reading]]')]))
  const fromWork = indexCrossLinks(source('w3', 'Work', [text('b', 'Task', 'read [[books/READING]]'), text('c', 'Unrelated', '[[Books/Other]]')]))

  it('lists mentions from other workspaces in the order the indexes are given', () => {
    const result = findExternalBacklinks(current, [fromIdeas, fromWork])
    expect(result.map((m) => `${m.workspaceId}:${m.cardId}`)).toEqual(['w2:a', 'w3:b'])
  })

  it('ignores links to a different card or workspace', () => {
    expect(findExternalBacklinks({ ...current, workspaceName: 'Elsewhere' }, [fromIdeas, fromWork])).toEqual([])
    expect(findExternalBacklinks({ ...current, nodeId: 'x' }, [fromIdeas]).length).toBe(0)
  })

  it('returns nothing for a card without a linkable name', () => {
    const unnamed = text('u', '')
    expect(findExternalBacklinks({ workspaceName: 'Books', nodeId: 'u', nodes: [unnamed] }, [fromIdeas])).toEqual([])
  })

  it('does not claim a link that resolves to an older card with the same name', () => {
    const older = text('old', 'Reading', '', 1)
    const newer = text('new', 'Reading', '', 2)
    expect(findExternalBacklinks({ workspaceName: 'Books', nodeId: 'new', nodes: [older, newer] }, [fromIdeas])).toEqual([])
    expect(findExternalBacklinks({ workspaceName: 'Books', nodeId: 'old', nodes: [older, newer] }, [fromIdeas])).toHaveLength(1)
  })

  it('returns nothing when the card no longer exists', () => {
    expect(findExternalBacklinks({ workspaceName: 'Books', nodeId: 'gone', nodes: [reading] }, [fromIdeas])).toEqual([])
  })

  it('stops at the limit', () => {
    const many: CrossLinkIndex = indexCrossLinks(
      source('w9', 'Many', Array.from({ length: 50 }, (_, i) => text(`n${i}`, `Note ${i}`, '[[Books/Reading]]'))),
    )
    expect(findExternalBacklinks(current, [many], 5)).toHaveLength(5)
    expect(findExternalBacklinks(current, [many])).toHaveLength(30)
  })
})
