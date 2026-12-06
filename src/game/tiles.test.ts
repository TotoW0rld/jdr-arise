import { describe, expect, it } from 'vitest'
import { TILES, TILE } from './tiles'
import { sampleVillage } from './sampleVillage'
import { sampleTavern } from './sampleTavern'
import { sampleAlley } from './sampleAlley'
import { sampleBigVillage } from './sampleBigVillage'
import { blockedCells, cleanObjects } from './reducer'
import { zoneGrid } from './vision'
import type { MapDef } from './types'

const PREFIX = { village: 'v-', nature: 'n-', chateau: 'c-', donjon: 'd-', medieval: 'm-', sauvage: 'm-' } as const

describe('catalogue des tuiles', () => {
  it('a des ids uniques', () => {
    expect(new Set(TILES.map(t => t.id)).size).toBe(TILES.length)
    expect(Object.keys(TILE).length).toBe(TILES.length)
  })

  it('pointe vers des fichiers présents dans public/', () => {
    const present = new Set(Object.keys(import.meta.glob(['/public/kenney/**/*.glb', '/public/medieval/*.glb', '/public/nature/*.glb']))) // clés '/public/…', fichiers jamais chargés
    const missing = TILES.filter(t => !present.has(`/public/${t.file}`))
    expect(missing.map(t => t.file)).toEqual([])
    const sprites = new Set(Object.keys(import.meta.glob('/public/sprites/*.webp'))) // sprite 2D de chaque entrée (npm run sprites)
    expect(TILES.filter(t => !sprites.has(`/public/sprites/${t.id}.webp`)).map(t => t.id)).toEqual([])
  })

  it('a des champs valides', () => {
    for (const t of TILES) {
      expect(t.id.startsWith(PREFIX[t.cat]), t.id).toBe(true)
      expect(t.file, t.id).toMatch(t.cat === 'medieval' ? /^medieval\/[a-z0-9-]+\.glb$/ : t.cat === 'sauvage' ? /^nature\/[a-z0-9-]+\.glb$/ : /^kenney\/[a-z-]+\/[\w-]+\.glb$/)
      expect(t.label.trim(), t.id).not.toBe('')
      expect(['sol', 'objet']).toContain(t.kind)
      expect(['aucun', 'partiel', 'total']).toContain(t.cover)
      expect(Number.isInteger(t.w) && Number.isInteger(t.d) && t.w >= 1 && t.d >= 1, t.id).toBe(true)
      expect(t.height >= 0 && t.height < 12, t.id).toBe(true)
      if (t.kind === 'sol') expect([t.w, t.d, t.rot], t.id).toEqual([1, 1, false])
      if (t.scale !== undefined) expect(t.scale > 0, t.id).toBe(true)
      if (t.y !== undefined) expect(Number.isFinite(t.y), t.id).toBe(true)
      if (t.light !== undefined) expect(t.light > 0, t.id).toBe(true)
      if (t.pad !== undefined) expect(t.pad > 1.25 && t.pad <= 5, t.id).toBe(true)
      if (t.lightY !== undefined) expect(t.light !== undefined && t.lightY >= 0 && t.lightY <= t.height + 0.5, t.id).toBe(true)
    }
  })
  it('marque l\'eau, le pont et les objets pleins du vrai catalogue', () => {
    expect(TILE['n-eau'].water).toBe(true)
    expect(TILE['n-pont'].bridge).toBe(true)
    for (const id of ['v-maison-pierre', 'v-mur', 'v-fontaine', 'd-mur', 'd-tonneau', 'v-caisse']) expect(TILE[id].solid, id).toBe(true)
    for (const id of ['m-mur-pierre', 'm-angle', 'm-maison-etage', 'm-comptoir', 'm-cheminee', 'm-tonneau', 'm-etagere-bouteilles', 'm-lit']) expect(TILE[id].solid, id).toBe(true)
    for (const id of ['m-chaise', 'm-chope', 'm-bougie', 'm-tapis', 'm-porte']) expect(TILE[id].solid, id).toBeUndefined()
    // végétation Quaternius : arbre (tronc 1 × 1) et rochers pleins, petite végétation et habillage franchissables
    for (const id of ['m-feuillu-1', 'm-pin-2', 'm-arbre-tordu-1', 'm-arbre-mort', 'm-rocher-1', 'm-rocher-4']) expect(TILE[id].solid, id).toBe(true)
    for (const id of ['m-feuillu-1', 'm-pin-3']) expect([TILE[id].w, TILE[id].d], id).toEqual([1, 1])
    for (const id of ['m-buisson', 'm-touffe-courte', 'm-fougere', 'm-caillou-1', 'm-dalles-chemin', 'm-bord-herbe-1', 'm-massif-fleurs-1', 'm-eboulis-1']) expect(TILE[id].solid, id).toBeUndefined()
    for (const id of ['m-ble-1', 'm-choux-1', 'm-vigne-1', 'm-chaume-1']) expect(TILE[id].solid, id).toBeUndefined() // cultures : franchissables
    for (const id of ['m-bougie', 'm-chandelier', 'm-lustre', 'm-lanterne-murale', 'm-cheminee']) expect(TILE[id].light, id).toBeGreaterThan(0)
  })

  it('a des textures partagées présentes pour le médiéval', () => {
    const tex = Object.keys(import.meta.glob('/public/medieval/textures/*.jpg'))
    expect(tex.length).toBeGreaterThan(20)
  })
})

