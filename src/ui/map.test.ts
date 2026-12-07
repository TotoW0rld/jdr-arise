import { expect, test } from 'vitest'
import type { MapDef, Token } from '../game/types'
import { isVisible, zoneAt, zoneNeighbors } from '../game/vision'
import { SHADE_K, brushCells, imageKey, instanceGroups, lineCells, rangeCells, shadeAlpha, shownObjects, visibleCells, type Stroke } from './map'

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
  const vis = visibleCells(map, [])
  expect(shownObjects(map, vis, true).map(o => o.x)).toEqual([0, 4])
  expect(shownObjects(map, vis, false).map(o => o.x)).toEqual([4])
})

// Carte 8×4 en exploration : zone « a » (x 0..3) débloquée, zone « b » (x 4..7) verrouillée ; un joueur en (1, 1).
const explore = (vision: MapDef['vision']): MapDef => ({
  id: 'e', name: 'e', imageId: null, cols: 8, rows: 4, vision, fog: false, lights: [], revealed: '1'.repeat(32), mode: 'tuiles',
  explore: true, unlocked: { a: true },
  zones: [{ id: 'a', name: 'A', rects: [[0, 0, 4, 4]] }, { id: 'b', name: 'B', rects: [[4, 0, 4, 4]] }],
})
const hero: Token[] = [{ id: 't', mapId: 'e', x: 1, y: 1, light: 0, playerId: 'p' }]
// alpha de l'échantillon au centre de la case (x, y)
const alphaAt = (a: Uint8ClampedArray, m: MapDef, x: number, y: number) => a[(y * SHADE_K + 1 + SHADE_K / 2) * (m.cols * SHADE_K + 2) + x * SHADE_K + 1 + SHADE_K / 2]

test('zone verrouillée : opaque pour le joueur, voile 0,4 pour le MJ ; zone débloquée visible en plein jour', () => {
  const m = explore('jour'), vis = visibleCells(m, hero)
  expect(vis[1 * 8 + 6]).toBe(0) // verrouillée
  expect(vis[3 * 8 + 3]).toBe(1) // débloquée, loin du pion : plein jour
  const player = shadeAlpha(m, hero, false)!, mj = shadeAlpha(m, hero, true)!
  expect(alphaAt(player, m, 6, 1)).toBe(255)
  expect(alphaAt(mj, m, 6, 1)).toBe(Math.round(255 * 0.4))
  expect(alphaAt(player, m, 3, 3)).toBe(0)
  expect(alphaAt(mj, m, 3, 3)).toBe(0)
})

test('zone débloquée de nuit : noire hors lumière (pas de mémoire)', () => {
  const m = explore('obscurite'), vis = visibleCells(m, hero), a = shadeAlpha(m, hero, false)!
  expect(vis[1 * 8 + 1]).toBe(1) // sous le pion
  expect(vis[3 * 8 + 3]).toBe(0) // débloquée mais dans le noir
  expect(alphaAt(a, m, 1, 1)).toBe(0)
  expect(alphaAt(a, m, 3, 3)).toBe(255)
})

test('onlyZone : seule la zone du pion est visible et non masquée (3D joueur), le reste comme une zone verrouillée', () => {
  const m = { ...explore('jour'), unlocked: { a: true, b: true } }, z = zoneAt(m, 1, 1)
  expect(z).toBe(0)
  const all = visibleCells(m, hero), only = visibleCells(m, hero, z)
  expect(all[1 * 8 + 6]).toBe(1) // b débloquée : visible sans option
  expect(only[1 * 8 + 6]).toBe(0) // hors de la zone du pion
  expect(only[3 * 8 + 3]).toBe(1)
  for (let i = 0; i < 32; i++) expect(only[i]).toBe(all[i] && i % 8 < 4 ? 1 : 0)
  const a = shadeAlpha(m, hero, false, z)!
  expect(alphaAt(a, m, 6, 1)).toBe(255)
  expect(alphaAt(a, m, 2, 2)).toBe(0)
  expect(alphaAt(shadeAlpha(m, hero, false)!, m, 6, 1)).toBe(0) // sans option : la zone b reste visible
})

