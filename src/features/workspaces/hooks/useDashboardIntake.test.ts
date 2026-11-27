import { describe, expect, it } from 'vitest'
import { composeSharedIdea } from './useDashboardIntake'

const params = (query: string) => new URLSearchParams(query)

describe('composeSharedIdea', () => {
  it('joins title, text and url on separate lines', () => {
    expect(composeSharedIdea(params('title=Article&text=Worth%20reading&url=https%3A%2F%2Fa.example%2Fx'))).toBe('Article\nWorth reading\nhttps://a.example/x')
  })

  it('does not repeat a url that already appears in the text', () => {
    expect(composeSharedIdea(params('text=See%20https%3A%2F%2Fa.example%2Fx&url=https%3A%2F%2Fa.example%2Fx'))).toBe('See https://a.example/x')
  })

  it('ignores blank parts and unrelated parameters', () => {
    expect(composeSharedIdea(params('title=%20%20&text=&capture=1'))).toBe('')
    expect(composeSharedIdea(params('text=Only%20text&other=zzz'))).toBe('Only text')
  })

  it('keeps shared text as plain text (no interpretation)', () => {
    expect(composeSharedIdea(params('text=%3Cscript%3Ealert(1)%3C%2Fscript%3E'))).toBe('<script>alert(1)</script>')
  })
})
