// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { createGroup, createStickyNote } from '@/features/canvas/utils/node-factory'
import { setGroupsCollapsed } from '@/features/canvas/utils/group-collapse'
import { assertCanvasInvariants } from '@/test-utils/canvas-invariants'
import { createRng, mangleText, mutateJson } from '@/test-utils/fuzz'
import { PACKAGE_FORMAT, PACKAGE_VERSION, buildPackage, parsePackage } from './workspace-package'

/**
 * Fuzz للمستورد: الملف قادم من خارج الجهاز، فهو أقل مدخل موثوق في التطبيق.
 * الضمانة: parsePackage لا ترمي أبداً (إما نجاح بلوحة سليمة البنية أو رسالة رفض)، ولا تلوّث النماذج الأولية.
 */

const SEEDS = 600

function seedText(): string {
  const group = { ...createGroup({ x: 0, y: 0 }, 1), id: 'g1', position: { x: 0, y: 0 }, width: 600, height: 400 }
  const inside = { ...createStickyNote({ x: 0, y: 0 }, 1), id: 's1', position: { x: 40, y: 60 }, parentId: 'g1' }
  const outside = { ...createStickyNote({ x: 0, y: 0 }, 1), id: 's2', position: { x: 800, y: 60 } }
  const nodes = setGroupsCollapsed([group, inside, outside], new Set(['g1']), true, 2)
  const pkg = buildPackage({
    workspace: { name: 'Fuzz', description: 'seed', color: 'rose', icon: 'compass' },
    nodes,
    edges: [],
    viewport: { x: 1, y: 2, zoom: 1 },
    viewpoints: [{ id: 'v1', name: 'Overview', x: 1, y: 2, zoom: 0.5 }],
    images: {},
    exportedAt: 1,
  })
  return JSON.stringify(pkg)
}

describe('parsePackage under fuzzing', () => {
  const text = seedText()

  it('the untouched seed imports cleanly with its collapsed group and saved view', () => {
    const result = parsePackage(text, 5)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    assertCanvasInvariants(result.value.canvas, 'seed')
    expect(result.value.canvas.viewpoints).toHaveLength(1)
    expect(result.value.canvas.nodes.some((node) => node.type === 'group' && node.data.collapsed === true)).toBe(true)
    expect(JSON.parse(text).format).toBe(PACKAGE_FORMAT)
    expect(JSON.parse(text).version).toBe(PACKAGE_VERSION)
  })

  it(`never throws on structurally mutated files, and what it accepts is consistent (${SEEDS} seeds)`, () => {
    let accepted = 0
    for (let seed = 1; seed <= SEEDS; seed += 1) {
      const mutated = JSON.stringify(mutateJson(JSON.parse(text), createRng(seed), 1 + (seed % 6)))
      let result: ReturnType<typeof parsePackage> | undefined
      expect(() => {
        result = parsePackage(mutated, 5)
      }, `seed ${seed} threw`).not.toThrow()
      if (result?.ok) {
        accepted += 1
        assertCanvasInvariants(result.value.canvas, `seed ${seed}`)
        expect(result.value.workspace.name.length, `seed ${seed}: empty workspace name`).toBeGreaterThan(0)
      } else {
        expect(typeof result?.message, `seed ${seed}`).toBe('string')
      }
    }
    expect(accepted).toBeGreaterThan(SEEDS * 0.3) // الاختبار ليس فارغاً: كثير من التحويرات يبقى ملفاً مقبولاً
  })

  it(`never throws on truncated, garbled, or non-JSON text (${SEEDS} seeds)`, () => {
    for (let seed = 1; seed <= SEEDS; seed += 1) {
      const garbled = mangleText(text, createRng(seed * 31))
      expect(() => parsePackage(garbled, 5), `seed ${seed} threw`).not.toThrow()
    }
  })

  it('rejects empty input and unrelated JSON with a readable message', () => {
    for (const input of ['', ' ', 'null', '[]', '0', '"text"', '{}', '{"format":"other"}']) {
      const result = parsePackage(input, 5)
      expect(result.ok, input).toBe(false)
      expect(!result.ok && result.message.length, input).toBeGreaterThan(0)
    }
  })

  it('never pollutes Object.prototype', () => {
    for (let seed = 1; seed <= 200; seed += 1) parsePackage(JSON.stringify(mutateJson(JSON.parse(text), createRng(seed * 17), 6)), 5)
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })
})