test('zoneNeighbors : zones qui touchent par un bord', () => {
  const m: MapDef = { ...explore('jour'), cols: 9, revealed: '1'.repeat(36),
    zones: [{ id: 'a', name: 'A', rects: [[0, 0, 4, 4]] }, { id: 'b', name: 'B', rects: [[4, 0, 4, 2]] }, { id: 'c', name: 'C', rects: [[8, 0, 1, 4]] }] }
  expect(zoneNeighbors(m, 0)).toEqual([1])
  expect(zoneNeighbors(m, 1)).toEqual([0, 2])
  expect(zoneNeighbors(m, 2)).toEqual([1])
})

test('instanceGroups : objets regroupés par modèle, les spéciaux à part', () => {
  const objs = [
    { x: 0, y: 0, id: 'a', rot: 0 }, { x: 2, y: 0, id: 'b', rot: 1 }, { x: 4, y: 1, id: 'a', rot: 2 }, { x: 1, y: 3, id: 'a', rot: 0 },
  ]
  const { groups, special } = instanceGroups(objs, new Set([1 * 10 + 4]), 10)
  expect(groups).toEqual([['a', [objs[0], objs[3]]], ['b', [objs[1]]]])
  expect(special).toEqual([objs[2]])
})

// Grande carte en tuiles, exploration par blocs automatiques, 60 lanternes, nuit.
function big(n: number): { m: MapDef; tokens: Token[] } {
  const objects = Array.from({ length: 60 }, (_, k) => ({ x: (k * 37) % n, y: (k * 53) % n, id: 'v-lanterne', rot: 0 }))
  const m: MapDef = {
    id: 'g', name: 'g', imageId: null, cols: n, rows: n, vision: 'penombre', fog: true, lights: [{ x: 10, y: 10, radius: 5 }],
    revealed: Array.from({ length: n * n }, (_, i) => (i % 7 ? '1' : '0')).join(''), mode: 'tuiles', objects,
    explore: true, unlocked: { 'b0-0': true, 'b1-0': true, 'b1-1': true, 'b2-2': false },
  }
  const tokens: Token[] = [{ id: 'a', mapId: 'g', x: 5, y: 5, light: 5, playerId: 'p' }, { id: 'b', mapId: 'g', x: 20, y: 18, light: 0, playerId: 'q' }]
  return { m, tokens }
}

test('visibleCells = isVisible sur chaque case (brouillard, zones, lanternes, pions)', () => {
  const { m, tokens } = big(40), vis = visibleCells(m, tokens)
  for (let y = 0; y < m.rows; y++) for (let x = 0; x < m.cols; x++) expect(vis[y * m.cols + x], `${x},${y}`).toBe(+isVisible(m, tokens, x, y))
})

test('shadeAlpha : 80×80 et 100×100 avec 60 lumières en quelques ms', () => {
  for (const n of [80, 100]) {
    const { m, tokens } = big(n)
    shadeAlpha(m, tokens, false) // échauffement (JIT, caches de zones)
    const t0 = performance.now()
    for (let k = 0; k < 5; k++) shadeAlpha(m, tokens, false)
    const ms = (performance.now() - t0) / 5
    console.log(`shadeAlpha ${n}×${n} : ${ms.toFixed(1)} ms`)
    expect(ms).toBeLessThan(60) // cible < 15 ms ; marge pour une machine de test lente
  }
})

test('imageKey : URL de l’image d’une texture glTF, la même pour deux modèles du même dossier ; embarquée = null', () => {
  const json = { textures: [{ source: 0 }, { source: 1 }, {}], images: [{ uri: 'textures/T_Trim_Metal_ORM.jpg' }, { uri: 'data:image/png;base64,AA' }] }
  expect(imageKey(json, '/medieval/', 0)).toBe('http://local/medieval/textures/T_Trim_Metal_ORM.jpg')
  expect(imageKey(json, '/kenney/x/', 0)).not.toBe(imageKey(json, '/medieval/', 0))
  expect(imageKey({ textures: [{ source: 0 }], images: [{ uri: '../medieval/textures/T_Trim_Metal_ORM.jpg' }] }, '/kenney/', 0)).toBe(imageKey(json, '/medieval/', 0))
  expect([imageKey(json, '/m/', 1), imageKey(json, '/m/', 2), imageKey(json, '/m/', 9)]).toEqual([null, null, null])
})

