import { expect, test } from 'vitest'
import type { MapDef } from '../game/types'
import { lockedCells } from '../game/vision'
import { BLOCK, SPRITE_PAD, blockRes, blocksToDraw, footprint, mapBlocks, spritePlace, toEvict, toPlace } from './tiles2d'

test('spritePlace : centre de l’empreinte tournée, taille du sprite avant rotation, quart de tour horaire', () => {
  // m-maison-pierre : 4 × 3 cases
  expect(spritePlace({ x: 2, y: 5, id: 'm-maison-pierre', rot: 0 })).toEqual({ cx: 4, cy: 6.5, w: 4 + 2 * SPRITE_PAD, h: 3 + 2 * SPRITE_PAD, angle: 0 })
  const r1 = spritePlace({ x: 2, y: 5, id: 'm-maison-pierre', rot: 1 }) // empreinte 3 × 4
  expect([r1.cx, r1.cy, r1.w, r1.angle]).toEqual([3.5, 7, 4 + 2 * SPRITE_PAD, Math.PI / 2])
  expect(footprint({ id: 'm-maison-pierre', rot: 3 })).toEqual([3, 4])
})

test('toPlace : la case pointée est au centre de l’empreinte ; id inconnu = rien', () => {
  expect(toPlace({ id: 'm-maison-pierre', rot: 0 }, { x: 10, y: 10 })).toEqual({ x: 9, y: 9, id: 'm-maison-pierre', rot: 0 })
  expect(toPlace({ id: 'm-maison-pierre', rot: 1 }, { x: 10, y: 10 })).toEqual({ x: 9, y: 9, id: 'm-maison-pierre', rot: 1 })
  expect(toPlace({ id: 'v-mur', rot: 2 }, { x: 3, y: 4 })).toEqual({ x: 3, y: 4, id: 'v-mur', rot: 2 })
  expect(toPlace({ id: 'nope', rot: 0 }, { x: 3, y: 4 })).toBeNull()
})

// Carte 40 × 20 : blocs 3 × 2 (le dernier rang et la dernière colonne tronqués)
const map: MapDef = {
  id: 'm', name: 'm', imageId: null, cols: 40, rows: 20, vision: 'jour', fog: false, lights: [], revealed: '1'.repeat(800), mode: 'tuiles',
  tiles: Array.from({ length: 800 }, (_, i) => (i % 40 < 16 ? 'm-paves' : i % 40 < 32 ? 'm-herbe' : '')),
  objects: [
    { x: 14, y: 2, id: 'm-maison-pierre', rot: 0 }, // x 14..17 : à cheval sur les blocs 0 et 1
    { x: 2, y: 2, id: 'm-table', rot: 0 }, // h 0,8
    { x: 2, y: 3, id: 'm-tapis', rot: 0 }, // h 0 : dessiné avant la table
    { x: 20, y: 5, id: 'inconnu', rot: 0 },
  ],
}

test('mapBlocks : découpage, objets dans chaque bloc touché, ordre par hauteur, sprites à charger', () => {
  const b = mapBlocks(map)
  expect([...b.keys()]).toEqual(['0,0', '1,0', '2,0', '0,1', '1,1', '2,1'])
  expect(b.get('2,1')).toMatchObject({ x0: 32, y0: 16, w: 8, h: 4 })
  expect(b.get('0,0')!.objects.map(o => o.id)).toEqual(['m-tapis', 'm-table', 'm-maison-pierre'])
  expect(b.get('1,0')!.objects.map(o => o.id)).toEqual(['m-maison-pierre'])
  expect(b.get('2,0')!.objects).toEqual([])
  expect(b.get('0,0')!.ids.sort()).toEqual(['m-maison-pierre', 'm-paves', 'm-table', 'm-tapis'])
  expect(b.get('2,0')!.ids).toEqual([]) // sols vides
  expect(b.get('0,0')!.sig).not.toEqual(mapBlocks({ ...map, objects: [] }).get('0,0')!.sig)
  // un sol peint dans le bloc 1 ne change que lui
  const tiles = [...map.tiles!]; tiles[20] = 'm-terre'
  const after = mapBlocks({ ...map, tiles })
  expect([...after.values()].filter(x => x.sig !== b.get(x.key)!.sig).map(x => x.key)).toEqual(['1,0'])
})

test('blocksToDraw : blocs dans la vue ; joueur sans les blocs entièrement verrouillés, MJ avec', () => {
  const b = mapBlocks(map), all = { x0: 0, y0: 0, x1: 40, y1: 20 }
  expect(blocksToDraw(b, 40, null, false, { x0: 17, y0: 1, x1: 18, y1: 2 }).map(x => x.key)).toEqual(['1,0'])
  expect(blocksToDraw(b, 40, null, false, { x0: -5, y0: -5, x1: 0, y1: 0 })).toEqual([])
  // exploration : zone a = x 0..16 débloquée, zone b = x 17..39 verrouillée
  const ex: MapDef = { ...map, explore: true, zones: [{ id: 'a', name: 'A', rects: [[0, 0, 17, 20]] }, { id: 'b', name: 'B', rects: [[17, 0, 23, 20]] }], unlocked: { a: true } }
  const lock = lockedCells(ex)
  expect(blocksToDraw(b, 40, lock, false, all).map(x => x.key)).toEqual(['0,0', '1,0', '0,1', '1,1']) // bloc 1 : x 16 débloquée
  expect(blocksToDraw(b, 40, lock, true, all)).toHaveLength(6)
  expect(BLOCK).toBe(16)
})

test('blockRes : résolution des blocs selon la taille d’une case à l’écran', () => {
  expect([blockRes(96), blockRes(41), blockRes(30), blockRes(10)]).toEqual([64, 64, 32, 16])
})

test('mapBlocks côté joueur : un objet ancré dans une zone verrouillée ne déborde pas sur le bloc voisin ; reconstruit au déblocage', () => {
  // zone b (x ≥ 16) verrouillée : la maison ancrée en x 17 déborde (marge du sprite) sur le bloc 0
  const ex: MapDef = { ...map, objects: [{ x: 17, y: 2, id: 'm-maison-pierre', rot: 0 }], explore: true,
    zones: [{ id: 'a', name: 'A', rects: [[0, 0, 16, 20]] }, { id: 'b', name: 'B', rects: [[16, 0, 24, 20]] }], unlocked: { a: true } }
  expect(mapBlocks(ex).get('0,0')!.objects).toHaveLength(1) // MJ : dessinée, débord compris
  const player = mapBlocks(ex, lockedCells(ex))
  expect(player.get('0,0')!.objects).toEqual([])
  expect(player.get('1,0')!.objects).toEqual([])
  const open = { ...ex, unlocked: { a: true, b: true } }
  const after = mapBlocks(open, lockedCells(open))
  expect(after.get('0,0')!.objects).toHaveLength(1)
  expect(after.get('0,0')!.sig).not.toEqual(player.get('0,0')!.sig) // le bloc visible voisin est reconstruit
})

test('toEvict : au-delà du budget, les plus anciens d’abord, jamais un bloc affiché', () => {
  const e: [string, number][] = [['a', 4], ['b', 4], ['c', 4], ['d', 4]] // du plus ancien au plus récent
  expect(toEvict(e, new Set(), 12)).toEqual(['a'])
  expect(toEvict(e, new Set(['a']), 8)).toEqual(['b', 'c'])
  expect(toEvict(e, new Set(['a', 'b', 'c', 'd']), 8)).toEqual([]) // tous affichés : le budget est dépassé plutôt que de reconstruire en boucle
  expect(toEvict(e, new Set(), 100)).toEqual([])
})
