import { expect, test } from 'vitest'
import { SKY, WATER_Y, edgeWater, horizonGround, horizonTrees, outside, skyFor, wetAt } from './horizon'

// Carte 10 × 8 en herbe, lac sur la colonne est (x = 9) de y = 2 à y = 5 ; une case d'eau intérieure ignorée.
const cols = 10, rows = 8
const tiles = Array.from({ length: cols * rows }, (_, i) => {
  const x = i % cols, y = Math.floor(i / cols)
  return (x === 9 && y >= 2 && y <= 5) || (x === 4 && y === 4) ? 'n-eau' : 'm-herbe'
})
const edge = edgeWater({ cols, rows, tiles })

test('edgeWater : seules les cases d\'eau du bord comptent', () => {
  expect([...edge].filter(c => c === '1').length).toBe(4)
  expect(edge[3 * cols + 9]).toBe('1')
  expect(edge[4 * cols + 4]).toBe('0') // eau intérieure
  expect(edgeWater({ cols, rows })).toBe('0'.repeat(cols * rows)) // sans tuiles
})

test('wetAt : le bord d\'eau est prolongé vers l\'extérieur, l\'herbe aussi', () => {
  expect(wetAt(edge, cols, rows, 10.5, 4)).toBe(1) // juste à l'est du lac
  expect(wetAt(edge, cols, rows, 10.5, 0.5)).toBe(0) // à l'est d'une case d'herbe
  expect(wetAt(edge, cols, rows, -3, 4)).toBe(0) // ouest : herbe
  expect(wetAt(edge, cols, rows, 5, -6)).toBe(0) // nord : herbe
  expect(wetAt(edge, cols, rows, 10, 2)).toBeCloseTo(0.5) // rivage entre deux cases du bord
})

test('horizonGround : aucun triangle sur la carte, bord au niveau du sol ou de l\'eau, budget tenu', () => {
  const g = horizonGround(edge, cols, rows)
  const n = g.index.length / 3
  for (let t = 0; t < n; t++) {
    const c = [0, 1, 2].map(k => g.index[t * 3 + k])
    const cx = c.reduce((a, i) => a + g.pos[i * 3], 0) / 3, cz = c.reduce((a, i) => a + g.pos[i * 3 + 2], 0) / 3
    expect(cx < 0 || cx > cols || cz < 0 || cz > rows).toBe(true)
  }
  const at = (x: number, z: number) => {
    for (let i = 0; i < g.wet.length; i++) if (g.pos[i * 3] === x && g.pos[i * 3 + 2] === z) return g.pos[i * 3 + 1]
    throw new Error('sommet absent')
  }
  expect(at(10, 4)).toBeCloseTo(WATER_Y) // bord du lac
  expect(at(0, 4)).toBe(0) // bord herbeux
  const big = horizonGround(edgeWater({ cols: 100, rows: 100 }), 100, 100)
  expect(big.index.length / 3).toBeLessThan(25000)
})

test('horizonTrees : hors de la carte, hors de l\'eau, quelques centaines au plus', () => {
  const t = horizonTrees(edge, cols, rows)
  expect(t.length / 5).toBeGreaterThan(100)
  expect(t.length / 5).toBeLessThanOrEqual(450)
  for (let i = 0; i < t.length; i += 5) {
    expect(outside(cols, rows, t[i], t[i + 2])).toBeGreaterThanOrEqual(12)
    expect(wetAt(edge, cols, rows, t[i], t[i + 2])).toBeLessThanOrEqual(0.25)
  }
  expect(horizonTrees(edge, cols, rows)).toEqual(t) // déterministe
})

test('SKY : brume de plus en plus sombre du jour à la nuit', () => {
  const lum = (hex: string) => [1, 3, 5].reduce((a, i) => a + parseInt(hex.slice(i, i + 2), 16), 0)
  expect(lum(SKY.jour.fog)).toBeGreaterThan(lum(SKY.penombre.fog))
  expect(lum(SKY.penombre.fog)).toBeGreaterThan(lum(SKY.obscurite.fog))
  expect(lum(SKY.obscurite.fog)).toBeLessThan(40) // presque le noir du masque (#05070b)
})

test('skyFor : joueur de nuit = brume au noir du masque, sinon le ciel du mode', () => {
  expect(skyFor('penombre', true).fog).toBe('#05070b')
  expect(skyFor('obscurite', true).fog).toBe('#05070b')
  expect(skyFor('penombre', false)).toBe(SKY.penombre) // MJ
  expect(skyFor('jour', true)).toBe(SKY.jour)
})