test('lineCells : segment de cases continu, extrémités incluses (Bresenham)', () => {
  expect(lineCells(2, 3, 2, 3)).toEqual([[2, 3]])
  expect(lineCells(0, 1, 3, 1)).toEqual([[0, 1], [1, 1], [2, 1], [3, 1]])
  expect(lineCells(1, 3, 1, 0)).toEqual([[1, 3], [1, 2], [1, 1], [1, 0]])
  expect(lineCells(0, 0, 3, 3)).toEqual([[0, 0], [1, 1], [2, 2], [3, 3]])
  expect(lineCells(0, 0, 5, 1)).toEqual([[0, 0], [1, 0], [2, 0], [3, 1], [4, 1], [5, 1]]) // pente faible : une case par colonne
  expect(lineCells(0, 0, 1, 5)).toEqual([[0, 0], [0, 1], [0, 2], [1, 3], [1, 4], [1, 5]]) // pente forte : une case par ligne
  expect(lineCells(5, 1, 0, 0)).toEqual([[5, 1], [4, 1], [3, 1], [2, 0], [1, 0], [0, 0]]) // sens inverse
  // chaque pas avance d'au plus une case dans chaque direction
  const l = lineCells(7, 2, -3, 9)
  for (let i = 1; i < l.length; i++) expect(Math.max(Math.abs(l[i][0] - l[i - 1][0]), Math.abs(l[i][1] - l[i - 1][1]))).toBe(1)
})

test('brushCells : peint le segment depuis la case précédente du glisser, Maj = 3×3 sur chaque case, sans doublon', () => {
  const m = { ...map, cols: 10, rows: 6 }
  const s: Stroke = { seen: new Set() }
  expect(brushCells(m, { x: 1, y: 1 }, false, s)).toEqual([11])
  expect(brushCells(m, { x: 4, y: 1 }, false, s)).toEqual([12, 13, 14]) // saut de 3 cases : rien de sauté, (1, 1) pas renvoyée
  expect(s.last).toEqual({ x: 4, y: 1 })
  // sortie de la carte puis retour ailleurs : le trait repart de la case de retour, pas de segment (4, 1) → (8, 1)
  expect(brushCells(m, null, false, s)).toEqual([])
  expect(brushCells(m, { x: 8, y: 1 }, false, s)).toEqual([18])
  const big: Stroke = { seen: new Set() }
  brushCells(m, { x: 2, y: 2 }, true, big)
  const cells = brushCells(m, { x: 5, y: 2 }, true, big) // 3×3 le long de x 2..5 : colonnes 1..6, lignes 1..3
  expect(new Set(cells).size).toBe(cells.length)
  expect([...big.seen].sort((a, b) => a - b)).toEqual([1, 2, 3].flatMap(y => [1, 2, 3, 4, 5, 6].map(x => y * 10 + x)))
  expect(cells.sort((a, b) => a - b)).toEqual([1, 2, 3].flatMap(y => [4, 5, 6].map(x => y * 10 + x)))
  // bord de carte : les cases hors carte du 3×3 sont ignorées
  expect(brushCells(m, { x: 0, y: 0 }, true, { seen: new Set() }).sort((a, b) => a - b)).toEqual([0, 1, 10, 11])
})

test('aperçu de portée : losange Manhattan sans la case du pion, coupé au bord', () => {
  expect(rangeCells(10, 10, 5, 5, 1).sort((a, b) => a - b)).toEqual([45, 54, 56, 65])
  expect(rangeCells(10, 10, 5, 5, 2)).toHaveLength(12) // 2r(r+1)
  expect(rangeCells(10, 10, 0, 0, 2).sort((a, b) => a - b)).toEqual([1, 2, 10, 11, 20]) // coin : seulement dans la grille
  expect(rangeCells(10, 10, 5, 5, 0)).toEqual([])
})
