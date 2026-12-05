import { fitSize } from '../game/reducer'
import type { MapProp, PropKind } from '../game/types'

/** Pixels RGBA d'une image (forme de `ImageData`, sans dépendre du DOM). */
export interface Pixels { data: Uint8ClampedArray; width: number; height: number }

type Kind = 'eau' | 'canopee' | 'buisson' | 'bois' | 'rocher'
type Range = { h?: [number, number]; s?: [number, number]; v?: [number, number] } // teinte en degrés (h0 > h1 = passe par 0), s et v 0..1

/**
 * Seuils par défaut de la détection (seul endroit où ils vivent).
 * `pixel` : couleur d'un pixel de chaque classe ; l'ordre des clés est la priorité quand un pixel ou une case hésite.
 * `part` : proportion minimale de pixels de la classe pour que la case la prenne.
 */
export const THRESHOLDS = {
  pixel: {
    eau: { h: [170, 215], s: [0.18, 1], v: [0.6, 1] }, // bleu clair / cyan
    canopee: { h: [100, 200], s: [0.12, 1], v: [0, 0.6] }, // vert bleuté sombre (l'herbe, même foncée, est plus jaune ; au-delà de v 0,6 ou h 200 on prend l'ombre des berges)
    buisson: { h: [335, 22], s: [0.38, 1], v: [0.45, 1] }, // rouge / magenta saturé
    bois: { h: [15, 50], s: [0.2, 0.6], v: [0.2, 0.62] }, // brun
    rocher: { s: [0, 0.2], v: [0.4, 0.85] }, // gris peu saturé (le chemin beige est plus clair)
  } satisfies Record<Kind, Range>,
  part: { eau: 0.35, canopee: 0.5, buisson: 0.3, bois: 0.3, rocher: 0.35 } satisfies Record<Kind, number>,
  samples: 6, // échantillons par côté de case (6 × 6)
}
export type Thresholds = typeof THRESHOLDS

const KINDS = Object.keys(THRESHOLDS.pixel) as Kind[]
const inRange = (x: number, [a, b]: [number, number]) => (a <= b ? x >= a && x <= b : x >= a || x <= b)

/** Classe d'un pixel RGB, ou null (sol : herbe, chemin, traits noirs…). */
function classOf(r: number, g: number, b: number, t: Thresholds): Kind | null {
  const max = Math.max(r, g, b), min = Math.min(r, g, b), c = max - min
  const v = max / 255, s = max ? c / max : 0
  const h = !c ? 0 : max === r ? (60 * ((g - b) / c) + 360) % 360 : max === g ? 60 * ((b - r) / c) + 120 : 60 * ((r - g) / c) + 240
  for (const k of KINDS) {
    const q: Range = t.pixel[k]
    if ((!q.h || inRange(h, q.h)) && (!q.s || inRange(s, q.s)) && (!q.v || inRange(v, q.v))) return k
  }
  return null
}

/**
 * Pur : classe chaque case de la grille par la couleur de ses pixels → décor.
 * L'image couvre toute la grille (cases éventuellement non carrées, comme au rendu).
 * shortcut: détection approximative par couleurs (pas de formes ni d'apprentissage), le MJ corrige au pinceau ; passer à mieux si les cartes importées sont très variées.
 */
