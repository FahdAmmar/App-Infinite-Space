// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { printElement } from './print-element'

afterEach(() => {
  document.body.innerHTML = ''
  document.body.className = ''
  vi.restoreAllMocks()
})

describe('printElement', () => {
  it('prints a titled copy outside the app and cleans up after printing', () => {
    const print = vi.fn()
    window.print = print
    const source = document.createElement('aside')
    source.textContent = 'Overview'
    document.body.append(source)

    printElement(source, 'My workspace')

    const root = document.getElementById('print-root')
    expect(print).toHaveBeenCalledTimes(1)
    expect(root?.querySelector('h1')?.textContent).toBe('My workspace')
    expect(root?.textContent).toContain('Overview')
    expect(document.body.classList.contains('is-printing')).toBe(true)
    expect(source.isConnected).toBe(true) // الأصل لا يُمس

    window.dispatchEvent(new Event('afterprint'))
    expect(document.getElementById('print-root')).toBeNull()
    expect(document.body.classList.contains('is-printing')).toBe(false)
  })

  it('replaces a copy left behind by an earlier print', () => {
    window.print = vi.fn()
    const source = document.createElement('div')
    printElement(source, 'one')
    printElement(source, 'two')
    expect(document.querySelectorAll('#print-root')).toHaveLength(1)
    expect(document.querySelector('#print-root h1')?.textContent).toBe('two')
  })
})