describe.each([['sampleVillage', sampleVillage()], ['sampleTavern', sampleTavern()], ['sampleAlley', sampleAlley()], ['sampleBigVillage', sampleBigVillage()]])('%s', (_, v) => {
  it('a une grille complète de sols connus', () => {
    expect(v.tiles.length).toBe(v.cols * v.rows)
    for (const id of v.tiles) if (id !== '') expect(TILE[id]?.kind, id).toBe('sol')
  })

  it('pose des objets connus, dans la grille et sans chevauchement', () => {
    const taken = new Set<number>()
    for (const o of v.objects) {
      const def = TILE[o.id]
      expect(def?.kind, o.id).toBe('objet')
      expect(Number.isInteger(o.rot) && o.rot >= 0 && o.rot <= 3).toBe(true)
      const [w, d] = o.rot % 2 ? [def.d, def.w] : [def.w, def.d]
      expect(o.x >= 0 && o.y >= 0 && o.x + w <= v.cols && o.y + d <= v.rows, `${o.id} en ${o.x},${o.y}`).toBe(true)
      for (let y = o.y; y < o.y + d; y++) for (let x = o.x; x < o.x + w; x++) {
        expect(taken.has(y * v.cols + x), `${o.id} chevauche en ${x},${y}`).toBe(false)
        taken.add(y * v.cols + x)
      }
    }
  })

  it('garde tous ses objets après cleanObjects (rien de refusé)', () => {
    expect(cleanObjects(v.objects, v.cols, v.rows)).toHaveLength(v.objects.length)
  })
})

describe('sampleBigVillage (grand village en zones)', () => {
  const v = sampleBigVillage()
  const map: MapDef = { id: 'v', name: v.name, imageId: null, cols: v.cols, rows: v.rows, vision: 'jour', fog: false, revealed: '', lights: [], mode: 'tuiles', tiles: v.tiles, objects: v.objects, explore: true, zones: v.zones }
  const g = zoneGrid(map), blocked = blockedCells(map), start = 40 * v.cols + 40

  it('fait 80 × 80, 6 à 10 zones qui couvrent chaque case une seule fois', () => {
    expect([v.cols, v.rows]).toEqual([80, 80])
    expect(v.zones.length).toBeGreaterThanOrEqual(6)
    expect(v.zones.length).toBeLessThanOrEqual(10)
    expect(new Set(v.zones.map(z => z.id)).size).toBe(v.zones.length)
    expect(g.indexOf(-1)).toBe(-1)
    const area = v.zones.flatMap(z => z.rects).reduce((n, [, , w, h]) => n + w * h, 0)
    expect(area).toBe(v.cols * v.rows) // couverture complète + même aire = aucun chevauchement
  })

  it('reste sous les budgets (1600 objets, 60 lumières)', () => {
    expect(v.objects.length).toBeLessThanOrEqual(1600) // dont ~360 cultures (192 à 448 triangles chacune)
    expect(v.objects.filter(o => TILE[o.id].light).length).toBeLessThanOrEqual(60)
  })

  it('laisse (40, 40) libre, sur la place', () => {
    expect(blocked.has(start)).toBe(false)
    expect(v.zones[g[start]].name).toBe('Place du marché')
  })

  it('relie chaque zone à la place (parcours en largeur sur les cases franchissables)', () => {
    const seen = new Uint8Array(v.cols * v.rows), queue = [start]
    seen[start] = 1
    for (let k = 0; k < queue.length; k++) {
      const i = queue[k], x = i % v.cols, y = Math.floor(i / v.cols)
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        const j = ny * v.cols + nx
        if (nx >= 0 && ny >= 0 && nx < v.cols && ny < v.rows && !seen[j] && !blocked.has(j)) { seen[j] = 1; queue.push(j) }
      }
    }
    const reached = new Set(queue.map(i => g[i]))
    expect(v.zones.filter((_, k) => !reached.has(k)).map(z => z.name)).toEqual([])
    // aucune case franchissable isolée (arbres, rochers et habillage ne referment rien)
    const lost: number[] = []
    for (let i = 0; i < seen.length; i++) if (!seen[i] && !blocked.has(i)) lost.push(i)
    expect(lost.map(i => [i % v.cols, Math.floor(i / v.cols)])).toEqual([])
    // devant chaque maison, côté porte (sud à rot 0, ouest à 1, nord à 2, est à 3), au moins une case atteinte
    const shut: string[] = []
    for (const o of v.objects) {
      if (!/maison|masure/.test(o.id)) continue
      const def = TILE[o.id], [w, d] = o.rot % 2 ? [def.d, def.w] : [def.w, def.d]
      const front = o.rot === 0 ? Array.from({ length: w }, (_, k) => [o.x + k, o.y + d]) : o.rot === 2 ? Array.from({ length: w }, (_, k) => [o.x + k, o.y - 1])
        : o.rot === 1 ? Array.from({ length: d }, (_, k) => [o.x - 1, o.y + k]) : Array.from({ length: d }, (_, k) => [o.x + w, o.y + k])
      if (!front.some(([x, y]) => x >= 0 && y >= 0 && x < v.cols && y < v.rows && seen[y * v.cols + x])) shut.push(`${o.id} (${o.x}, ${o.y})`)
    }
    expect(shut).toEqual([])
  })
})
