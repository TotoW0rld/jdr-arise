// Chemins sur la grille (déplacements à la Dofus) : 4 directions, un pas = une case. Pur, utilisé par l'UI (survol) et l'hôte (validation).
import { blockedCells } from './reducer'
import { STEP_COST } from './rules'
import type { MapDef, MoveMode, Token } from './types'
import { lockedCells } from './vision'

type Cell = { x: number; y: number }
type Opts = { tokenId: string; isMj: boolean }
/** Pas au plus dans un chemin (au-delà, l'hôte refuse). */
export const MAX_PATH = 200

export const stepCost = (mode: MoveMode) => STEP_COST[mode]
/** Coût d'un chemin (départ compris) : nombre de pas × coût du mode. */
export const pathCost = (path: [number, number][], mode: MoveMode) => Math.max(0, path.length - 1) * stepCost(mode)

/** 1 = case interdite : bloquée (tous, MJ compris), occupée par un autre pion de la carte, zone verrouillée (joueur). */
function walls(map: MapDef, tokens: Token[], o: Opts): Uint8Array {
  const w = new Uint8Array(map.cols * map.rows)
  for (const i of blockedCells(map)) w[i] = 1
  const locked = o.isMj ? null : lockedCells(map)
  if (locked) for (let i = 0; i < w.length; i++) w[i] |= locked[i]
  for (const t of tokens) if (t.mapId === map.id && t.id !== o.tokenId) w[t.y * map.cols + t.x] = 1
  return w
}

/**
 * Parcours en largeur depuis `from` : tous les pas coûtent pareil, c'est donc un plus court chemin exact (équivalent à A*),
 * en O(cases) avec des tableaux typés. S'arrête sur `stop` ou à `maxSteps` pas.
 */
function bfs(map: MapDef, w: Uint8Array, from: Cell, maxSteps: number, stop = -1) {
  const { cols, rows } = map, n = cols * rows
  const dist = new Int32Array(n).fill(-1), prev = new Int32Array(n), queue = new Int32Array(n)
  const s0 = from.y * cols + from.x
  dist[s0] = 0; queue[0] = s0
  let head = 0, tail = 1
  while (head < tail) {
    const i = queue[head++]
    if (i === stop) break
    if (dist[i] >= maxSteps) continue
    const x = i % cols, y = (i - x) / cols
    for (const j of [x + 1 < cols ? i + 1 : -1, x > 0 ? i - 1 : -1, y + 1 < rows ? i + cols : -1, y > 0 ? i - cols : -1])
      if (j >= 0 && dist[j] < 0 && !w[j]) { dist[j] = dist[i] + 1; prev[j] = i; queue[tail++] = j }
  }
  return { dist, prev }
}

const inGrid = (map: MapDef, c: Cell) => Number.isInteger(c.x) && Number.isInteger(c.y) && c.x >= 0 && c.y >= 0 && c.x < map.cols && c.y < map.rows

/** Plus court chemin en 4 directions, cases du départ (compris) à l'arrivée ; null si impossible, trop cher (`maxCost`), plus long que MAX_PATH ou arrivée = départ. */
export function findPath(map: MapDef, tokens: Token[], from: Cell, to: Cell, opts: Opts & { maxCost?: number; mode?: MoveMode }): [number, number][] | null {
  if (!inGrid(map, from) || !inGrid(map, to) || (from.x === to.x && from.y === to.y)) return null
  const w = walls(map, tokens, opts), goal = to.y * map.cols + to.x
  if (w[goal]) return null
  const steps = Math.min(MAX_PATH, opts.maxCost === undefined ? Infinity : Math.floor(opts.maxCost / stepCost(opts.mode ?? 'marche')))
  const { dist, prev } = bfs(map, w, from, steps, goal)
  if (dist[goal] < 0) return null
  const path: [number, number][] = []
  for (let i = goal, k = dist[goal]; k >= 0; i = prev[i], k--) path.push([i % map.cols, Math.floor(i / map.cols)])
  return path.reverse()
}

/** Cases atteignables (départ exclu) avec `budget` PM : index y * cols + x → coût minimal. */
export function reachable(map: MapDef, tokens: Token[], from: Cell, budget: number, opts: Opts & { mode: MoveMode }): Map<number, number> {
  const out = new Map<number, number>()
  if (!inGrid(map, from)) return out
  const cost = stepCost(opts.mode)
  const { dist } = bfs(map, walls(map, tokens, opts), from, Math.min(MAX_PATH, Math.floor(budget / cost)))
  dist.forEach((d, i) => { if (d > 0) out.set(i, d * cost) })
  return out
}

/** Validation hôte d'un chemin reçu (départ = position actuelle du token, pas adjacents en 4 directions, mêmes interdits que findPath) : message de refus ou null. */
export function checkPath(map: MapDef, tokens: Token[], path: unknown, opts: Opts): string | null {
  const t = tokens.find(t => t.id === opts.tokenId && t.mapId === map.id)
  if (!t || !Array.isArray(path) || path.length < 2 || path.length > MAX_PATH + 1) return 'Chemin invalide'
  const blocked = blockedCells(map), locked = opts.isMj ? null : lockedCells(map)
  const occupied = new Set(tokens.filter(o => o.mapId === map.id && o.id !== t.id).map(o => o.y * map.cols + o.x))
  let px = t.x, py = t.y
  for (let k = 0; k < path.length; k++) {
    const c = path[k]
    if (!Array.isArray(c) || c.length !== 2 || !inGrid(map, { x: c[0], y: c[1] })) return 'Chemin invalide'
    const [x, y] = c as [number, number], i = y * map.cols + x
    if (k === 0) { if (x !== t.x || y !== t.y) return 'Chemin invalide'; continue }
    if (Math.abs(x - px) + Math.abs(y - py) !== 1) return 'Chemin invalide'
    if (locked?.[i]) return 'Zone inexplorée' // avant le blocage : ne trahit pas un objet plein d'une zone cachée
    if (blocked.has(i)) return 'Case infranchissable'
    if (occupied.has(i)) return 'Case occupée'
    px = x; py = y
  }
  return null
}
