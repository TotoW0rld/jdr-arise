// Construit public/nature/ (arbres, buissons, herbe, fleurs, rochers) depuis le Stylized Nature MegaKit de Quaternius (CC0, version Standard).
// Usage : node scripts/nature.mjs <dossier du pack (contient glTF/ et License_Standard.txt)> <dossier où `sharp` est installé>
// sharp n'est pas une dépendance du projet : `npm i sharp --prefix <dossier>` hors du dépôt. Voir docs/donnees.md, « Modèles 3D nature ».
// Contrat de scripts/medieval.mjs : 1 case = 1 m = 1 unité, taille réelle ; arbres centrés sur le pied du tronc (la case bloquante),
// le reste sur sa boîte ; sol du pack gardé à y = 0 (racines et base des rochers enterrées de quelques cm, comme dans le pack).
// Un seul maillage par modèle : le .glb a un nœud racine (échelle + recentrage) qui porte le maillage du pack, sans COLOR_0.
// Textures partagées dans public/nature/textures/ (URI relative) : JPEG pour l'opaque, PNG à palette pour les feuilles (alpha découpé).
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, rmSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'

const [SRC, TOOLS] = process.argv.slice(2)
assert(SRC && existsSync(join(SRC, 'glTF')) && TOOLS, 'usage : node scripts/nature.mjs <dossier du pack> <dossier avec node_modules/sharp>')
const sharp = createRequire(join(resolve(TOOLS), 'x.js'))('sharp')
const OUT = new URL('../public/nature/', import.meta.url).pathname
const G = join(SRC, 'glTF')

// ---------- textures ----------
// Vue à la première personne prévue : écorces et feuillages en 1024 (nets de près), normales d'écorce en 512.
// grade : le pack est très saturé (feuilles à bleu 0) ; on ternit avant le rendu (qui désature encore à 0,65).
const KIND = {
  bark: { size: 1024, ext: 'jpg' }, normal: { size: 512, ext: 'jpg' }, rock: { size: 1024, ext: 'jpg' }, small: { size: 512, ext: 'jpg' },
  grass: { size: 256, ext: 'jpg' }, leaf: { size: 1024, ext: 'png' }, flower: { size: 512, ext: 'png' },
}
const GRADE = {
  Leaves_NormalTree_C: { saturation: 0.6, brightness: 0.85 }, Leaf_Pine_C: { saturation: 0.65, brightness: 0.9 }, Leaves: { saturation: 0.7, brightness: 0.85 },
  Grass: { saturation: 0.6, brightness: 0.8 }, Flowers: { saturation: 0.7, brightness: 0.9 }, Mushrooms: { saturation: 0.75 },
  Bark_NormalTree: { saturation: 0.45, brightness: 0.7 }, Rocks_Diffuse: { saturation: 0.7 }, PathRocks_Diffuse: { saturation: 0.7 },
}
const textures = new Map() // nom → kind
function tex(name, kind) {
  assert(existsSync(join(G, `${name}.png`)), `${name}.png introuvable`)
  assert(!textures.has(name) || textures.get(name) === kind, `${name} : deux usages`)
  textures.set(name, kind)
  return `textures/${name}.${KIND[kind].ext}`
}
async function writeTextures() {
  mkdirSync(join(OUT, 'textures'), { recursive: true })
  for (const [name, kind] of [...textures].sort()) {
    const { size, ext } = KIND[kind]
    let img = sharp(join(G, `${name}.png`)).resize(size, size)
    if (GRADE[name]) img = img.modulate(GRADE[name])
    if (name === 'Leaves_TwistedTree') img = img.greyscale() // masque blanc teinté par baseColorFactor
    const dest = join(OUT, 'textures', `${name}.${ext}`)
    if (ext === 'png') await img.png({ palette: true, quality: 90, effort: 10, compressionLevel: 9 }).toFile(dest)
    else await img.removeAlpha().jpeg({ quality: kind === 'normal' ? 90 : 82, mozjpeg: true }).toFile(dest)
  }
}

