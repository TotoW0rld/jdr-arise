import { TILE } from './tiles'
import { VISION, type MapDef, type Token } from './types'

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

/**
 * Une case est-elle visible par les joueurs ? (vision partagée par le groupe) Case révélée et lumière ≥ 0,5 (dans un rayon).
 * shortcut: pas de murs ni de ligne de vue, seule la distance compte ; ajouter un tracé de murs si besoin.
 */
export function isVisible(map: MapDef, tokens: Token[], x: number, y: number): boolean {
  if (map.fog && map.revealed[y * map.cols + x] !== '1') return false
  return map.vision === 'jour' || lightAt(lightSources(map, tokens), x, y) >= 0.5
}
