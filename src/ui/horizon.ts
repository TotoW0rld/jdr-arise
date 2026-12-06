import { TILE } from '../game/tiles'
import type { MapDef, Vision } from '../game/types'

// Ciel, brume et horizon des cartes en tuiles en 3D (rendu : Horizon3D.tsx). Logique pure, testée par horizon.test.ts.
// Repère : celui du groupe carte, en cases (la carte couvre x ∈ [0, cols], z ∈ [0, rows]).

/**
 * Ciel et brume par mode de vision (couleurs sRGB, telles qu'affichées). `fog` = couleur de la brume ET du ciel à l'horizon
 * et dessous (le sol embrumé se fond dans le ciel) ; `glow` = bande juste au-dessus de l'horizon ; `haze` = profondeur (cases)
 * entre le début et le plein de la brume ; `sun` / `halo` : disque et halo du soleil (null : pas de soleil), `low` : halo
 * gardé près de l'horizon (couchant) ; `moon`, `stars` : nuit (étoiles 0..1).
 */
export type SkyLook = { zenith: string; glow: string; fog: string; haze: number; sun: string | null; halo: string; haloPow: number; low: boolean; moon: boolean; stars: number }
export const SKY: Record<Vision, SkyLook> = {
  jour: { zenith: '#5d82ad', glow: '#c2cdd3', fog: '#a9b6be', haze: 220, sun: '#fff1d8', halo: '#5c4e3a', haloPow: 24, low: false, moon: false, stars: 0 },
  penombre: { zenith: '#1d2540', glow: '#9c6342', fog: '#352a29', haze: 160, sun: '#ffb070', halo: '#b8653a', haloPow: 5, low: true, moon: false, stars: 0.35 },
  obscurite: { zenith: '#03050a', glow: '#0a0f1b', fog: '#06080d', haze: 110, sun: null, halo: '#000000', haloPow: 1, low: false, moon: true, stars: 1 },
}

/**
 * Ciel vu par ce poste : un joueur de nuit (pénombre, grotte) a la brume et le ciel sous l'horizon au noir du masque (#05070b) :
 * le sol caché lointain (embrumé) et le vide au-delà de la carte (pas d'horizon) restent du même noir, le bord ne se voit pas.
 */
export const skyFor = (vision: Vision, player: boolean): SkyLook => (player && vision !== 'jour' ? { ...SKY[vision], fog: '#05070b' } : SKY[vision])

/** Eau du bord : '1' pour chaque case du bord dont le sol est de l'eau (`TileDef.water`), '0' ailleurs (intérieur compris), index y * cols + x. */
export function edgeWater(map: Pick<MapDef, 'cols' | 'rows' | 'tiles'>): string {
  const { cols, rows } = map, t = map.tiles ?? [], out: string[] = []
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++)
    out.push((x === 0 || y === 0 || x === cols - 1 || y === rows - 1) && TILE[t[y * cols + x]]?.water ? '1' : '0')
  return out.join('')
}

/** Distance (cases) du point au rectangle de la carte, 0 dedans. */
export const outside = (cols: number, rows: number, x: number, z: number) => Math.hypot(Math.max(-x, 0, x - cols), Math.max(-z, 0, z - rows))

const hash = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s) }
/** Bruit de valeur lissé, 0..1, déterministe. */
export function noise(x: number, z: number) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz)
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}
const smooth = (a: number, b: number, t: number) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k) }

/**
 * Eau (0..1) au point (x, z) hors de la carte : le bord est prolongé tout droit vers l'extérieur (case du bord la plus proche,
 * bilinéaire entre cases voisines ; coin = case du coin). Le rivage ondule de plus en plus loin de la carte (décalage le long du bord).
 */
export function wetAt(edge: string, cols: number, rows: number, x: number, z: number) {
  const d = outside(cols, rows, x, z)
  if (x >= 0 && x <= cols) x += (noise(x / 14, z / 14) - 0.5) * 0.6 * d // bord nord ou sud : on glisse le long du bord
  if (z >= 0 && z <= rows) z += (noise(x / 14 + 9.3, z / 14 + 4.1) - 0.5) * 0.6 * d
  const u = Math.min(cols - 1, Math.max(0, x - 0.5)), v = Math.min(rows - 1, Math.max(0, z - 0.5))
  const i = Math.min(Math.floor(u), cols - 2), j = Math.min(Math.floor(v), rows - 2), fu = u - i, fv = v - j
  const w = (a: number, b: number) => (edge[b * cols + a] === '1' ? 1 : 0)
  return (w(i, j) * (1 - fu) + w(i + 1, j) * fu) * (1 - fv) + (w(i, j + 1) * (1 - fu) + w(i + 1, j + 1) * fu) * fv
}

