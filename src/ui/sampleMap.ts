import type { MapProp, PropKind } from '../game/types'

// Carte d'exemple 24×16, vue du dessus, 64 px par case. Tout est déterministe (graine fixe) :
// la même carte à chaque chargement, et le décor tombe toujours hors du chemin et du ruisseau.
const COLS = 24, ROWS = 16, PX = 64, SEED = 1337

// Terrain en coordonnées de case continues (u = colonne, v = ligne).
const pathY = (u: number) => 9.3 + 2.2 * Math.sin(u * 0.3 + 0.6) // chemin de terre, de gauche à droite
const streamX = (v: number) => 17.5 + 1.2 * Math.sin(v * 0.42 + 1) // ruisseau, de haut en bas
const PATH_W = 0.8, STREAM_W = 0.55
const PLAZA = { u0: 1.6, u1: 8.4, v0: 0.6, v1: 6.4 } // dallage en ruine
const GRAVEL = { u: 21.5, v: 13.6, r: 2.1 } // zone pierreuse

export type Ground = 'herbe' | 'chemin' | 'eau' | 'pont' | 'dalle' | 'gravier'
/** Nature du sol au point (u, v), sans le bruit des bords. */
export function ground(u: number, v: number): Ground {
  const onPath = Math.abs(v - pathY(u)) < PATH_W, inWater = Math.abs(u - streamX(v)) < STREAM_W
  if (onPath && Math.abs(u - streamX(v)) < STREAM_W + 0.3) return 'pont'
  if (inWater) return 'eau'
  if (onPath) return 'chemin'
  if (u > PLAZA.u0 && u < PLAZA.u1 && v > PLAZA.v0 && v < PLAZA.v1) return 'dalle'
  if (Math.hypot(u - GRAVEL.u, v - GRAVEL.v) < GRAVEL.r) return 'gravier'
  return 'herbe'
}
/** Case traversée (même en partie) par le chemin, le pont ou le ruisseau : pas de décor dessus. */
export function blocked(x: number, y: number) {
  for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) {
    const g = ground(x + i / 4, y + j / 4)
    if (g === 'chemin' || g === 'eau' || g === 'pont') return true
  }
  return false
}

/** Décor pré-placé, cohérent avec la texture (pur, testé). */
export function sampleProps(): MapProp[] {
  const at = (kind: PropKind, cells: [number, number][]) => cells.map(([x, y]) => ({ x, y, kind }))
  return [
    // ruines sur le dallage : colonnes aux angles, pan de mur, muret effondré
    ...at('colonne', [[2, 1], [7, 1], [2, 5]]),
    ...at('mur', [[3, 1], [4, 1]]),
    ...at('muret', [[2, 3], [2, 4], [5, 5], [6, 5]]),
    // bosquet au nord-est, au-delà du ruisseau, et lisière au sud-ouest
    ...at('arbre', [[20, 1], [21, 2], [22, 1], [23, 3], [21, 4], [20, 6], [1, 13], [2, 14], [3, 13], [1, 15], [13, 2], [11, 15]]),
    // rochers sur les berges et dans la zone pierreuse
    ...at('rocher', [[15, 3], [15, 15], [20, 13], [22, 14], [21, 15], [9, 3]]),
    // caisses au bord du chemin
    ...at('caisses', [[11, 5], [12, 5], [5, 12]]),
  ]
}

