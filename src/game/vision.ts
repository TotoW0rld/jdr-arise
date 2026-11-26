import { VISION, type MapDef, type Token } from './types'

export const newRevealed = (cols: number, rows: number, on: boolean) => (on ? '1' : '0').repeat(cols * rows)

/** Sources de lumière/vision de la carte : torches posées, tokens porteurs, et vision propre des joueurs. */
export function lightSources(map: MapDef, tokens: Token[]) {
  const base = VISION[map.vision].radius
  return [
    ...map.lights,
    ...tokens.filter(t => t.mapId === map.id && (t.light > 0 || t.playerId))
      .map(t => ({ x: t.x, y: t.y, radius: t.playerId ? Math.max(base, t.light) : t.light })),
  ]
}

/**
 * Une case est-elle visible par les joueurs ? (vision partagée par le groupe)
 * shortcut: pas de murs ni de ligne de vue, seule la distance compte ; ajouter un tracé de murs si besoin.
 */
export function isVisible(map: MapDef, tokens: Token[], x: number, y: number): boolean {
  if (map.fog && map.revealed[y * map.cols + x] !== '1') return false
  if (map.vision === 'jour') return true
  return lightSources(map, tokens).some(l => Math.hypot(l.x - x, l.y - y) <= l.radius)
}
