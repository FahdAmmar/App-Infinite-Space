import { describe, expect, it } from 'vitest'
import { relationPatch } from './edge-relations'

describe('relationPatch', () => {
  const plain = { color: 'gradient', lineStyle: 'solid' } as const

  it('gives a default-looking connection the suggested look for its meaning', () => {
    expect(relationPatch('contradicts', plain)).toEqual({ relation: 'contradicts', color: 'pink', lineStyle: 'dashed' })
    expect(relationPatch('supports', plain)).toEqual({ relation: 'supports', color: 'green' })
    expect(relationPatch('example', plain)).toEqual({ relation: 'example', color: 'blue', lineStyle: 'dotted' })
  })

  it('never overwrites a look the user already customised', () => {
    expect(relationPatch('supports', { color: 'violet', lineStyle: 'solid' })).toEqual({ relation: 'supports' })
    expect(relationPatch('causes', { color: 'gradient', lineStyle: 'dashed' })).toEqual({ relation: 'causes' })
  })

  it('leaves the dependency look alone', () => {
    expect(relationPatch('blocks', plain)).toEqual({ relation: 'blocks' })
  })

  it('clears the meaning for a plain connection', () => {
    expect(relationPatch(undefined, plain)).toEqual({ relation: undefined })
  })
})