/** Hauteur de l'eau (comme `n-eau`, −0,05). */
export const WATER_Y = -0.05
/** Hauteur du sol hors carte : plat (0) jusqu'à 10 cases, puis collines basses (≤ 18) ; l'eau reste à WATER_Y. */
export function groundY(x: number, z: number, d: number, wet: number) {
  const land = smooth(10, 90, d) * (2 + 16 * (0.65 * noise(x / 70, z / 70) + 0.35 * noise(x / 28 + 5, z / 28 + 5)))
  return land + (WATER_Y - land) * smooth(0.35, 0.6, wet)
}

// Lignes de la grille du sol hors carte : une par case le long de la carte, puis de plus en plus espacées (jusqu'à 400 cases).
const OUT = [2, 5, 9, 14, 20, 27, 35, 44, 54, 66, 80, 96, 115, 140, 170, 210, 260, 320, 400]
const lines = (n: number) => [...OUT.map(o => -o).reverse(), ...Array.from({ length: n + 1 }, (_, i) => i), ...OUT.map(o => n + o)]

/**
 * Sol décoratif autour de la carte : grille dont le trou est exactement la carte (aucun triangle dessus), sommets aux bords
 * des cases le long de la carte (le rivage tombe sur les cases d'eau du bord). `wet` par sommet (0..1), uv = (x, z) : une
 * répétition de texture par case, comme le sol `m-herbe`. ~15 k triangles pour 80 × 80, ~18 k pour 100 × 100.
 */
export function horizonGround(edge: string, cols: number, rows: number) {
  const xs = lines(cols), zs = lines(rows), nx = xs.length, nz = zs.length
  const pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2), wet = new Float32Array(nx * nz), index: number[] = []
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = xs[i], z = zs[j], k = j * nx + i, w = wetAt(edge, cols, rows, x, z)
    pos.set([x, groundY(x, z, outside(cols, rows, x, z), w), z], k * 3)
    uv.set([x, z], k * 2)
    wet[k] = w
  }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    if (xs[i] >= 0 && xs[i + 1] <= cols && zs[j] >= 0 && zs[j + 1] <= rows) continue // la carte
    const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1
    index.push(a, c, b, b, c, d) // face vers le haut (+y)
  }
  return { pos, uv, wet, index: new Uint32Array(index) }
}

/**
 * Forêt lointaine : `n` arbres au plus (x, y, z, hauteur, largeur par arbre), tirés avec une graine fixe à 16–136 cases du bord le long
 * d'un rayon issu du centre (≥ 12 cases du rectangle de la carte) (plus denses près du bord), par bosquets (bruit), jamais dans l'eau, posés sur `groundY`.
 */
export function horizonTrees(edge: string, cols: number, rows: number, n = 450) {
  let seed = 0x2f6b3a
  const rand = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const out: number[] = []
  for (let tries = 0; tries < n * 20 && out.length < n * 5; tries++) {
    const a = rand() * Math.PI * 2, r0 = rand()
    const edgeR = Math.min(cols / 2 / Math.abs(Math.cos(a) || 1e-9), rows / 2 / Math.abs(Math.sin(a) || 1e-9)) // centre → bord de la carte
    const r = edgeR + 16 + 120 * r0 * r0, x = cols / 2 + r * Math.cos(a), z = rows / 2 + r * Math.sin(a)
    const d = outside(cols, rows, x, z), w = wetAt(edge, cols, rows, x, z), h = 6 + 6 * rand(), k = rand()
    if (d < 12 || noise(x / 30, z / 30) < 0.42 || w > 0.25) continue // clairière ou eau
    out.push(x, groundY(x, z, d, w) - 0.3, z, h, h * (0.32 + 0.2 * k))
  }
  return new Float32Array(out)
}
