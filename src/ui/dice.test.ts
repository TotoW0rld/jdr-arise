import { describe, expect, it } from 'vitest'
import { DICE_SKINS } from '../game/types'
import { BOUNCES, ROLL, SKINS, SKIN_SWATCH, contrast, dieModel, dropY, emitShare, facingLabel, restQuaternion, rollOutcome, splitRoll, totalText } from './dice'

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

  it('critique = max, échec = 1, pour un seul dé seulement', () => {
    expect(rollOutcome(20, [20])).toBe('critique')
    expect(rollOutcome(20, [1])).toBe('echec')
    expect(rollOutcome(20, [12])).toBeNull()
    expect(rollOutcome(100, [100])).toBe('critique')
    expect(rollOutcome(100, [1])).toBe('echec')
    expect(rollOutcome(4, [4])).toBe('critique')
    expect(rollOutcome(6, [6, 6])).toBeNull() // plusieurs dés : jamais
    expect(rollOutcome(6, [1, 1])).toBeNull()
    expect(rollOutcome(7, [7])).toBeNull() // dé sans modèle : rien d'affiché
  })

  it('avantage / désavantage : critique et échec se lisent sur le dé gardé, total comme le journal', () => {
    expect(rollOutcome(20, [20, 3], 0)).toBe('critique')
    expect(rollOutcome(20, [20, 3], 1)).toBeNull() // désavantage : le 20 est écarté
    expect(rollOutcome(20, [1, 14], 0)).toBe('echec')
    expect(rollOutcome(20, [1, 14], 1)).toBeNull()
    expect(totalText([17, 5], 0, 0)).toBe('avantage : 17 / 5 → 17')
    expect(totalText([17, 5], -1, 1)).toBe('désavantage : 17 / 5 → 5 (-1 = 4)')
    expect(totalText([9, 9], 2, 0)).toBe('9 / 9 → 9 (+2 = 11)')
    expect(totalText([3, 4], 2)).toBe('= 9')
  })

  it('les rebonds tombent au sol, avant l\'arrêt', () => {
    expect(BOUNCES).toHaveLength(3)
    for (const t of BOUNCES) {
      expect(t).toBeGreaterThan(0)
      expect(t).toBeLessThan(ROLL)
      expect(dropY(t / ROLL)).toBeCloseTo(0, 6)
      expect(dropY(t / ROLL - 0.05)).toBeGreaterThan(0.01) // vraie remontée entre deux rebonds
    }
    expect(dropY(1)).toBe(0)
  })

  it('chaque skin : chiffre lisible sur sa plaque, pastille et réglages', () => {
    for (const s of Object.keys(DICE_SKINS) as (keyof typeof DICE_SKINS)[]) {
      const k = SKINS[s]
      expect(contrast(k.face, k.ink), s).toBeGreaterThanOrEqual(4.5)
      expect(SKIN_SWATCH[s]).toContain('gradient')
      expect(k.bodyAlpha).toBeGreaterThan(0.3) // la plaque du chiffre est opaque, le reste pas invisible
    }
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5)
  })

  it('20 dés n\'émettent pas 20 fois plus de particules', () => {
    expect(emitShare(1)).toBe(1)
    expect(emitShare(20) * 20).toBeLessThanOrEqual(4)
  })
})
