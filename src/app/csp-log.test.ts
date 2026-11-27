import { describe, expect, it } from 'vitest'
import { addViolation, CSP_LOG_KEY, CSP_LOG_LIMIT, describeBlockedTarget, formatCspLog, installCspLog, readCspLog, type CspViolationRecord } from './csp-log'

function memoryStore(initial?: string): Storage {
  const data = new Map<string, string>()
  if (initial !== undefined) data.set(CSP_LOG_KEY, initial)
  return {
    get length() {
      return data.size
    },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => void data.delete(key),
    setItem: (key, value) => void data.set(key, value),
  }
}

function fakeWindow() {
  let listener: ((event: Event) => void) | null = null
  return {
    addEventListener: (_: string, fn: EventListenerOrEventListenerObject) => {
      listener = fn as (event: Event) => void
    },
    removeEventListener: () => {
      listener = null
    },
    fire: (event: Partial<SecurityPolicyViolationEvent>) => listener?.(event as Event),
    attached: () => listener !== null,
  }
}

describe('describeBlockedTarget', () => {
  it('keeps keywords and reduces addresses to their origin', () => {
    expect(describeBlockedTarget('inline')).toBe('inline')
    expect(describeBlockedTarget('eval')).toBe('eval')
    expect(describeBlockedTarget('data:image/png;base64,AAAA')).toBe('data')
    expect(describeBlockedTarget('blob:https://app.example/1234')).toBe('blob')
    expect(describeBlockedTarget('https://cdn.example.com/lib/x.js?token=secret#frag')).toBe('https://cdn.example.com')
  })

  it('never leaks a path, query or odd value', () => {
    expect(describeBlockedTarget('')).toBe('other')
    expect(describeBlockedTarget('not a url')).toBe('other')
    expect(describeBlockedTarget('ftp://host/file')).toBe('other')
  })
})

describe('addViolation', () => {
  const base = { directive: 'script-src-elem', target: 'inline', disposition: 'report' } as const

  it('counts repeats instead of growing the list', () => {
    const once = addViolation([], base)
    const twice = addViolation(once, base)
    expect(twice).toEqual([{ ...base, count: 2 }])
  })

  it('keeps report and enforce separate', () => {
    const list = addViolation(addViolation([], base), { ...base, disposition: 'enforce' })
    expect(list).toHaveLength(2)
  })

  it('keeps only the most recent kinds', () => {
    let list: CspViolationRecord[] = []
    for (let i = 0; i < CSP_LOG_LIMIT + 5; i++) list = addViolation(list, { directive: 'img-src', target: `https://h${i}.example`, disposition: 'report' })
    expect(list).toHaveLength(CSP_LOG_LIMIT)
    expect(list[list.length - 1]?.target).toBe(`https://h${CSP_LOG_LIMIT + 4}.example`)
  })
})

describe('readCspLog', () => {
  it('returns nothing for missing, broken or foreign data', () => {
    expect(readCspLog(null)).toEqual([])
    expect(readCspLog(memoryStore())).toEqual([])
    expect(readCspLog(memoryStore('{broken'))).toEqual([])
    expect(readCspLog(memoryStore('{"a":1}'))).toEqual([])
  })

  it('drops malformed entries but keeps valid ones', () => {
    const valid = { directive: 'img-src', target: 'data', disposition: 'report', count: 3 }
    expect(readCspLog(memoryStore(JSON.stringify([valid, { directive: 1 }, null])))).toEqual([valid])
  })
})

describe('installCspLog', () => {
  it('records a violation event and stops after being removed', () => {
    const win = fakeWindow()
    const store = memoryStore()
    const stop = installCspLog(win, store)
    win.fire({ effectiveDirective: 'script-src-elem', blockedURI: 'https://x.example/a.js?k=1', disposition: 'report' })
    win.fire({ effectiveDirective: 'script-src-elem', blockedURI: 'https://x.example/b.js', disposition: 'report' })
    expect(readCspLog(store)).toEqual([{ directive: 'script-src-elem', target: 'https://x.example', disposition: 'report', count: 2 }])
    stop()
    expect(win.attached()).toBe(false)
  })

  it('does not throw when storage is missing or full', () => {
    const win = fakeWindow()
    installCspLog(win, null)
    expect(() => win.fire({ effectiveDirective: 'img-src', blockedURI: 'inline', disposition: 'enforce' })).not.toThrow()
    const full = memoryStore()
    full.setItem = () => {
      throw new Error('quota')
    }
    const win2 = fakeWindow()
    installCspLog(win2, full)
    expect(() => win2.fire({ effectiveDirective: 'img-src', blockedURI: 'inline', disposition: 'enforce' })).not.toThrow()
  })
})

describe('formatCspLog', () => {
  it('says so when nothing was recorded', () => {
    expect(formatCspLog([])).toEqual(['CSP violations: none recorded'])
  })

  it('lists each kind with its count', () => {
    const lines = formatCspLog([{ directive: 'img-src', target: 'data', disposition: 'report', count: 4 }])
    expect(lines[0]).toBe('CSP violations: 1 kind(s)')
    expect(lines[1]).toContain('img-src ← data (report) ×4')
  })
})
