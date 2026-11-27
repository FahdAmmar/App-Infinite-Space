import { expect } from 'vitest'
import type { DecodedCanvas } from '@/features/canvas/persistence/canvas-codec'
import { VIEWPOINT_LIMITS } from '@/features/canvas/utils/constants'
import { COLLAPSED_GROUP_HEIGHT } from '@/features/canvas/utils/group-collapse'

/** قواعد البنية التي تعتمد عليها بقية الشيفرة بلا فحوص إضافية؛ كل لوحة تخرج من القراءة يجب أن تحققها مهما كان المدخل. */
const finite = (n: unknown) => typeof n === 'number' && Number.isFinite(n)

export function assertCanvasInvariants(out: DecodedCanvas, label: string) {
  const ids = new Set<string>()
  const byId = new Map(out.nodes.map((node) => [node.id, node]))
  for (const node of out.nodes) {
    expect(ids.has(node.id), `${label}: duplicate node id ${node.id}`).toBe(false)
    ids.add(node.id)
    expect(finite(node.position.x) && finite(node.position.y), `${label}: non-finite position`).toBe(true)
    if (node.width !== undefined) expect(finite(node.width) && node.width > 0, `${label}: bad width`).toBe(true)
    if (node.height !== undefined) expect(finite(node.height) && node.height > 0, `${label}: bad height`).toBe(true)
    if (node.parentId !== undefined) {
      const parent = byId.get(node.parentId)
      expect(parent?.type, `${label}: parent of ${node.id} is not a group`).toBe('group')
      expect(node.parentId === node.id, `${label}: self parent`).toBe(false)
    }
    if (node.type === 'group' && node.data.collapsed === true) {
      expect(node.height, `${label}: collapsed group not a bar`).toBe(COLLAPSED_GROUP_HEIGHT)
      expect(finite(node.data.expandedHeight), `${label}: collapsed group has no expanded height`).toBe(true)
    } else if (node.type === 'group') {
      expect(node.data.expandedHeight, `${label}: stray expandedHeight`).toBeUndefined()
    }
  }
  // المجموعات أولاً (شرط React Flow على الأب)
  const firstNonGroup = out.nodes.findIndex((node) => node.type !== 'group')
  if (firstNonGroup >= 0) expect(out.nodes.slice(firstNonGroup).some((node) => node.type === 'group'), `${label}: group after a card`).toBe(false)
  const edgeIds = new Set<string>()
  for (const edge of out.edges) {
    expect(edgeIds.has(edge.id), `${label}: duplicate edge id`).toBe(false)
    edgeIds.add(edge.id)
    expect(ids.has(edge.source) && ids.has(edge.target), `${label}: dangling edge ${edge.id}`).toBe(true)
    expect(edge.source === edge.target, `${label}: self edge`).toBe(false)
  }
  expect(finite(out.viewport.x) && finite(out.viewport.y) && finite(out.viewport.zoom) && out.viewport.zoom > 0, `${label}: bad viewport`).toBe(true)
  expect(out.viewpoints.length).toBeLessThanOrEqual(VIEWPOINT_LIMITS.max)
  expect(new Set(out.viewpoints.map((view) => view.id)).size, `${label}: duplicate view ids`).toBe(out.viewpoints.length)
  for (const view of out.viewpoints) expect(finite(view.x) && finite(view.y) && finite(view.zoom), `${label}: bad view`).toBe(true)
  expect(out.discardedCount).toBeGreaterThanOrEqual(0)
}