// ---------- matériaux (par nom de matériau du pack) ----------
// Rugosité 0,85 et métal 0 partout (comme le médiéval). Feuilles et fleurs : alpha découpé (MASK) et double face.
// L'herbe est en lames modélisées (texture opaque en bandes de couleur) : double face, sans alpha.
const srgb = (r, g, b) => [r, g, b].map(c => { c /= 255; return +(c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4).toFixed(4) }).concat(1)
const leaf = (name, factor) => ({ color: tex(name, 'leaf'), mask: true, ...(factor && { factor }) })
const bark = (name, normal = `${name}_Normal`) => ({ color: tex(name, 'bark'), normal: tex(normal, 'normal') })
const MATS = {
  Bark_NormalTree: bark('Bark_NormalTree'), Bark_TwistedTree: bark('Bark_TwistedTree', 'Bark_DeadTree_Normal') /* même fichier dans le pack */, Bark_DeadTree: bark('Bark_DeadTree'),
  Leaves_NormalTree: leaf('Leaves_NormalTree_C'), Leaves_Pine: leaf('Leaf_Pine_C'),
  Leaves_TwistedTree: leaf('Leaves_TwistedTree', srgb(72, 92, 42)), // le pack le veut rouge vif : masque blanc teinté vert sombre
  Leaves: leaf('Leaves'), Flowers: { color: tex('Flowers', 'flower'), mask: true },
  Grass: { color: tex('Grass', 'grass') }, Mushrooms: { color: tex('Mushrooms', 'small') },
  Rocks: { color: tex('Rocks_Diffuse', 'rock') }, PathRocks: { color: tex('PathRocks_Diffuse', 'small') },
}

// ---------- recettes ----------
// shortcut: arbres tordus (9 000 à 10 000 triangles) et arbre mort (6 000) au-dessus de 3 000 et sans niveau de détail, les réserver à quelques exemplaires ou les décimer si les i/s baissent en forêt
// Quaternius est en mètres pour les arbres (feuillus 7 à 9 m, pins 7 à 10 m, arbre mort 9 m) : échelle 1.
// Arbres tordus (16 à 19 m) ramenés à ~11,5 m ; herbe, fleurs, fougère et champignons du pack sont géants (herbe 1 à 1,8 m) : réduits.
// pièce : { src, s, p: [x, z], r: degrés autour de y, center: 'tronc' | 'boite' (recentrage, modèle seul), mats: matériaux remplacés }
const one = (out, src, s, o = {}) => ({ out, parts: [{ src, s, center: o.tree ? 'tronc' : 'boite', mats: o.mats }] })
const BUSH = { Leaves_TwistedTree: leaf('Leaves_TwistedTree', srgb(62, 84, 40)) } // buisson simple : même masque que l'arbre tordu, plus sombre

