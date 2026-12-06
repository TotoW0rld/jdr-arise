import { expect, test } from 'vitest'
import { initialState } from '../game/reducer'
import type { MapDef, Token } from '../game/types'
import { clipOf, planPath, stepWalker, track, type Walker } from './walk'

const map: MapDef = { ...initialState('T', 'h').maps[0], id: 'G', cols: 6, rows: 6 }
const tok = (x: number, y: number, walk?: Token['walk']): Token => ({ id: 'p', mapId: 'G', x, y, light: 0, walk })

test('marcheur : premier rendu sans rejouer, nouveau walk animé à la vitesse du mode, puis attente', () => {
  const ws = new Map<string, Walker>()
  track(ws, tok(2, 0, { path: [[0, 0], [1, 0], [2, 0]], mode: 'marche', seq: 3 }), 0) // déjà arrivé : pas rejoué
  const w = ws.get('p')!
  expect(stepWalker(w, 0)).toBe(false)
  expect([w.x, w.y]).toEqual([2, 0])
  track(ws, tok(2, 2, { path: [[2, 0], [2, 1], [2, 2]], mode: 'marche', seq: 4 }), 10)
  expect(stepWalker(w, 10.25)).toBe(true) // 2 cases/s : demi-case
  expect([w.x, w.y, w.dx, w.dy]).toEqual([2, 0.5, 0, 1])
  expect(clipOf(w, 10.25)).toBe('walk')
  expect(stepWalker(w, 11.5)).toBe(false)
  expect([w.x, w.y]).toEqual([2, 2])
  expect(clipOf(w, 11.5)).toBe('idle')
})

test('marcheur : moveToken (walk retiré) téléporte, walk réapparu en seq 1 rejoué ; trajet pendant une animation part de la position affichée', () => {
  const ws = new Map<string, Walker>()
  track(ws, tok(0, 0), 0)
  const w = ws.get('p')!
  track(ws, tok(4, 4), 1) // glisser du MJ
  expect([w.x, w.y, w.moving]).toEqual([4, 4, false])
  track(ws, tok(4, 2, { path: [[4, 4], [4, 3], [4, 2]], mode: 'silence', seq: 1 }), 2)
  stepWalker(w, 2 + 0.5 / 1.2) // demi-case en silence
  expect(w.y).toBeCloseTo(3.5)
  track(ws, tok(5, 2, { path: [[4, 2], [5, 2]], mode: 'course', seq: 2 }), 3) // affiché en (4 ; 3,5), départ (4, 2) : 1,5 case, saut
  expect(w.pts.slice(0, 2)).toEqual([4, 2])
  stepWalker(w, 3.1)
  track(ws, tok(5, 3, { path: [[5, 2], [5, 3]], mode: 'marche', seq: 3 }), 3.1) // affiché en (4,4 ; 2) : proche, on en part
  expect(w.pts.slice(0, 2)).toEqual([expect.closeTo(4.4), 2])
  stepWalker(w, 3.5)
  expect(clipOf({ ...w, moving: false, mode: 'silence', end: 3 }, 4)).toBe('crouch')
})

test('planPath : coût et budget (PM), case du pion ignorée, chemin impossible', () => {
  const me = tok(0, 0)
  expect(planPath(map, [me], me, { x: 0, y: 0 }, 'marche', false)).toBeUndefined()
  expect(planPath(map, [me], me, { x: 2, y: 1 }, 'silence', false, 3)).toMatchObject({ cost: 3, ok: true })
  expect(planPath(map, [me], me, { x: 2, y: 1 }, 'silence', false, 2)).toMatchObject({ cost: 3, ok: false })
  const wall = { ...tok(1, 0), id: 'a' }, wall2 = { ...tok(0, 1), id: 'b' }
  expect(planPath(map, [me, wall, wall2], me, { x: 3, y: 3 }, 'marche', false)).toEqual({ path: null, cost: 0, ok: false })
  expect(planPath(map, [me, wall], me, { x: 1, y: 0 }, 'marche', false)).toBeUndefined() // case d'un pion vu : clic = sélection
  expect(planPath(map, [me], me, { x: 1, y: 0 }, 'marche', false)).toMatchObject({ cost: 1, ok: true }) // pion non vu : ni contourné ni trahi
})
