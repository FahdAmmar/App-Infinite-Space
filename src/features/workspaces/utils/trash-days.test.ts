import { describe, expect, it } from 'vitest'
import { TRASH_RETENTION_DAYS, TRASH_RETENTION_MS, trashDaysLeft } from './constants'

const DAY = 24 * 60 * 60 * 1000

describe('trashDaysLeft', () => {
  it('shows the full retention right after deleting, even if the page clock is older than the deletion', () => {
    const deletedAt = 1_000_000_000_000
    expect(trashDaysLeft(deletedAt, deletedAt)).toBe(TRASH_RETENTION_DAYS)
    expect(trashDaysLeft(deletedAt, deletedAt - 5 * 60 * 1000)).toBe(TRASH_RETENTION_DAYS)
  })

  it('counts down by whole days, rounding up', () => {
    const deletedAt = 1_000_000_000_000
    expect(trashDaysLeft(deletedAt, deletedAt + 1 * DAY + 1)).toBe(TRASH_RETENTION_DAYS - 1)
    expect(trashDaysLeft(deletedAt, deletedAt + 29 * DAY + 1)).toBe(1)
  })

  it('never drops below one while the workspace is still in the trash', () => {
    const deletedAt = 1_000_000_000_000
    expect(trashDaysLeft(deletedAt, deletedAt + TRASH_RETENTION_MS - 1)).toBe(1)
    expect(trashDaysLeft(deletedAt, deletedAt + TRASH_RETENTION_MS + 5 * DAY)).toBe(1)
  })
})
