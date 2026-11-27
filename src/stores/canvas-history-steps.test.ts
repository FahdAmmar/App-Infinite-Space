import { describe, expect, it } from 'vitest'
import { CanvasHistory, type CanvasSnapshot } from './canvas-history'

const snap = (label: string): CanvasSnapshot => ({ nodes: [], edges: [], ...({ label } as object) }) as CanvasSnapshot
const label = (before: CanvasSnapshot, after: CanvasSnapshot): string =>
  `${(before as unknown as { label: string }).label}>${(after as unknown as { label: string }).label}`

/** تاريخ من ثلاث خطوات: S0 → S1 → S2 → S3 (الحالية) */
function build(): { history: CanvasHistory; current: CanvasSnapshot } {
  const history = new CanvasHistory()
  history.record(snap('S0'), 'edit', 1000)
  history.record(snap('S1'), 'edit', 2000)
  history.record(snap('S2'), 'edit', 3000)
  return { history, current: snap('S3') }
}

describe('CanvasHistory.describeSteps', () => {
  it('names undo steps newest first, each as before>after', () => {
    const { history, current } = build()
    expect(history.describeSteps(current, label)).toEqual({ undo: ['S2>S3', 'S1>S2', 'S0>S1'], redo: [] })
  })

  it('names redo steps nearest first after undoing', () => {
    const { history, current } = build()
    const target = history.undoMany(2, current, 5000)
    expect(target).toMatchObject({ label: 'S1' })
    expect(history.describeSteps(target as CanvasSnapshot, label)).toEqual({ undo: ['S0>S1'], redo: ['S1>S2', 'S2>S3'] })
  })
})

describe('CanvasHistory.undoMany / redoMany', () => {
  it('jumps several steps back and forth landing on the right states', () => {
    const { history, current } = build()
    const back = history.undoMany(3, current, 5000)
    expect(back).toMatchObject({ label: 'S0' })
    expect(history.canUndo).toBe(false)
    const forward = history.redoMany(2, back as CanvasSnapshot, 6000)
    expect(forward).toMatchObject({ label: 'S2' })
    expect(history.canRedo).toBe(true)
    expect(history.canUndo).toBe(true)
  })

  it('stops at the end of the history and returns null when nothing moved', () => {
    const { history, current } = build()
    expect(history.undoMany(99, current, 5000)).toMatchObject({ label: 'S0' })
    expect(history.undoMany(1, snap('S0'), 5001)).toBeNull()
    expect(new CanvasHistory().redoMany(1, current, 1)).toBeNull()
  })

  it('a new change after jumping back discards the redo branch', () => {
    const { history, current } = build()
    history.undoMany(2, current, 5000)
    history.record(snap('S1'), 'edit', 7000)
    expect(history.canRedo).toBe(false)
  })
})
