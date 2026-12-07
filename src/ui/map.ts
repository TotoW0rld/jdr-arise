import { useMemo } from 'react'
import { fitObject, fitSize, objectCells, tokenHp, type Action } from '../game/reducer'
import { TILE } from '../game/tiles'
import { CLASSES, type GameState, type MapDef, type MapObject, type MoveMode, type Player, type PropKind, type Token } from '../game/types'
import { cellDistance } from '../game/ranges'
import { LIGHT_EDGE, lightAt, lightSources, lockedCells, zoneGrid } from '../game/vision'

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
  moveMode?: MoveMode // mode du clic-chemin (moveAlong), choisi dans le HUD ; absent = 'marche'
  rangePreview?: { tokenId: string; range: number } | null // aperçu de portée (survol d'une compétence) : cases teintées autour du pion
}

/** `rangeCells` mémoïsé sur (case du pion, portée, grille) : rien n'est recalculé tant que le pion ne bouge pas. */
export function useRangeCells(cols: number, rows: number, x?: number, y?: number, range?: number) {
  return useMemo(() => (x === undefined || y === undefined || !range ? null : rangeCells(cols, rows, x, y, range)), [cols, rows, x, y, range])
}

/** Cases (index y * cols + x) à distance Manhattan 1..range de (x, y), dans la grille ; la case du pion est exclue. */
export function rangeCells(cols: number, rows: number, x: number, y: number, range: number): number[] {
  const out: number[] = []
  for (let cy = Math.max(0, y - range); cy <= Math.min(rows - 1, y + range); cy++)
    for (let cx = Math.max(0, x - range); cx <= Math.min(cols - 1, x + range); cx++) {
      const d = cellDistance({ x, y }, { x: cx, y: cy })
      if (d > 0 && d <= range) out.push(cy * cols + cx)
    }
  return out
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

/** Cases d'une grille sur le segment (x0, y0) → (x1, y1), extrémités incluses, dans l'ordre (Bresenham). */
export function lineCells(x0: number, y0: number, x1: number, y1: number): [number, number][] {
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, out: [number, number][] = []
  for (let err = dx + dy; ;) {
    out.push([x0, y0])
    if (x0 === x1 && y0 === y1) return out
    const e2 = 2 * err
    if (e2 >= dy) { err += dy; x0 += sx }
    if (e2 <= dx) { err += dx; y0 += sy }
  }
}
/** Glisser de pinceau en cours : cases déjà peintes et dernière case pointée. */
export type Stroke = { seen: Set<number>; last?: { x: number; y: number } }
/**
 * Cases touchées par le pinceau sur le segment de la case précédente du glisser jusqu'à (x, y) (un mouvement rapide
 * ne saute pas de case ; Maj = 3×3 sur chaque case du segment), sans celles déjà peintes (`stroke` est complété).
 * `c` null = pointeur hors carte : le trait est coupé (le retour sur la carte ne peint pas le segment depuis la sortie).
 */
export function brushCells(map: MapDef, c: { x: number; y: number } | null, big: boolean, stroke: Stroke) {
  const from = stroke.last ?? c
  stroke.last = c ?? undefined
  if (!c || !from) return []
  const { x, y } = c, cells: number[] = [], r = big ? 1 : 0
  for (const [lx, ly] of lineCells(from.x, from.y, x, y)) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const cx = lx + dx, cy = ly + dy, i = cy * map.cols + cx
    if (cx >= 0 && cy >= 0 && cx < map.cols && cy < map.rows && !stroke.seen.has(i)) { stroke.seen.add(i); cells.push(i) }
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

/**
 * Cases cachées comme une zone verrouillée : `lockedCells`, plus, si `onlyZone` est donné (index de `mapZones`),
 * toutes les cases hors de cette zone (le joueur en 3D ne voit que la zone de son pion). null = aucune.
 */
function outOfZone(map: MapDef, onlyZone?: number): Uint8Array | null {
  const lock = lockedCells(map)
  if (onlyZone === undefined || !lock) return lock
  const g = zoneGrid(map)
  return lock.map((v, i) => (v || g[i] !== onlyZone ? 1 : 0))
}

/**
 * Cases visibles par les joueurs (1 = visible), index y * cols + x : exactement `isVisible` sur chaque case, mais calculé
 * en une passe (chaque source ne parcourt que les cases de son rayon). À mémoriser côté composant (useMemo).
 * `onlyZone` : en plus, seules les cases de cette zone (index de `mapZones`) sont visibles.
 */
export function visibleCells(map: MapDef, tokens: Token[], onlyZone?: number): Uint8Array {
  const { cols, rows } = map, vis = new Uint8Array(cols * rows), lock = outOfZone(map, onlyZone)
  if (map.vision === 'jour') vis.fill(1)
  else for (const l of lightSources(map, tokens)) {
    const one = [l] // lightAt ≥ 0,5 ⇔ distance ≤ rayon : seules les cases du carré englobant
    for (let y = Math.max(0, Math.ceil(l.y - l.radius)); y <= Math.min(rows - 1, Math.floor(l.y + l.radius)); y++)
      for (let x = Math.max(0, Math.ceil(l.x - l.radius)); x <= Math.min(cols - 1, Math.floor(l.x + l.radius)); x++)
        if (lightAt(one, x, y) >= 0.5) vis[y * cols + x] = 1
  }
  for (let i = 0; i < vis.length; i++) if ((map.fog && map.revealed[i] !== '1') || lock?.[i]) vis[i] = 0
  return vis
}

/** Décor affiché : tout pour le MJ, seulement les cases visibles (`visibleCells`) pour un joueur (même règle que les monstres). */
export const shownProps = (map: MapDef, vis: Uint8Array, isMj: boolean) =>
  (map.props ?? []).filter(p => isMj || vis[p.y * map.cols + p.x])
    .map(p => (p.size ? { ...p, size: fitSize(p.x, p.y, p.size, map.cols, map.rows) } : p))

/** Objets (mode tuiles) affichés : tout pour le MJ ; un joueur voit un objet si au moins une case de son empreinte est visible. */
export const shownObjects = (map: MapDef, vis: Uint8Array, isMj: boolean) =>
  (map.objects ?? []).filter(o => TILE[o.id] && (isMj || objectCells(o, TILE[o.id], map.cols).some(i => vis[i])))

/**
 * Clé de partage d'une texture glTF entre modèles (`Tiles3D`) : URL de son image, résolue depuis le dossier du .glb
 * (`path`, comme GLTFLoader) et normalisée (`../`). null = image embarquée ou absente (pas partagée).
 */
export function imageKey(json: { textures?: { source?: number }[]; images?: { uri?: string }[] }, path: string, texture: number): string | null {
  const uri = json.images?.[json.textures?.[texture]?.source ?? -1]?.uri
  return uri && !uri.startsWith('data:') ? new URL(uri, new URL(path, 'http://local/')).href : null
}

/**
 * Rendu 3D des objets en tuiles : les objets « spéciaux » (clé `y * cols + x` de leur case d'ancrage dans `special` :
 * estompés, toit ouvert) restent seuls ; les autres sont regroupés par id de modèle (un `InstancedMesh` par groupe et par partie du modèle).
 */
export function instanceGroups(objects: MapObject[], special: Set<number>, cols: number) {
  const groups = new Map<string, MapObject[]>(), alone: MapObject[] = []
  for (const o of objects) {
    if (special.has(o.y * cols + o.x)) { alone.push(o); continue }
    if (!groups.has(o.id)) groups.set(o.id, [])
    groups.get(o.id)!.push(o)
  }
  return { groups: [...groups], special: alone }
}

/** La pose de cet objet serait-elle acceptée par le moteur (`placeObject`) ? Même règle : `fitObject` contre les cases déjà prises. */
export const objectFits = (map: MapDef, o: MapObject) =>
  !!fitObject(o, map.cols, map.rows, new Set((map.objects ?? []).flatMap(k => objectCells(k, TILE[k.id], map.cols))))

/** Échantillons d'obscurité par côté de case (le masque est lissé à l'affichage : bord doux). */
export const SHADE_K = 4
/**
 * Masque obscurité + brouillard + zones verrouillées commun à la 2D et à la 3D : alpha (0–255 = caché) de chaque échantillon
 * d'une grille (cols·K + 2) × (rows·K + 2), ligne par ligne. Une marge d'un échantillon tout autour (hors carte = caché) évite
 * que le lissage laisse fuir le bord : l'afficher en recadrant cette marge.
 * Joueur : noir hors lumière (`lightAt`, sans mémoire), opaque sur le brouillard et les zones verrouillées.
 * MJ : semi-transparent (0,35 obscurité, 0,4 brouillard et zone verrouillée). null en plein jour sans brouillard ni exploration.
 * `onlyZone` (joueur en 3D) : les cases hors de cette zone sont cachées comme une zone verrouillée.
 */
export function shadeAlpha(map: MapDef, tokens: Token[], isMj: boolean, onlyZone?: number): Uint8ClampedArray | null {
  const dark = map.vision === 'jour' ? 0 : isMj ? 0.35 : 1, fog = isMj ? 0.4 : 1, lock = outOfZone(map, onlyZone)
  if (!dark && !map.fog && !lock) return null
  const K = SHADE_K, w = map.cols * K + 2, h = map.rows * K + 2
  // échantillon i ↔ coordonnée de case (i − 0,5)/K − 0,5 ; chaque source n'éclaire que les échantillons à sa portée
  const light = new Float32Array(w * h), at = (i: number) => (i - 0.5) / K - 0.5, idx = (c: number) => (c + 0.5) * K + 0.5
  if (dark) for (const l of lightSources(map, tokens)) {
    const one = [l], R = l.radius + LIGHT_EDGE / 2
    for (let j = Math.max(0, Math.floor(idx(l.y - R))); j <= Math.min(h - 1, Math.ceil(idx(l.y + R))); j++)
      for (let i = Math.max(0, Math.floor(idx(l.x - R))); i <= Math.min(w - 1, Math.ceil(idx(l.x + R))); i++) {
        const v = lightAt(one, at(i), at(j))
        if (v > light[j * w + i]) light[j * w + i] = v
      }
  }
  const out = new Uint8ClampedArray(w * h)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = Math.floor((i - 1) / K), y = Math.floor((j - 1) / K) // case de l'échantillon (marge : hors carte)
    const outside = x < 0 || y < 0 || x >= map.cols || y >= map.rows
    // marge : verrouillée comme la case voisine (une carte toute débloquée n'a pas de liseré)
    const near = Math.min(map.rows - 1, Math.max(0, y)) * map.cols + Math.min(map.cols - 1, Math.max(0, x))
    const f = (map.fog && (outside || map.revealed[y * map.cols + x] !== '1')) || lock?.[near] ? fog : 0
    const k = j * w + i
    if (f === 1) { out[k] = 255; continue } // déjà opaque : pas de calcul d'obscurité
    const d = dark * (1 - light[k])
    out[k] = Math.round(255 * (1 - (1 - d) * (1 - f)))
  }
  return out
}

/** `shadeAlpha` en canvas (couleur du fond, alpha = caché), pour la 2D (drawImage) et la 3D (CanvasTexture). */
export function shadeCanvas(map: MapDef, tokens: Token[], isMj: boolean): HTMLCanvasElement | null {
  const a = shadeAlpha(map, tokens, isMj)
  return a && alphaCanvas(a, map.cols * SHADE_K + 2, map.rows * SHADE_K + 2)
}
export function alphaCanvas(a: Uint8ClampedArray, w: number, h: number): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = w; cv.height = h
  const c = cv.getContext('2d')!, img = c.createImageData(w, h)
  for (let k = 0, p = img.data; k < a.length; k++) { p[k * 4] = 5; p[k * 4 + 1] = 7; p[k * 4 + 2] = 11; p[k * 4 + 3] = a[k] }
  c.putImageData(img, 0, 0)
  return cv
}
