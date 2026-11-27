// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { createCanvasStore } from '@/stores/canvas-store'
import { CanvasStoreContext } from '@/stores/canvas-store-context'
import { renderNode, type Rendered } from '@/test-utils/render'
import type { CanvasEdge } from '../../types/edges'
import type { CanvasNode } from '../../types/nodes'
import { withStatus } from '../../utils/card-flags'
import { addDays, todayKey } from '../../utils/due-dates'
import { createEdge } from '../../utils/edge-utils'
import { createStickyNote } from '../../utils/node-factory'
import { CardBadges } from './CardBadges'

let rendered: Rendered | null = null
afterEach(async () => {
  await rendered?.unmount()
  rendered = null
})

const card = (id: string, status: 'none' | 'doing' | 'done' = 'none'): CanvasNode => withStatus({ ...createStickyNote({ x: 0, y: 0 }, 1), id }, status, 2)
const blocks = (from: string, to: string): CanvasEdge => ({ ...createEdge(from, to, 'right', 'left'), data: { ...createEdge(from, to, 'right', 'left').data, relation: 'blocks' } as CanvasEdge['data'] })

const show = async (props: { id: string; dueDate?: string; status?: 'none' | 'doing' | 'done' }, nodes: CanvasNode[], edges: CanvasEdge[] = [], critical = false) => {
  const store = createCanvasStore({ initialNodes: nodes, initialEdges: edges })
  if (critical) store.getState().setCriticalPathOn(true)
  rendered = await renderNode(
    <CanvasStoreContext value={store}>
      <CardBadges id={props.id} dueDate={props.dueDate} status={props.status ?? 'none'} />
    </CanvasStoreContext>,
  )
  return rendered.container
}

describe('CardBadges', () => {
  it('renders nothing for a card with no date, no blocker, and no path', async () => {
    const root = await show({ id: 'a' }, [card('a')])
    expect(root.textContent).toBe('')
  })

  it('says Overdue in words for a late unfinished card', async () => {
    const root = await show({ id: 'a', dueDate: addDays(todayKey(), -2) }, [card('a')])
    expect(root.textContent).toContain('Overdue ·')
  })

  it('shows a plain date, never Overdue, once the card is done', async () => {
    const root = await show({ id: 'a', dueDate: addDays(todayKey(), -2), status: 'done' }, [card('a', 'done')])
    expect(root.textContent).not.toContain('Overdue')
    expect(root.textContent).toMatch(/[A-Z][a-z]{2} \d/)
  })

  it('says Today and Tomorrow in words', async () => {
    expect((await show({ id: 'a', dueDate: todayKey() }, [card('a')])).textContent).toContain('Today')
    await rendered?.unmount()
    expect((await show({ id: 'a', dueDate: addDays(todayKey(), 1) }, [card('a')])).textContent).toContain('Tomorrow')
  })

  it('marks a card Blocked while its blocker is unfinished, and stops once the blocker is done', async () => {
    const edges = [blocks('a', 'b')]
    expect((await show({ id: 'b' }, [card('a'), card('b')], edges)).textContent).toContain('Blocked')
    await rendered?.unmount()
    expect((await show({ id: 'b' }, [card('a', 'done'), card('b')], edges)).textContent).not.toContain('Blocked')
  })

  it('shows Critical only while the critical path highlight is on', async () => {
    const nodes = [card('a'), card('b')]
    const edges = [blocks('a', 'b')]
    expect((await show({ id: 'a' }, nodes, edges, false)).textContent).not.toContain('Critical')
    await rendered?.unmount()
    expect((await show({ id: 'a' }, nodes, edges, true)).textContent).toContain('Critical')
  })

  it('never intercepts the pointer, so it cannot block dragging or clicking the card', async () => {
    const root = await show({ id: 'a', dueDate: todayKey() }, [card('a')])
    expect(root.querySelector('div')?.className).toContain('pointer-events-none')
  })
})
