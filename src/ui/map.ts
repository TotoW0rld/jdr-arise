import { fitSize, tokenHp, type Action } from '../game/reducer'
import { CLASSES, type GameState, type MapDef, type Player, type PropKind, type Token } from '../game/types'
import { isVisible, lightAt, lightSources } from '../game/vision'

export type MonsterDraft = { name: string; hp: number; init: number; xp: number; atk: string; model?: string }
/** Outil carte du MJ (les joueurs sont toujours en 'move'). */
export type Tool = { kind: 'move' } | { kind: 'fog'; reveal: boolean } | { kind: 'light' } | { kind: 'monster'; monster: MonsterDraft }
  | { kind: 'prop'; prop: PropKind | null } // pinceau décor : null = gomme

export interface MapProps {
  state: GameState
  assets: Record<string, string>
  me: Player
  selected: string | null
  select: (id: string | null) => void
  tool: Tool
  onCell: (x: number, y: number) => void // clic de case avec un outil ponctuel (torche, monstre)
}

export const MONSTER_COLOR = '#e5484d'
export const TURN_COLOR = '#ffd166'
export function tokenLook(state: GameState, t: Token) {
  const c = t.playerId ? state.players[t.playerId]?.character : null
  const [hp, max] = tokenHp(state, t)
  const ratio = max ? hp / max : 0
  return {
    name: t.monster?.name ?? c?.name ?? '?',
    color: c ? CLASSES[c.classId].accent : MONSTER_COLOR,
    ratio,
    bar: ratio > 0.5 ? '#4ade80' : ratio > 0.25 ? '#facc15' : '#ef5777', // couleur de la jauge de PV
    dead: hp <= 0,
  }
}

/** Cases touchées par le pinceau en (x, y) (Maj = 3×3), sans celles déjà peintes pendant ce glisser (`seen` est complété). */
export function brushCells(map: MapDef, x: number, y: number, big: boolean, seen: Set<number>) {
  const cells: number[] = [], r = big ? 1 : 0
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const cx = x + dx, cy = y + dy, i = cy * map.cols + cx
    if (cx >= 0 && cy >= 0 && cx < map.cols && cy < map.rows && !seen.has(i)) { seen.add(i); cells.push(i) }
  }
  return cells
}
/** Action envoyée par le pinceau de l'outil courant (brouillard ou décor), null si rien à envoyer. */
export const brushAction = (tool: Tool, cells: number[]): Action | null =>
  !cells.length ? null
  : tool.kind === 'fog' ? { type: 'fogPaint', cells, reveal: tool.reveal }
  : tool.kind === 'prop' ? { type: 'paintProps', cells, kind: tool.prop } : null

/** Décor affiché : tout pour le MJ, seulement les cases visibles pour un joueur (même règle que les monstres). */
export const shownProps = (map: MapDef, tokens: Token[], isMj: boolean) =>
  (map.props ?? []).filter(p => isMj || isVisible(map, tokens, p.x, p.y))
    .map(p => (p.size ? { ...p, size: fitSize(p.x, p.y, p.size, map.cols, map.rows) } : p))

/** Échantillons d'obscurité par côté de case (le masque est lissé à l'affichage : bord doux). */
export const SHADE_K = 4
/**
 * Masque obscurité + brouillard commun à la 2D et à la 3D : un canvas (cols·K + 2) × (rows·K + 2), couleur du fond, alpha = ce qui est caché.
 * Une marge d'un échantillon tout autour (hors carte = caché) évite que le lissage laisse fuir le bord : l'afficher en recadrant cette marge.
 * Joueur : noir hors lumière (`lightAt`) et sur le brouillard. MJ : semi-transparent (0,35 obscurité, 0,4 brouillard).
 * null en plein jour sans brouillard.
 */
export function shadeCanvas(map: MapDef, tokens: Token[], isMj: boolean): HTMLCanvasElement | null {
  const dark = map.vision === 'jour' ? 0 : isMj ? 0.35 : 1, fog = isMj ? 0.4 : 1
  if (!dark && !map.fog) return null
  const K = SHADE_K, w = map.cols * K + 2, h = map.rows * K + 2
  const sources = lightSources(map, tokens)
  const cv = document.createElement('canvas')
  cv.width = w; cv.height = h
  const c = cv.getContext('2d')!, img = c.createImageData(w, h)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = Math.floor((i - 1) / K), y = Math.floor((j - 1) / K) // case de l'échantillon (marge : hors carte)
    const d = dark && dark * (1 - lightAt(sources, (i - 0.5) / K - 0.5, (j - 0.5) / K - 0.5))
    const out = x < 0 || y < 0 || x >= map.cols || y >= map.rows
    const f = map.fog && (out || map.revealed[y * map.cols + x] !== '1') ? fog : 0
    img.data.set([5, 7, 11, Math.round(255 * (1 - (1 - d) * (1 - f)))], (j * w + i) * 4)
  }
  c.putImageData(img, 0, 0)
  return cv
}
