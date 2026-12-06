import { describe, expect, it } from 'vitest'
import { TILES, TILE } from './tiles'
import { sampleVillage } from './sampleVillage'
import { sampleTavern } from './sampleTavern'
import { sampleAlley } from './sampleAlley'
import { cleanObjects } from './reducer'

const PREFIX = { village: 'v-', nature: 'n-', chateau: 'c-', donjon: 'd-', medieval: 'm-' } as const

describe('catalogue des tuiles', () => {
  it('a des ids uniques', () => {
    expect(new Set(TILES.map(t => t.id)).size).toBe(TILES.length)
    expect(Object.keys(TILE).length).toBe(TILES.length)
  })

  it('pointe vers des fichiers présents dans public/', () => {
    const present = new Set(Object.keys(import.meta.glob(['/public/kenney/**/*.glb', '/public/medieval/*.glb']))) // clés '/public/…', fichiers jamais chargés
    const missing = TILES.filter(t => !present.has(`/public/${t.file}`))
    expect(missing.map(t => t.file)).toEqual([])
  })

  it('a des champs valides', () => {
    for (const t of TILES) {
      expect(t.id.startsWith(PREFIX[t.cat]), t.id).toBe(true)
      expect(t.file, t.id).toMatch(t.cat === 'medieval' ? /^medieval\/[a-z0-9-]+\.glb$/ : /^kenney\/[a-z-]+\/[\w-]+\.glb$/)
      expect(t.label.trim(), t.id).not.toBe('')
      expect(['sol', 'objet']).toContain(t.kind)
      expect(['aucun', 'partiel', 'total']).toContain(t.cover)
      expect(Number.isInteger(t.w) && Number.isInteger(t.d) && t.w >= 1 && t.d >= 1, t.id).toBe(true)
      expect(t.height >= 0 && t.height < 12, t.id).toBe(true)
      if (t.kind === 'sol') expect([t.w, t.d, t.rot], t.id).toEqual([1, 1, false])
      if (t.scale !== undefined) expect(t.scale > 0, t.id).toBe(true)
      if (t.y !== undefined) expect(Number.isFinite(t.y), t.id).toBe(true)
      if (t.light !== undefined) expect(t.light > 0, t.id).toBe(true)
      if (t.lightY !== undefined) expect(t.light !== undefined && t.lightY >= 0 && t.lightY <= t.height + 0.5, t.id).toBe(true)
    }
  })
  it('marque l\'eau, le pont et les objets pleins du vrai catalogue', () => {
    expect(TILE['n-eau'].water).toBe(true)
    expect(TILE['n-pont'].bridge).toBe(true)
    for (const id of ['v-maison-pierre', 'v-mur', 'v-fontaine', 'd-mur', 'd-tonneau', 'v-caisse']) expect(TILE[id].solid, id).toBe(true)
    for (const id of ['m-mur-pierre', 'm-angle', 'm-maison-etage', 'm-comptoir', 'm-cheminee', 'm-tonneau', 'm-etagere-bouteilles', 'm-lit']) expect(TILE[id].solid, id).toBe(true)
    for (const id of ['m-chaise', 'm-chope', 'm-bougie', 'm-tapis', 'm-porte']) expect(TILE[id].solid, id).toBeUndefined()
    for (const id of ['m-bougie', 'm-chandelier', 'm-lustre', 'm-lanterne-murale', 'm-cheminee']) expect(TILE[id].light, id).toBeGreaterThan(0)
  })

  it('a des textures partagées présentes pour le médiéval', () => {
    const tex = Object.keys(import.meta.glob('/public/medieval/textures/*.jpg'))
    expect(tex.length).toBeGreaterThan(20)
  })
})

describe.each([['sampleVillage', sampleVillage()], ['sampleTavern', sampleTavern()], ['sampleAlley', sampleAlley()]])('%s', (_, v) => {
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