// Habillage d'une case (1 × 1 m) : quelques touffes, fleurs ou cailloux semés par un PRNG à graine fixe (déterministe).
// Une case de bordure = un seul objet du catalogue, instanciable ; les touffes de même matériau fusionnent au rendu (partsOf).
function mulberry32(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 } }
function sow(out, seed, items, half = 0.38) { // items : [src, échelle] semés dans la case, à 0,22 m au moins les uns des autres
  const rand = mulberry32(seed), pts = []
  const parts = items.map(([src, s, o = {}]) => {
    let p = [0, 0]
    for (let k = 0; k < 40; k++) { p = [(rand() * 2 - 1) * half, (rand() * 2 - 1) * half]; if (pts.every(q => Math.hypot(p[0] - q[0], p[1] - q[1]) >= 0.22)) break }
    pts.push(p)
    return { src, s: s * (0.85 + 0.3 * rand()), p, r: Math.round(rand() * 360), mats: o.mats }
  })
  return { out, parts, recenter: true } // groupe recentré sur sa boîte (la case)
}
const GS = 0.3 // herbe à l'échelle 0,3 : touffes de 0,3 à 0,55 m
const short = ['Grass_Common_Short', GS], tall = ['Grass_Common_Tall', GS] // touffes les plus légères (155 et 326 triangles)
const R = [
  one('feuillu-1', 'CommonTree_3', 1, { tree: true }), one('feuillu-2', 'CommonTree_4', 1, { tree: true }), one('feuillu-3', 'CommonTree_5', 1, { tree: true }),
  one('pin-1', 'Pine_1', 1, { tree: true }), one('pin-2', 'Pine_4', 1, { tree: true }), one('pin-3', 'Pine_5', 1, { tree: true }),
  one('arbre-tordu-1', 'TwistedTree_2', 0.62, { tree: true }), one('arbre-tordu-2', 'TwistedTree_5', 0.74, { tree: true }),
  one('arbre-mort', 'DeadTree_1', 1, { tree: true }),
  one('buisson', 'Bush_Common', 1, { mats: BUSH }), one('buisson-fleuri', 'Bush_Common_Flowers', 0.7),
  one('touffe-courte', 'Grass_Common_Short', GS), one('touffe-haute', 'Grass_Common_Tall', GS),
  one('touffe-folle', 'Grass_Wispy_Short', GS), one('touffe-folle-haute', 'Grass_Wispy_Tall', GS),
  one('fleurs-roses', 'Flower_3_Group', 0.25), one('fleurs-jaunes', 'Flower_4_Group', 0.25),
  one('fougere', 'Fern_1', 0.3), one('champignons', 'Mushroom_Common', 0.5),
  one('rocher-1', 'Rock_Medium_1', 1), one('rocher-2', 'Rock_Medium_2', 0.6), one('rocher-3', 'Rock_Medium_3', 0.8), one('rocher-4', 'Rock_Medium_2', 0.35),
  one('caillou-1', 'Pebble_Round_1', 1), one('caillou-2', 'Pebble_Round_3', 1), one('caillou-3', 'Pebble_Square_2', 1),
  one('dalles-chemin', 'RockPath_Square_Small_1', 1), one('galets-chemin', 'RockPath_Round_Small_1', 1),
  // --- habillage par case ---
  sow('bord-herbe-1', 11, [short, tall, short, short, short]),
  sow('bord-herbe-2', 12, [tall, short, short, short, ['Pebble_Round_3', 0.8]]),
  sow('bord-herbe-3', 13, [short, tall, short, ['Flower_3_Single', 0.22], short]),
  sow('herbes-hautes', 14, [tall, tall, short, tall]),
  sow('massif-fleurs-1', 21, [['Flower_3_Group', 0.25], ['Flower_3_Single', 0.2], short, ['Flower_3_Single', 0.22]]),
  sow('massif-fleurs-2', 22, [['Flower_4_Single', 0.22], ['Flower_3_Single', 0.22], ['Flower_4_Single', 0.2], short]),
  sow('fougeres', 31, [['Fern_1', 0.14], ['Fern_1', 0.12], short, short], 0.25),
  sow('eboulis-1', 41, [['Rock_Medium_2', 0.18], ['Pebble_Round_1', 1], ['Pebble_Square_2', 1], ['Pebble_Round_3', 0.8], short]),
  sow('eboulis-2', 42, [['Rock_Medium_1', 0.12], ['Pebble_Square_2', 0.9], ['Pebble_Round_1', 0.8], ['Pebble_Round_3', 1], ['Pebble_Square_2', 0.7]]),
]

