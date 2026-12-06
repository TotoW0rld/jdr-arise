import { expect, test } from 'vitest'
import type { MapDef } from '../game/types'
import { shownObjects } from './map'

// Carte 6×4 dans le brouillard, seule la case (5, 3) révélée, plein jour.
const map: MapDef = {
  id: 'm', name: 'm', imageId: null, cols: 6, rows: 4, vision: 'jour', fog: true, lights: [], mode: 'tuiles',
  revealed: '0'.repeat(23) + '1',
  objects: [
    { x: 0, y: 0, id: 'v-maison-pierre', rot: 0 }, // 2×2 en (0..1, 0..1) : entièrement caché
    { x: 4, y: 2, id: 'v-maison-pierre', rot: 0 }, // 2×2 en (4..5, 2..3) : une case visible
    { x: 3, y: 0, id: 'inconnu', rot: 0 }, // id hors catalogue
  ],
}

test('shownObjects : MJ voit tout sauf les ids inconnus ; joueur voit un objet dont une case est visible', () => {
  expect(shownObjects(map, [], true).map(o => o.x)).toEqual([0, 4])
  expect(shownObjects(map, [], false).map(o => o.x)).toEqual([4])
})