export function detectDecor(px: Pixels, cols: number, rows: number, t: Thresholds = THRESHOLDS): MapProp[] {
  const n = t.samples
  const share: Record<Kind, number>[] = [] // proportion de chaque classe, par case
  const cls: (Kind | null)[] = []
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const count = { eau: 0, canopee: 0, buisson: 0, bois: 0, rocher: 0 }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const sx = Math.min(px.width - 1, Math.floor(((x + (i + 0.5) / n) * px.width) / cols))
      const sy = Math.min(px.height - 1, Math.floor(((y + (j + 0.5) / n) * px.height) / rows))
      const o = (sy * px.width + sx) * 4, k = classOf(px.data[o], px.data[o + 1], px.data[o + 2], t)
      if (k) count[k] += 1 / (n * n)
    }
    share.push(count)
    cls.push(KINDS.find(k => count[k] >= t.part[k]) ?? null)
  }
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= cols || y >= rows ? undefined : cls[y * cols + x])
  const near = (x: number, y: number, k: Kind) => [-1, 0, 1].some(dy => [-1, 0, 1].some(dx => (dx || dy) && at(x + dx, y + dy) === k))

  // lissage, sur une copie pour ne pas dépendre de l'ordre de parcours
  const out = cls.slice()
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const i = y * cols + x, k = cls[i]
    if (k === null && ((at(x - 1, y) === 'eau' && at(x + 1, y) === 'eau') || (at(x, y - 1) === 'eau' && at(x, y + 1) === 'eau'))) out[i] = 'eau' // trou dans un ruisseau
    else if ((k === 'eau' || k === 'rocher') && !near(x, y, k)) out[i] = null // case isolée : bruit
    else if (k === 'buisson' && [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dx, dy]) => at(x + dx, y + dy) === 'eau')) out[i] = null // planches rouges d'un pont : on garde le passage
  }

  // canopée et bois : un élément par bloc aligné side × side (bloc tronqué au bord compris) dont plus de la moitié des cases sont de la classe
  const props: MapProp[] = []
  const taken = new Set<number>() // un élément par case
  const perBlock = (k: Kind, side: number, place: (x: number, y: number, hit: number[]) => MapProp) => {
    for (let y = 0; y < rows; y += side) for (let x = 0; x < cols; x += side) {
      const cells: number[] = []
      for (let dy = 0; dy < side && y + dy < rows; dy++) for (let dx = 0; dx < side && x + dx < cols; dx++) cells.push((y + dy) * cols + x + dx)
      const hit = cells.filter(i => out[i] === k && !taken.has(i))
      if (hit.length * 2 <= cells.length) continue
      const p = place(x, y, hit)
      taken.add(p.y * cols + p.x); props.push(p)
    }
  }
  // grand arbre 3×3 ancré sur la case centrale du bloc ; au bord, ancrage décalé pour que tout le bloc tienne dans la grille (fitSize réduit si la grille est trop petite)
  perBlock('canopee', 3, (x, y) => {
    const ax = Math.max(0, Math.min(x + 1, cols - 2)), ay = Math.max(0, Math.min(y + 1, rows - 2)) // bloc décalé vers l'intérieur au bord
    const size = fitSize(ax, ay, 3, cols, rows)
    return { x: ax, y: ay, kind: 'arbre', ...(size > 1 ? { size } : {}) }
  })
  // tas de bois 2×2 : un tronc (taille 1) sur la case la plus boisée
  perBlock('bois', 2, (_x, _y, hit) => {
    const i = hit.reduce((a, b) => (share[b].bois > share[a].bois ? b : a))
    return { x: i % cols, y: Math.floor(i / cols), kind: 'tronc' }
  })
  const KIND: Record<'eau' | 'buisson' | 'rocher', PropKind> = { eau: 'eau', buisson: 'buisson', rocher: 'rocher' }
  for (let i = 0; i < cols * rows; i++) {
    const k = out[i]
    if (k && k !== 'canopee' && k !== 'bois' && !taken.has(i)) props.push({ x: i % cols, y: Math.floor(i / cols), kind: KIND[k] })
  }
  return props.slice(0, 2000) // limite de `setProps`
}

/** Grille annoncée dans le nom d'une battle map (« 44x32 », « 44×32 », « 30 X 20 ») ; null si absente ou hors 4–80. */
export function gridFromName(name: string): { cols: number; rows: number } | null {
  const m = name.match(/(\d{1,3})\s*[x×]\s*(\d{1,3})/i)
  const cols = Number(m?.[1]), rows = Number(m?.[2])
  return m && cols >= 4 && cols <= 80 && rows >= 4 && rows <= 80 ? { cols, rows } : null
}

/** Côté maximal de l'image analysée : au-delà, elle est réduite (toute l'image reste dessinée, donc le calage grille ne change pas). */
const MAX_SIDE = 2048

/** DOM : charge l'image (data URL), lit ses pixels via un canvas et appelle `detectDecor`. */
export async function detectFromImage(dataUrl: string, cols: number, rows: number, t: Thresholds = THRESHOLDS): Promise<MapProp[]> {
  const img = new Image()
  img.src = dataUrl
  await img.decode()
  const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
  const cv = document.createElement('canvas')
  cv.width = Math.max(1, Math.round(img.naturalWidth * k)); cv.height = Math.max(1, Math.round(img.naturalHeight * k))
  const ctx = cv.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(img, 0, 0, cv.width, cv.height)
  return detectDecor(ctx.getImageData(0, 0, cv.width, cv.height), cols, rows, t)
}