// ---------- glTF → glb ----------
const pad4 = n => (n + 3) & ~3
function writeGlb(path, json, bin) { // même format que scripts/medieval.mjs
  const js = Buffer.from(JSON.stringify(json))
  const jsP = Buffer.concat([js, Buffer.alloc(pad4(js.length) - js.length, 0x20)])
  const binP = Buffer.concat([bin, Buffer.alloc(pad4(bin.length) - bin.length)])
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + jsP.length + 8 + binP.length, 8)
  const ch = (len, type) => { const c = Buffer.alloc(8); c.writeUInt32LE(len, 0); c.writeUInt32LE(type, 4); return c }
  writeFileSync(path, Buffer.concat([head, ch(jsP.length, 0x4e4f534a), jsP, ch(binP.length, 0x004e4942), binP]))
}
const KEEP = ['POSITION', 'NORMAL', 'TEXCOORD_0'] // COLOR_0 du pack = masque de vent pour son shader (gris, assombrirait tout dans three)
const cache = new Map()
function load(src) {
  if (!cache.has(src)) {
    const j = JSON.parse(readFileSync(join(G, `${src}.gltf`), 'utf8'))
    assert(j.meshes.length === 1 && j.nodes.length === 1 && !j.nodes[0].translation && !j.nodes[0].rotation && !j.nodes[0].scale, `${src} : un seul nœud sans transformation attendu`)
    cache.set(src, { j, bin: readFileSync(join(G, j.buffers[0].uri)) })
  }
  return cache.get(src)
}
const r4 = v => +v.toFixed(4)

function build(parts, recenter = false) {
  const out = { asset: { version: '2.0', generator: 'Arise scripts/nature.mjs (Quaternius Stylized Nature MegaKit, CC0)' }, scene: 0, scenes: [{ nodes: [0] }],
    nodes: [{ name: 'root', children: [] }], meshes: [], accessors: [], bufferViews: [], buffers: [], materials: [], textures: [], images: [], samplers: [{ magFilter: 9729, minFilter: 9987 }] }
  const bins = []; let len = 0, tris = 0
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]
  const dedupe = (arr, obj) => { const k = JSON.stringify(obj); let i = arr.findIndex(x => JSON.stringify(x) === k); if (i < 0) i = arr.push(obj) - 1; return i }
  const texIdx = uri => dedupe(out.textures, { source: dedupe(out.images, { uri }), sampler: 0 })
  const meshOf = new Map()
  for (const part of parts) {
    const { src, s } = part, { j, bin } = load(src), prims = j.meshes[0].primitives
    const read = ai => { const a = j.accessors[ai], bv = j.bufferViews[a.bufferView]; assert(!bv.byteStride && !a.sparse); const st = (bv.byteOffset ?? 0) + (a.byteOffset ?? 0)
      return { a, buf: bin.subarray(st, st + a.count * { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type] * { 5123: 2, 5125: 4, 5126: 4 }[a.componentType]), target: bv.target } }
    const key = src + JSON.stringify(part.mats ?? null)
    if (!meshOf.has(key)) {
      const copy = ai => { const { a, buf, target } = read(ai), off = pad4(len)
        if (off > len) bins.push(Buffer.alloc(off - len)); bins.push(buf); len = off + buf.length
        const { bufferView: _b, byteOffset: _o, ...rest } = a
        return out.accessors.push({ ...rest, bufferView: out.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: buf.length, ...(target && { target }) }) - 1 }) - 1 }
      const material = name => {
        const m = part.mats?.[name] ?? MATS[name]
        assert(m, `${src} : matériau ${name} inconnu`)
        return dedupe(out.materials, { name, pbrMetallicRoughness: { baseColorTexture: { index: texIdx(m.color) }, ...(m.factor && { baseColorFactor: m.factor }), metallicFactor: 0, roughnessFactor: 0.85 },
          ...(m.normal && { normalTexture: { index: texIdx(m.normal) } }), ...(m.mask ? { alphaMode: 'MASK', alphaCutoff: 0.5 } : {}), doubleSided: true })
      }
      meshOf.set(key, out.meshes.push({ name: src, primitives: prims.map(p => {
        assert(p.indices != null && !p.targets && (p.mode ?? 4) === 4, `${src} : primitive non gérée`)
        return { attributes: Object.fromEntries(KEEP.map(k => { assert(p.attributes[k] != null, `${src} : ${k} manquant`); return [k, copy(p.attributes[k])] })),
          indices: copy(p.indices), material: material(j.materials[p.material].name) }
      }) }) - 1)
    }
    tris += prims.reduce((t, p) => t + j.accessors[p.indices].count / 3, 0)
    const lo = [0, 1, 2].map(k => Math.min(...prims.map(p => j.accessors[p.attributes.POSITION].min[k])))
    const hi = [0, 1, 2].map(k => Math.max(...prims.map(p => j.accessors[p.attributes.POSITION].max[k])))
    // position : recentrage (modèle seul) — pied du tronc (moyenne des sommets d'écorce sous 0,5 m) ou centre de la boîte — ou point semé
    let p = part.p ?? [0, 0]
    if (part.center === 'tronc') {
      const q = prims.find(x => /^Bark/.test(j.materials[x.material].name)), { buf } = read(q.attributes.POSITION)
      let n = 0, cx = 0, cz = 0
      for (let i = 0; i < buf.length; i += 12) if (buf.readFloatLE(i + 4) < 0.5) { cx += buf.readFloatLE(i); cz += buf.readFloatLE(i + 8); n++ }
      assert(n > 0, `${src} : pied du tronc introuvable`)
      p = [-cx / n * s, -cz / n * s]
    } else if (part.center === 'boite') p = [-(lo[0] + hi[0]) / 2 * s, -(lo[2] + hi[2]) / 2 * s]
    const a = ((part.r ?? 0) * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a)
    for (let k = 0; k < 8; k++) { // boîte : coins de la boîte du pack tournés autour de y, mis à l'échelle et déplacés
      const [x, y, z] = [0, 1, 2].map(i => ((k >> i) & 1 ? hi[i] : lo[i]) * s)
      const w = [x * c + z * sn + p[0], y, -x * sn + z * c + p[1]]
      for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], w[i]); max[i] = Math.max(max[i], w[i]) }
    }
    const node = { mesh: meshOf.get(key), translation: [r4(p[0]), 0, r4(p[1])] }
    if (part.r) node.rotation = [0, r4(Math.sin(a / 2)), 0, r4(Math.cos(a / 2))]
    if (s !== 1) node.scale = [r4(s), r4(s), r4(s)]
    out.nodes[0].children.push(out.nodes.push(node) - 1)
  }
  if (recenter) {
    const c = [0, 2].map(k => (min[k] + max[k]) / 2)
    out.nodes[0].translation = [r4(-c[0]), 0, r4(-c[1])]
    for (const [i, k] of [[0, 0], [1, 2]]) { min[k] -= c[i]; max[k] -= c[i] }
  }
  out.buffers.push({ byteLength: pad4(len) })
  return { json: out, bin: Buffer.concat(bins), tris, bb: [0, 1, 2].map(k => [min[k], max[k]]) }
}

