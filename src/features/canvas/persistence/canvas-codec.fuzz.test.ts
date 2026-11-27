import { describe, expect, it } from 'vitest'
import { isStoredCanvas } from '@/services/persistence/local-storage-adapter'
import { assertCanvasInvariants as assertInvariants } from '@/test-utils/canvas-invariants'
import { createRng, mutateJson } from '@/test-utils/fuzz'
import type { StoredCanvas } from '@/services/persistence/storage-adapter'
import type { CanvasEdge } from '../types/edges'
import type { CanvasNode } from '../types/nodes'
import { setGroupsCollapsed } from '../utils/group-collapse'
import { createChecklist, createGroup, createLinkCard, createShape, createStickyNote, createTextCard, createVideo } from '../utils/node-factory'
import { deserializeCanvas, serializeCanvas, type DecodedCanvas } from './canvas-codec'

/**
 * Fuzz: ملفات تالفة أو خبيثة كثيرة بذور ثابتة. الضمانة: القراءة لا ترمي أبداً، وما تُرجعه يحقق قواعد البنية
 * التي تعتمد عليها بقية الشيفرة بلا فحوص إضافية (معرّفات فريدة، وصلات إلى عقد موجودة، أب هو مجموعة حقيقية، أرقام محدودة).
 *
 * العقد الحقيقي: كل مسار قراءة يمرّ أولاً بالحارس isStoredCanvas (الصيغة، مصفوفتا العقد والوصلات، عرض بأرقام منتهية)
 * ثم يتحقق الـ codec من كل عنصر داخلها. لذلك لا نغذّي الـ codec إلا بما يمرّ الحارس، ونفحص الحارس نفسه على الأشكال الخاطئة.
 */

const SEEDS = 700
const viewport = { x: 10, y: 20, zoom: 1 }

function seedCanvas(): StoredCanvas {
  const group = { ...createGroup({ x: 0, y: 0 }, 1), id: 'g1', position: { x: 0, y: 0 }, width: 600, height: 400 }
  const group2 = { ...createGroup({ x: 0, y: 0 }, 1), id: 'g2', position: { x: 900, y: 0 }, width: 500, height: 300 }
  const inside = { ...createStickyNote({ x: 0, y: 0 }, 1), id: 's1', position: { x: 40, y: 60 }, parentId: 'g1' }
  const nodes: CanvasNode[] = [
    group,
    group2,
    inside,
    { ...createStickyNote({ x: 0, y: 0 }, 1), id: 's2', position: { x: 700, y: 500 } },
    { ...createTextCard({ x: 0, y: 0 }, 1), id: 't1' },
    { ...createLinkCard({ x: 0, y: 0 }, 1), id: 'l1' },
    { ...createChecklist({ x: 0, y: 0 }, 1), id: 'c1' },
    { ...createShape({ x: 0, y: 0 }, 1), id: 'sh1' },
    { ...createVideo({ x: 0, y: 0 }, 1), id: 'v1' },
  ]
  const collapsed = setGroupsCollapsed(nodes, new Set(['g2']), true, 2)
  const edges = [
    { id: 'e1', source: 's1', target: 's2', type: 'canvas', data: { relation: 'supports' } },
    { id: 'e2', source: 's2', target: 't1', type: 'canvas', data: {} },
  ] as unknown as CanvasEdge[]
  const views = [{ id: 'v-a', name: 'Overview', x: 1, y: 2, zoom: 0.5 }]
  return JSON.parse(JSON.stringify(serializeCanvas(collapsed, edges, viewport, views))) as StoredCanvas
}

describe('deserializeCanvas under fuzzing', () => {
  const base = seedCanvas()

  it('the untouched seed is clean (so any failure below comes from the mutation)', () => {
    const out = deserializeCanvas(base, 5)
    assertInvariants(out, 'seed')
    expect(out.discardedCount).toBe(0)
    expect(out.nodes).toHaveLength(9)
  })

  it(`never throws and always returns a consistent canvas (${SEEDS} seeds)`, () => {
    let reached = 0
    for (let seed = 1; seed <= SEEDS; seed += 1) {
      const rng = createRng(seed)
      const stored = mutateJson(base, rng, 1 + (seed % 6))
      if (!isStoredCanvas(stored)) continue
      reached += 1
      let out: DecodedCanvas | undefined
      expect(() => {
        out = deserializeCanvas(stored, 5)
      }, `seed ${seed} threw`).not.toThrow()
      assertInvariants(out as DecodedCanvas, `seed ${seed}`)
    }
    // الاختبار ليس فارغاً: معظم التحويرات تقع داخل العقد والوصلات فتمرّ الحارس
    expect(reached).toBeGreaterThan(SEEDS * 0.6)
  })

  it('what it returns is stable: saving and reading again changes nothing', () => {
    for (let seed = 1; seed <= 250; seed += 1) {
      const stored = mutateJson(base, createRng(seed * 7), 2 + (seed % 4))
      if (!isStoredCanvas(stored)) continue
      const first = deserializeCanvas(stored, 5)
      const again = deserializeCanvas(JSON.parse(JSON.stringify(serializeCanvas(first.nodes, first.edges, first.viewport, first.viewpoints))) as StoredCanvas, 5)
      expect(again.discardedCount, `seed ${seed}: second read dropped more`).toBe(0)
      expect(again.nodes.map((n) => n.id), `seed ${seed}`).toEqual(first.nodes.map((n) => n.id))
      expect(again.edges.map((e) => e.id)).toEqual(first.edges.map((e) => e.id))
      expect(again.viewpoints).toEqual(first.viewpoints)
    }
  })

  it('never pollutes Object.prototype', () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      const stored = mutateJson(base, createRng(seed * 13), 6)
      if (isStoredCanvas(stored)) deserializeCanvas(stored, 5)
    }
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })

  it('the guard rejects wrong top-level shapes, and the optional views field cannot break reading', () => {
    const wrong: unknown[] = [null, 0, 'text', {}, true]
    // مصفوفة (حتى الفارغة) شكل صالح للعقد والوصلات، لذلك لا تدخل قائمة الأشكال الخاطئة لهما
    for (const field of ['nodes', 'edges'] as const) {
      for (const value of wrong) expect(isStoredCanvas({ ...base, [field]: value }), `${field}=${JSON.stringify(value)}`).toBe(false)
    }
    for (const value of [...wrong, [], [[]]]) expect(isStoredCanvas({ ...base, viewport: value }), `viewport=${JSON.stringify(value)}`).toBe(false)
    for (const value of [{ x: 1, y: 1 }, { x: 'a', y: 1, zoom: 1 }, { x: 1, y: 1, zoom: Number.NaN }, { x: Infinity, y: 0, zoom: 1 }]) {
      expect(isStoredCanvas({ ...base, viewport: value }), `viewport=${JSON.stringify(value)}`).toBe(false)
    }
    for (const value of wrong) {
      const stored = { ...base, viewpoints: value }
      expect(isStoredCanvas(stored)).toBe(true)
      expect(() => deserializeCanvas(stored as unknown as StoredCanvas, 5), `viewpoints=${JSON.stringify(value)}`).not.toThrow()
    }
  })
})
