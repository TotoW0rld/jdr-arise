import { describe, expect, it } from 'vitest'
import { PROPS } from '../game/types'
import { blocked, sampleProps } from './sampleMap'

describe('carte d\'exemple', () => {
  const props = sampleProps()
  it('décor dans la grille 24×16, un par case, kinds valides', () => {
    expect(props.length).toBeGreaterThan(10)
    for (const p of props) {
      expect(p.x >= 0 && p.x < 24 && p.y >= 0 && p.y < 16).toBe(true)
      expect(Object.hasOwn(PROPS, p.kind)).toBe(true)
    }
    expect(new Set(props.map(p => `${p.x},${p.y}`)).size).toBe(props.length)
  })
  it('rien sur le chemin ni le ruisseau', () => {
    expect(props.filter(p => blocked(p.x, p.y))).toEqual([])
  })
})