// ---------- génération ----------
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
copyFileSync(join(SRC, 'License_Standard.txt'), join(OUT, 'License-Quaternius-Stylized-Nature.txt'))
const names = new Set()
for (const { out: name, parts, recenter } of R) {
  assert(!names.has(name), `${name} en double`); names.add(name)
  const { json, bin, tris, bb } = build(parts, recenter)
  const dest = join(OUT, `${name}.glb`)
  writeGlb(dest, json, bin)
  const f = v => v.toFixed(2).padStart(6)
  console.log(`${name.padEnd(18)} ${String(statSync(dest).size).padStart(7)} o ${String(tris).padStart(6)} tri  x ${f(bb[0][0])} ${f(bb[0][1])}  y ${f(bb[1][0])} ${f(bb[1][1])}  z ${f(bb[2][0])} ${f(bb[2][1])}`)
}
await writeTextures()
const size = d => readdirSync(d).filter(n => statSync(join(d, n)).isFile()).reduce((t, n) => t + statSync(join(d, n)).size, 0)
const glb = size(OUT), tx = size(join(OUT, 'textures'))
console.log(`${R.length} modèles : ${(glb / 1048576).toFixed(2)} Mo de .glb (+ licence), ${textures.size} textures ${(tx / 1048576).toFixed(2)} Mo, total ${((glb + tx) / 1048576).toFixed(2)} Mo`)
