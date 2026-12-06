/// <reference types="node" />
// Budget de poids des assets de public/ (voir docs/donnees.md, « Poids des assets »).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { expect, test } from 'vitest'

const PUBLIC = join(import.meta.dirname, '../../public')
const KO = 1024
const MO = 1024 * KO
const MAX_PX = 1024

/** Poids max d'un .glb selon son dossier (chemin relatif à public/, séparateur /). */
export function glbBudget(rel: string): number {
  const [dir] = rel.split('/')
  const name = rel.split('/').pop()!
  if (dir === 'items') return name.startsWith('armure-') ? 300 * KO : 150 * KO
  if (dir === 'monsters') return MO
  if (dir === 'characters') return 1.5 * MO
  return 500 * KO // décor : medieval, kenney, nature et tout autre dossier
}

/** Exceptions connues : dépassements existants tolérés jusqu'à la valeur notée, pas au-delà. */
const EXCEPTIONS: Record<string, { octets?: number; px?: number; raison: string }> = {
  'nature/arbre-tordu-2.glb': { octets: 563_892, raison: 'Quaternius brut, ~31 000 sommets non compressés ; à réduire avec meshopt/Draco' },
}

/** Largeur × hauteur d'une image PNG / JPEG / WebP / KTX2 lue dans son en-tête, ou null si format inconnu. */
export function imageSize(b: Uint8Array): [number, number] | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const tag = (o: number, s: string) => String.fromCharCode(...b.subarray(o, o + s.length)) === s
  if (tag(1, 'PNG')) return [v.getUint32(16), v.getUint32(20)]
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let o = 2; o + 9 < b.length; ) {
      const m = b[o + 1]
      if (b[o] !== 0xff) return null
      // SOF0..SOF15 sauf DHT (C4), JPG (C8), DAC (CC)
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [v.getUint16(o + 7), v.getUint16(o + 5)]
      o += 2 + v.getUint16(o + 2)
    }
    return null
  }
  if (tag(0, 'RIFF') && tag(8, 'WEBP')) {
    if (tag(12, 'VP8 ')) return [v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff]
    if (tag(12, 'VP8L')) {
      const bits = v.getUint32(21, true)
      return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1]
    }
    if (tag(12, 'VP8X')) return [(v.getUint32(24, true) & 0xffffff) + 1, (v.getUint32(27, true) & 0xffffff) + 1]
    return null
  }
  if (tag(1, 'KTX 20')) return [v.getUint32(20, true), v.getUint32(24, true)]
  return null
}

/** Dimensions des images embarquées d'un .glb (bufferView ou data: URI ; les URI externes sont des fichiers, vérifiés à part). */
export function glbImages(b: Uint8Array): { nom: string; taille: [number, number] | null }[] {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  if (v.getUint32(0, true) !== 0x46546c67) throw new Error('pas un glb')
  const jsonLen = v.getUint32(12, true)
  const json = JSON.parse(new TextDecoder().decode(b.subarray(20, 20 + jsonLen)))
  const binStart = 20 + jsonLen + 8 // chunk BIN : longueur + type, puis données
  return (json.images ?? []).flatMap((img: { name?: string; uri?: string; bufferView?: number }, i: number) => {
    const nom = img.name ?? img.uri ?? `image ${i}`
    if (img.bufferView !== undefined) {
      const bv = json.bufferViews[img.bufferView]
      const o = binStart + (bv.byteOffset ?? 0)
      return [{ nom, taille: imageSize(b.subarray(o, o + bv.byteLength)) }]
    }
    if (img.uri?.startsWith('data:')) return [{ nom, taille: imageSize(Buffer.from(img.uri.split(',')[1], 'base64')) }]
    return []
  })
}

function walk(dir: string): string[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]))
}
const files = walk(PUBLIC).map((f) => relative(PUBLIC, f).split(sep).join('/'))
const TEXTURE = /\.(png|jpe?g|webp|ktx2)$/i

test('lecture des en-têtes d’image', () => {
  const png = new Uint8Array(24)
  png.set([0x89, 0x50, 0x4e, 0x47], 0)
  new DataView(png.buffer).setUint32(16, 2048)
  new DataView(png.buffer).setUint32(20, 512)
  expect(imageSize(png)).toEqual([2048, 512])
  const jpg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0, 0, 0, 0, 0, 0, 0, 0, 0])
  new DataView(jpg.buffer).setUint16(13, 300) // hauteur
  new DataView(jpg.buffer).setUint16(15, 1500) // largeur
  expect(imageSize(jpg)).toEqual([1500, 300])
  const json = new TextEncoder().encode(JSON.stringify({ images: [{ bufferView: 0 }], bufferViews: [{ byteOffset: 0, byteLength: 24 }] }).padEnd(80))
  const glb = new Uint8Array(20 + 80 + 8 + 24)
  const g = new DataView(glb.buffer)
  g.setUint32(0, 0x46546c67, true)
  g.setUint32(12, 80, true)
  glb.set(json, 20)
  glb.set(png, 108)
  expect(glbImages(glb)).toEqual([{ nom: 'image 0', taille: [2048, 512] }])
  expect(glbBudget('items/armure-casque.glb')).toBe(300 * KO)
  expect(glbBudget('items/epee.glb')).toBe(150 * KO)
  expect(glbBudget('kenney/castle-kit/tour.glb')).toBe(500 * KO)
})

test('chaque .glb respecte son budget de poids', () => {
  const trop = files
    .filter((f) => f.endsWith('.glb'))
    .map((f) => ({ f, octets: statSync(join(PUBLIC, f)).size }))
    .filter(({ f, octets }) => octets > Math.max(glbBudget(f), EXCEPTIONS[f]?.octets ?? 0))
    .map(({ f, octets }) => `${f} : ${Math.round(octets / KO)} Ko > ${Math.round(glbBudget(f) / KO)} Ko`)
  expect(trop).toEqual([])
})

test('aucune texture ne dépasse 1024 px de côté (fichiers et images embarquées)', () => {
  const trop: string[] = []
  for (const f of files) {
    const max = Math.max(MAX_PX, EXCEPTIONS[f]?.px ?? 0)
    const data = TEXTURE.test(f) || f.endsWith('.glb') ? new Uint8Array(readFileSync(join(PUBLIC, f))) : null
    if (!data) continue
    const imgs = f.endsWith('.glb') ? glbImages(data) : [{ nom: '', taille: imageSize(data) }]
    for (const { nom, taille } of imgs) {
      if (!taille) trop.push(`${f} ${nom} : format d’image non reconnu`)
      else if (Math.max(...taille) > max) trop.push(`${f} ${nom} : ${taille.join('×')} px`)
    }
  }
  expect(trop).toEqual([])
})

test('pas d’archive .zip servie dans public/', () => {
  expect(files.filter((f) => f.endsWith('.zip'))).toEqual([])
})