// Bruit de valeur déterministe.
const hash = (x: number, y: number) => {
  let h = (x * 374761393 + y * 668265263 + SEED) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const smooth = (t: number) => t * t * (3 - 2 * t)
function vnoise(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = smooth(x - ix), fy = smooth(y - iy)
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1)
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
}
const fbm = (x: number, y: number) => vnoise(x, y) * 0.6 + vnoise(x * 2.3 + 7, y * 2.3) * 0.3 + vnoise(x * 5.1, y * 5.1 + 3) * 0.1
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t)
function rng(seed: number) { // mulberry32
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Carte d'exemple vue du dessus, générée en code (texture canvas + décor pré-placé). */
export function sampleMap(): { dataUrl: string; cols: number; rows: number; props: MapProp[] } {
  const W = COLS * PX, H = ROWS * PX
  const cv = document.createElement('canvas')
  cv.width = W; cv.height = H
  const c = cv.getContext('2d')!
  const img = c.createImageData(W, H), px = img.data
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / PX, v = y / PX
    const n = fbm(u * 0.8, v * 0.8), fine = hash(x, y) - 0.5, edge = (fbm(u * 3, v * 3) - 0.5) * 0.3
    // herbe : deux verts mêlés, plaques plus sèches
    let col = mix([52, 92, 40], [92, 132, 58], n)
    if (fbm(u * 0.5 + 40, v * 0.5) > 0.66) col = mix(col, [128, 132, 66], 0.45)
    const dp = Math.abs(v - pathY(u)) + edge, ds = Math.abs(u - streamX(v)) + edge * 0.5
    const g = ground(u, v)
    const rim = Math.min(u - PLAZA.u0, PLAZA.u1 - u, v - PLAZA.v0, PLAZA.v1 - v) // bords plus effondrés que le centre
    if (g === 'dalle' && hash(Math.floor((u + (Math.floor(v * 2) % 2) * 0.25) * 2), Math.floor(v * 2)) > 0.2 + Math.max(0, 0.8 - rim) * 0.6) {
      // dalles décalées d'une demi-dalle une ligne sur deux, joints sombres, quelques dalles manquantes (herbe)
      const su = (u + (Math.floor(v * 2) % 2) * 0.25) * 2, sv = v * 2
      const tone = 112 + hash(Math.floor(su), Math.floor(sv) + 99) * 40 + n * 20
      const joint = su % 1 < 0.06 || sv % 1 < 0.06
      col = joint ? [58, 60, 56] : [tone, tone - 4, tone - 12]
    } else if (Math.hypot(u - GRAVEL.u, v - GRAVEL.v) < GRAVEL.r + edge * 2) {
      col = mix([96, 92, 84], [138, 130, 116], hash(x >> 2, y >> 2))
    }
    if (dp < PATH_W + 0.15) col = mix(col, mix([118, 88, 56], [150, 118, 78], fbm(u * 4, v * 4)), dp < PATH_W ? 1 : 0.5)
    if (ds < STREAM_W + 0.15) col = mix(col, [70, 58, 42], 0.8) // berge boueuse
    if (ds < STREAM_W) {
      col = mix([46, 96, 118], [26, 62, 88], 1 - ds / STREAM_W)
      if (Math.sin(v * 18 + u * 2 + n * 9) > 0.93) col = mix(col, [150, 190, 205], 0.5) // reflets
    }
    if (g === 'pont') col = (u * 5) % 1 < 0.1 ? [70, 48, 28] : mix([108, 76, 44], [130, 94, 58], hash(Math.floor(u * 5), 7)) // planches
    const i = (y * W + x) * 4
    px[i] = col[0] + fine * 14; px[i + 1] = col[1] + fine * 14; px[i + 2] = col[2] + fine * 10; px[i + 3] = 255
  }
  c.putImageData(img, 0, 0)

  // touffes d'herbe et petites fleurs, hors chemin, eau et dalles
  const r = rng(SEED)
  c.lineWidth = 1.4
  for (let k = 0; k < 2600; k++) {
    const x = r() * W, y = r() * H
    if (ground(x / PX, y / PX) !== 'herbe') continue
    if (r() < 0.06) { c.fillStyle = ['#e9d36a', '#f1f1e6', '#c98bd6'][Math.floor(r() * 3)]; c.fillRect(x, y, 3, 3); continue }
    c.strokeStyle = r() < 0.5 ? 'rgba(30,62,24,.7)' : 'rgba(132,170,84,.6)'
    c.beginPath()
    for (let b = 0; b < 4; b++) { c.moveTo(x, y); c.lineTo(x + (r() - 0.5) * 10, y - 4 - r() * 7) }
    c.stroke()
  }
  // cailloux sur le chemin et dans la zone pierreuse
  for (let k = 0; k < 900; k++) {
    const x = r() * W, y = r() * H, g = ground(x / PX, y / PX)
    if (g !== 'chemin' && g !== 'gravier') continue
    c.fillStyle = r() < 0.5 ? 'rgba(60,52,44,.6)' : 'rgba(190,180,160,.55)'
    c.beginPath(); c.ellipse(x, y, 1.5 + r() * 3, 1 + r() * 2, r() * 3, 0, Math.PI * 2); c.fill()
  }
  return { dataUrl: cv.toDataURL('image/jpeg', 0.85), cols: COLS, rows: ROWS, props: sampleProps() }
}
