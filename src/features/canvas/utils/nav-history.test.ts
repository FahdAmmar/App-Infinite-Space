import { describe, expect, it } from 'vitest'
import { EMPTY_NAV, NAV_LIMIT, existingSelection, goBack, goForward, recordJump, type NavEntry } from './nav-history'

const view = (x: number, ids: string[] = []): NavEntry => ({ x, y: 0, zoom: 1, selectedIds: ids })

describe('nav history', () => {
  it('goes back to where you jumped from and forward again', () => {
    const afterJump = recordJump(EMPTY_NAV, view(0, ['a']))
    const back = goBack(afterJump, view(500, ['b']))
    expect(back?.target).toEqual(view(0, ['a']))
    expect(back?.history.back).toHaveLength(0)
    const forward = goForward(back!.history, view(0, ['a']))
    expect(forward?.target).toEqual(view(500, ['b']))
  })

  it('has nothing to go back to when empty', () => {
    expect(goBack(EMPTY_NAV, view(0))).toBeNull()
    expect(goForward(EMPTY_NAV, view(0))).toBeNull()
  })

  it('a new jump clears the forward list', () => {
    const first = recordJump(EMPTY_NAV, view(0))
    const back = goBack(first, view(100))!
    expect(back.history.forward).toHaveLength(1)
    expect(recordJump(back.history, view(300)).forward).toHaveLength(0)
  })

  it('ignores a jump that leaves the view unchanged', () => {
    const once = recordJump(EMPTY_NAV, view(0, ['a']))
    expect(recordJump(once, view(0.4, ['a']))).toBe(once)
  })

  it('keeps at most NAV_LIMIT entries, dropping the oldest', () => {
    let history = EMPTY_NAV
    for (let index = 0; index < NAV_LIMIT + 10; index += 1) history = recordJump(history, view(index * 10))
    expect(history.back).toHaveLength(NAV_LIMIT)
    expect(history.back[0]?.x).toBe(100)
  })

  it('drops deleted cards from a restored selection', () => {
    expect(existingSelection(view(0, ['a', 'b', 'c']), new Set(['a', 'c']))).toEqual(['a', 'c'])
  })
})
