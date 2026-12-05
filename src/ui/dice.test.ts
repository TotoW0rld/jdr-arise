import { describe, expect, it } from 'vitest'
import { dieModel, facingLabel, restQuaternion, splitRoll } from './dice'

describe('dés 3D', () => {
  it('d100 = dizaines + unités, 100 = « 00 » + « 0 »', () => {
    const show = (v: number) => splitRoll(100, v)!.map(d => d.label)
    expect(show(100)).toEqual(['00', '0'])
    expect(show(1)).toEqual(['00', '1'])
    expect(show(10)).toEqual(['10', '0'])
    expect(show(37)).toEqual(['30', '7'])
    expect(splitRoll(7, 3)).toBeNull()
    expect(splitRoll(0, 0)).toBeNull()
  })

  it('pour chaque dé et chaque valeur, la face tournée vers la caméra porte cette valeur', () => {
    for (const sides of [4, 6, 8, 10, 12, 20, 100]) {
      for (let v = 1; v <= sides; v++) {
        for (const { kind, label } of splitRoll(sides, v)!) {
          expect(dieModel(kind).labels).toContain(label)
          expect(facingLabel(kind, restQuaternion(kind, label))).toBe(label)
        }
      }
    }
  })
})
