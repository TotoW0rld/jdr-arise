import { tokenHp } from '../game/reducer'
import { CLASSES, type GameState, type Player, type Token } from '../game/types'

export type MonsterDraft = { name: string; hp: number; init: number; xp: number; atk: string }
/** Outil carte du MJ (les joueurs sont toujours en 'move'). */
export type Tool = { kind: 'move' } | { kind: 'fog'; reveal: boolean } | { kind: 'light' } | { kind: 'monster'; monster: MonsterDraft }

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
