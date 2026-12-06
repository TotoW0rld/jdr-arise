import { fitObject, fitSize, objectCells, tokenHp, type Action } from '../game/reducer'
import { TILE } from '../game/tiles'
import { CLASSES, type GameState, type MapDef, type MapObject, type Player, type PropKind, type Token } from '../game/types'
import { isVisible, lightAt, lightSources } from '../game/vision'

export type MonsterDraft = { name: string; hp: number; init: number; xp: number; atk: string; model?: string }
/** Outil carte du MJ (les joueurs sont toujours en 'move'). */
export type Tool = { kind: 'move' } | { kind: 'fog'; reveal: boolean } | { kind: 'light' } | { kind: 'monster'; monster: MonsterDraft }
  | { kind: 'prop'; prop: PropKind | null } // pinceau décor : null = gomme
  | { kind: 'tile'; id: string | null } // pinceau sol des cartes en tuiles : null = gomme
  | { kind: 'object'; id: string; rot: number } // pose d'un objet du catalogue, rot = quarts de tour 0–3
  | { kind: 'objectErase' } // retire l'objet sous la case cliquée

export interface MapProps {
  state: GameState
  assets: Record<string, string>
  me: Player
  selected: string | null
  select: (id: string | null) => void
  tool: Tool
  onCell: (x: number, y: number) => void // clic de case avec un outil ponctuel (torche, monstre)
  ortho?: boolean // Map3D seulement : caméra orthographique vue de dessus (vue 2D des cartes en tuiles)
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
/** Action envoyée par le pinceau de l'outil courant (brouillard, décor ou sol en tuiles), null si rien à envoyer. */
export const brushAction = (tool: Tool, cells: number[]): Action | null =>
  !cells.length ? null
  : tool.kind === 'fog' ? { type: 'fogPaint', cells, reveal: tool.reveal }
  : tool.kind === 'prop' ? { type: 'paintProps', cells, kind: tool.prop }
  : tool.kind === 'tile' ? { type: 'paintTiles', cells, id: tool.id } : null
/** L'outil est-il un pinceau (glisser = peindre) ? */
export const isBrush = (tool: Tool) => tool.kind === 'fog' || tool.kind === 'prop' || tool.kind === 'tile'

/** Décor affiché : tout pour le MJ, seulement les cases visibles pour un joueur (même règle que les monstres). */
export const shownProps = (map: MapDef, tokens: Token[], isMj: boolean) =>
  (map.props ?? []).filter(p => isMj || isVisible(map, tokens, p.x, p.y))
    .map(p => (p.size ? { ...p, size: fitSize(p.x, p.y, p.size, map.cols, map.rows) } : p))

/** Objets (mode tuiles) affichés : tout pour le MJ ; un joueur voit un objet si au moins une case de son empreinte est visible. */
export const shownObjects = (map: MapDef, tokens: Token[], isMj: boolean) =>
  (map.objects ?? []).filter(o => TILE[o.id] && (isMj || objectCells(o, TILE[o.id], map.cols).some(i => isVisible(map, tokens, i % map.cols, Math.floor(i / map.cols)))))

/** La pose de cet objet serait-elle acceptée par le moteur (`placeObject`) ? Même règle : `fitObject` contre les cases déjà prises. */
export const objectFits = (map: MapDef, o: MapObject) =>
  !!fitObject(o, map.cols, map.rows, new Set((map.objects ?? []).flatMap(k => objectCells(k, TILE[k.id], map.cols))))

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
