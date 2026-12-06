import { TILE } from './tiles'
import { VISION, type MapDef, type MapZone, type Token } from './types'

export const newRevealed = (cols: number, rows: number, on: boolean) => (on ? '1' : '0').repeat(cols * rows)

export type Light = { x: number; y: number; radius: number; h?: number } // h : hauteur de la flamme en 3D (TileDef.lightY)
/** Largeur (en cases) du dégradé au bord d'une lumière, centré sur son rayon. */
export const LIGHT_EDGE = 1.5

/** Sources de lumière/vision de la carte : torches posées, objets lumineux (`TileDef.light`, au centre de l'empreinte), tokens porteurs, et vision propre des joueurs. */
export function lightSources(map: MapDef, tokens: Token[]): Light[] {
  const base = VISION[map.vision].radius
  return [
    ...map.lights,
    ...(map.objects ?? []).filter(o => TILE[o.id]?.light).map(o => {
      const { w, d, light, lightY, lightOff: [dx, dz] = [0, 0] } = TILE[o.id], [w2, d2] = o.rot % 2 ? [d, w] : [w, d]
      // décalage tourné comme le modèle (quart de tour horaire vu de dessus : (dx, dz) → (−dz, dx))
      const [ox, oz] = [[dx, dz], [-dz, dx], [-dx, -dz], [dz, -dx]][o.rot % 4]
      return { x: o.x + (w2 - 1) / 2 + ox, y: o.y + (d2 - 1) / 2 + oz, radius: light!, h: lightY }
    }),
    ...tokens.filter(t => t.mapId === map.id && (t.light > 0 || t.playerId))
      .map(t => ({ x: t.x, y: t.y, radius: t.playerId ? Math.max(base, t.light) : t.light })),
  ]
}

/**
 * Lumière 0..1 au point (x, y) (coordonnées de case, centre de la case = entier) : la plus forte des sources.
 * 1 jusqu'à `rayon − LIGHT_EDGE/2`, 0,5 pile au rayon, 0 à `rayon + LIGHT_EDGE/2`.
 */
export const lightAt = (sources: Light[], x: number, y: number) =>
  sources.reduce((m, l) => Math.max(m, Math.min(1, 0.5 + (l.radius - Math.hypot(l.x - x, l.y - y)) / LIGHT_EDGE)), 0)

/** Côté des zones automatiques (carte à `explore` sans `zones`). */
export const ZONE_BLOCK = 16
/** Un pion de joueur débloque les zones qui ont une case à cette distance (en cases) ou moins. */
export const UNLOCK_RADIUS = 3

/** Zones d'exploration de la carte : [] si `explore` est éteint, sinon `map.zones`, ou des blocs de ZONE_BLOCK × ZONE_BLOCK. */
export function mapZones(map: MapDef): MapZone[] {
  if (!map.explore) return []
  if (map.zones?.length) return map.zones
  const out: MapZone[] = [], B = ZONE_BLOCK
  for (let by = 0; by * B < map.rows; by++) for (let bx = 0; bx * B < map.cols; bx++)
    out.push({ id: `b${bx}-${by}`, name: `Secteur ${out.length + 1}`, rects: [[bx * B, by * B, B, B]] })
  return out
}

const grids = new WeakMap<MapDef, Int16Array>()
/** Index (dans `mapZones`) de la zone de chaque case, −1 = hors zone (toujours ouverte). Première zone gagnante en cas de chevauchement. En cache par objet carte (l'état est immuable). */
export function zoneGrid(map: MapDef): Int16Array {
  let g = grids.get(map)
  if (g) return g
  g = new Int16Array(map.cols * map.rows).fill(-1)
  mapZones(map).forEach((z, k) => {
    for (const [x0, y0, w, h] of z.rects)
      for (let y = Math.max(0, y0); y < Math.min(map.rows, y0 + h); y++)
        for (let x = Math.max(0, x0); x < Math.min(map.cols, x0 + w); x++) if (g![y * map.cols + x] < 0) g![y * map.cols + x] = k
  })
  grids.set(map, g)
  return g
}

/** Index (dans `mapZones`) de la zone de la case (x, y), −1 = hors zone ou hors carte. */
export const zoneAt = (map: MapDef, x: number, y: number) =>
  x < 0 || y < 0 || x >= map.cols || y >= map.rows ? -1 : zoneGrid(map)[y * map.cols + x]

/** Index des zones qui touchent la zone `k` par un bord de case (voisines directes), triés. */
export function zoneNeighbors(map: MapDef, k: number): number[] {
  const g = zoneGrid(map), found = new Set<number>()
  for (let y = 0; y < map.rows; y++) for (let x = 0; x < map.cols; x++) {
    if (g[y * map.cols + x] !== k) continue
    for (const [i, j] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      const n = zoneAt(map, i, j)
      if (n >= 0 && n !== k) found.add(n)
    }
  }
  return [...found].sort((a, b) => a - b)
}

const locks = new WeakMap<MapDef, Uint8Array | null>()
/** 1 = case d'une zone pas débloquée (cachée et interdite aux joueurs) ; null si la carte n'est pas en exploration. En cache par objet carte. */
export function lockedCells(map: MapDef): Uint8Array | null {
  if (locks.has(map)) return locks.get(map)!
  const zones = mapZones(map)
  const out = zones.length ? Uint8Array.from(zoneGrid(map), k => k >= 0 && map.unlocked?.[zones[k].id] !== true ? 1 : 0) : null
  locks.set(map, out)
  return out
}

/** Oublie les caches de zones d'une carte : à appeler après avoir muté `unlocked`, `zones`, `explore` ou la taille d'une carte déjà lue dans la même action. */
export function forgetZones(map: MapDef) { grids.delete(map); locks.delete(map) }

/** Ids des zones encore verrouillées (pas fermées par le MJ) qui ont une case à UNLOCK_RADIUS ou moins de (x, y). */
export function zonesNear(map: MapDef, x: number, y: number, r = UNLOCK_RADIUS): string[] {
  const zones = mapZones(map), g = zoneGrid(map), found = new Set<string>()
  for (let j = Math.max(0, y - r); j <= Math.min(map.rows - 1, y + r); j++)
    for (let i = Math.max(0, x - r); i <= Math.min(map.cols - 1, x + r); i++) {
      const k = g[j * map.cols + i]
      if (k >= 0 && Math.hypot(i - x, j - y) <= r && !Object.hasOwn(map.unlocked ?? {}, zones[k].id)) found.add(zones[k].id)
    }
  return [...found]
}

/**
 * Une case est-elle visible par les joueurs ? (vision partagée par le groupe) Case révélée, zone débloquée et lumière ≥ 0,5 (dans un rayon).
 * shortcut: pas de murs ni de ligne de vue, seule la distance compte ; ajouter un tracé de murs si besoin.
 */
export function isVisible(map: MapDef, tokens: Token[], x: number, y: number): boolean {
  if (map.fog && map.revealed[y * map.cols + x] !== '1') return false
  if (lockedCells(map)?.[y * map.cols + x]) return false // zone pas encore explorée
  return map.vision === 'jour' || lightAt(lightSources(map, tokens), x, y) >= 0.5
}

/** Pions qu'une personne voit : MJ tous ; joueur ses propres pions + ceux de la carte dont la case est `isVisible`. */
export function seenTokens(map: MapDef, tokens: Token[], playerId: string, isMj: boolean): Token[] {
  return isMj ? tokens : tokens.filter(t => t.playerId === playerId || (t.mapId === map.id && isVisible(map, tokens, t.x, t.y)))
}
