// Déplacements à la Dofus côté affichage (2D et 3D) : pion qui clique, chemin prévu, et animation synchronisée par `Token.walk`.
// Pur (pas de three ni de DOM) : testé par walk.test.ts.
import { findPath, pathCost } from '../game/path'
import { activeTokenId } from '../game/reducer'
import type { GameState, MapDef, MoveMode, Player, Token } from '../game/types'
import type { Tool } from './map'

/** Vitesse d'animation en cases par seconde, par mode. */
export const WALK_SPEED: Record<MoveMode, number> = { marche: 2, course: 4, silence: 1.2 }
/** Couleur de l'aperçu du chemin par mode ; chemin refusé (trop cher, impossible) : PATH_BAD. */
export const PATH_COLOR: Record<MoveMode, string> = { marche: '#7dd3fc', course: '#fbbf24', silence: '#c4b5fd' }
export const PATH_BAD = '#ff3b3b'
/** Secondes passées accroupi (Crouch_Idle_Loop) après une marche silencieuse. */
export const CROUCH_HOLD = 5

/** Pion que déplace un clic sur une case : le pion sélectionné s'il est à soi (MJ : n'importe lequel, outil `move`), sinon (joueur) le sien. */
export function moverOf(tokens: Token[], me: Player, selected: string | null, tool: Tool): Token | undefined {
  const isMj = me.role === 'mj'
  if (isMj && tool.kind !== 'move') return undefined
  return tokens.find(t => t.id === selected && (isMj || t.playerId === me.id)) ?? (isMj ? undefined : tokens.find(t => t.playerId === me.id))
}

/** PM disponibles si le déplacement est limité : combat et pion du tour (PM restants), joueur hors de son tour (0) ; undefined = libre. */
export function budgetOf(state: GameState, t: Token, isMj: boolean): number | undefined {
  if (!state.combat) return undefined
  if (activeTokenId(state) === t.id) return state.combat.pm?.[t.id]
  return isMj ? undefined : 0
}

/** Pion de `tokens` (ceux que l'on voit, `seenTokens`) sur la case `c` de la carte, hors `except`. Un clic dessus le sélectionne. */
export const tokenAt = (tokens: Token[], mapId: string, c: { x: number; y: number }, except?: string) =>
  tokens.find(t => t.mapId === mapId && t.x === c.x && t.y === c.y && t.id !== except)

/** Chemin prévu vers `to` : `path` null = impossible ; `ok` = l'hôte l'accepterait (coût ≤ budget). */
export type Plan = { path: [number, number][] | null; cost: number; ok: boolean }
/**
 * `tokens` = pions vus par la personne (`seenTokens`), comme la validation de l'hôte : un pion caché n'est ni contourné ni trahi
 * (l'hôte arrête le pion devant). undefined (pas d'aperçu, pas d'envoi) si `to` est la case du pion ou celle d'un autre pion vu (clic = sélection).
 */
export function planPath(map: MapDef, tokens: Token[], from: Token, to: { x: number; y: number }, mode: MoveMode, isMj: boolean, budget?: number): Plan | undefined {
  if ((from.x === to.x && from.y === to.y) || tokenAt(tokens, map.id, to, from.id)) return undefined
  const path = findPath(map, tokens, from, to, { tokenId: from.id, isMj, mode })
  const cost = path ? pathCost(path, mode) : 0
  return { path, cost, ok: !!path && (budget === undefined || cost <= budget) }
}

/**
 * Position affichée d'un pion (en cases, coin de case = entier) : suit `Token.walk` à WALK_SPEED, sinon la position d'état.
 * `pts` = points du trajet à plat [x0, y0, x1, y1…] ; `dx`, `dy` = direction du pas en cours ; `end` = fin du dernier trajet (s) ;
 * `yaw` = orientation affichée (3D, adoucie par l'appelant).
 */
export interface Walker { seq: number; pts: number[]; t0: number; mode: MoveMode; x: number; y: number; dx: number; dy: number; moving: boolean; end: number; yaw: number }

/**
 * Met le marcheur du pion à jour avec l'état (à chaque rendu). Un `walk` nouveau (seq différent, ou walk apparu après un moveToken
 * qui l'avait retiré) démarre l'animation à `now` ; un pion vu pour la première fois ne rejoue pas son dernier trajet ;
 * walk retiré = téléportation. Un trajet qui arrive pendant une animation part de la position affichée si elle est à moins
 * d'une case et demie de son départ (sinon saut au départ).
 */
export function track(ws: Map<string, Walker>, t: Token, now: number) {
  const seq = t.walk?.seq ?? 0
  const w = ws.get(t.id)
  if (!w) { ws.set(t.id, { seq, pts: [], t0: 0, mode: t.walk?.mode ?? 'marche', x: t.x, y: t.y, dx: 0, dy: 1, moving: false, end: -Infinity, yaw: 0 }); return }
  if (seq !== w.seq) {
    w.seq = seq
    w.moving = false
    if (t.walk && t.walk.path.length) {
      const [x0, y0] = t.walk.path[0], gap = Math.hypot(w.x - x0, w.y - y0)
      w.pts = gap > 0.01 && gap < 1.5 ? [w.x, w.y] : []
      for (const [x, y] of t.walk.path) w.pts.push(x, y)
      w.t0 = now; w.mode = t.walk.mode; w.moving = true
      return
    }
  }
  if (!w.moving) { w.x = t.x; w.y = t.y }
}

/** Oublie les marcheurs des pions absents de `tokens`. */
export function prune(ws: Map<string, Walker>, tokens: Token[]) {
  if (ws.size > tokens.length) for (const id of ws.keys()) if (!tokens.some(t => t.id === id)) ws.delete(id)
}

/** Avance le marcheur à l'instant `now` (s), sans allocation ; true tant qu'il marche. */
export function stepWalker(w: Walker, now: number): boolean {
  if (!w.moving) return false
  let d = (now - w.t0) * WALK_SPEED[w.mode]
  const p = w.pts
  for (let i = 0; i + 3 < p.length; i += 2) {
    const ax = p[i], ay = p[i + 1], bx = p[i + 2], by = p[i + 3], len = Math.hypot(bx - ax, by - ay)
    if (d < len) {
      const k = d / len
      w.x = ax + (bx - ax) * k; w.y = ay + (by - ay) * k; w.dx = bx - ax; w.dy = by - ay
      return true
    }
    d -= len
  }
  w.x = p[p.length - 2]; w.y = p[p.length - 1]
  w.moving = false; w.end = now
  return false
}

/** Animation voulue (3D) : marche selon le mode, puis attente (accroupi CROUCH_HOLD s après une marche silencieuse). */
export type Clip = 'idle' | 'walk' | 'run' | 'sneak' | 'crouch'
export const clipOf = (w: Walker, now: number): Clip =>
  w.moving ? (w.mode === 'course' ? 'run' : w.mode === 'silence' ? 'sneak' : 'walk') : w.mode === 'silence' && now - w.end < CROUCH_HOLD ? 'crouch' : 'idle'
