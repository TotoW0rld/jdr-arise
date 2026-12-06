// Construit public/kenney/ depuis les packs Kenney (CC0) téléchargés sur kenney.nl et dézippés dans <dossier>.
// Usage : node scripts/kenney.mjs <dossier contenant fantasy-town-kit/, nature-kit/, castle-kit/, modular-dungeon-kit/, mini-dungeon/, survival-kit/>
// Chaque modèle retenu est réécrit en .glb normalisé (voir docs/donnees.md, « Modèles 3D Kenney ») :
// 1 case = 1 unité, origine au centre de l'empreinte, posé sur y = 0, murs/clôtures centrés dans leur case le long de x,
// métal à 0 (sinon les matériaux unis du nature-kit sortent noirs sans carte d'environnement), couleurs du nature-kit converties de sRGB en linéaire.
// Les maisons et la tour sont assemblées ici à partir des pièces modulaires du pack.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, rmSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

// --recolor : sans les packs, réapplique seulement NATURE_COLORS aux .glb déjà générés de public/kenney/nature-kit/ (idempotent).
const RECOLOR = process.argv[2] === '--recolor'
const SRC = process.argv[2]
assert(RECOLOR || (SRC && existsSync(SRC)), 'usage : node scripts/kenney.mjs <dossier des packs Kenney> | --recolor')
const OUT = new URL('../public/kenney/', import.meta.url).pathname
const T = 'fantasy-town-kit', N = 'nature-kit', C = 'castle-kit', D = 'modular-dungeon-kit', M = 'mini-dungeon', S = 'survival-kit'
const srcFile = (pack, name) => join(SRC, pack, 'Models', pack === N ? 'GLTF format' : 'GLB format', `${name}.glb`)

// ---------- lecture / écriture GLB ----------
const cache = new Map()
function load(file) {
  if (!cache.has(file)) {
    const b = readFileSync(file)
    assert.equal(b.readUInt32LE(0), 0x46546c67, `${file} : pas un GLB`)
    const len = b.readUInt32LE(12)
    const json = JSON.parse(b.toString('utf8', 20, 20 + len))
    const bin = b.subarray(28 + len, 28 + len + b.readUInt32LE(20 + len))
    cache.set(file, { json, bin })
  }
  return cache.get(file)
}
const pad4 = n => (n + 3) & ~3
function writeGlb(path, json, bin) {
  const js = Buffer.from(JSON.stringify(json))
  const jsP = Buffer.concat([js, Buffer.alloc(pad4(js.length) - js.length, 0x20)])
  const binP = Buffer.concat([bin, Buffer.alloc(pad4(bin.length) - bin.length)])
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + jsP.length + 8 + binP.length, 8)
  const ch = (len, type) => { const c = Buffer.alloc(8); c.writeUInt32LE(len, 0); c.writeUInt32LE(type, 4); return c }
  writeFileSync(path, Buffer.concat([head, ch(jsP.length, 0x4e4f534a), jsP, ch(binP.length, 0x004e4942), binP]))
}

// ---------- transformations et boîte englobante ----------
const quatY = deg => [0, Math.sin((deg * Math.PI) / 360), 0, Math.cos((deg * Math.PI) / 360)]
function mul(a, b) { const r = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return r }
function trs(n) {
  if (n.matrix) return n.matrix
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = n.scale ?? [1, 1, 1], [tx, ty, tz] = n.translation ?? [0, 0, 0]
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1]
}
function bbox(json) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]
  const visit = (i, m) => {
    const n = json.nodes[i], mm = mul(m, trs(n))
    if (n.mesh != null) for (const p of json.meshes[n.mesh].primitives) {
      const a = json.accessors[p.attributes.POSITION]
      for (let c = 0; c < 8; c++) {
        const v = [0, 1, 2].map(k => (c >> k) & 1 ? a.max[k] : a.min[k])
        for (let k = 0; k < 3; k++) { const t = mm[k] * v[0] + mm[4 + k] * v[1] + mm[8 + k] * v[2] + mm[12 + k]; min[k] = Math.min(min[k], t); max[k] = Math.max(max[k], t) }
      }
    }
    for (const c of n.children ?? []) visit(c, mm)
  }
  for (const r of json.scenes[0].nodes) visit(r, trs({}))
  return { min, max }
}

// ---------- assemblage : parts = [{ file, p:[x,y,z], r:degrés autour de y, s: nombre | [sx,sy,sz] }] ----------
function build(parts, { center = false } = {}) {
  const out = { asset: { version: '2.0', generator: 'Arise scripts/kenney.mjs (Kenney CC0)' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: 'root', children: [] }],
    meshes: [], accessors: [], bufferViews: [], buffers: [], materials: [], textures: [], images: [], samplers: [] }
  const ext = new Set(), bins = []
  let binLen = 0
  const dedupe = (arr, obj) => { const k = JSON.stringify(obj); let i = arr.findIndex(o => JSON.stringify(o) === k); if (i < 0) i = arr.push(obj) - 1; return i }
  const meshMaps = new Map() // fichier → index des maillages dans `out` (une pièce répétée partage ses maillages)
  for (const part of parts) {
    const g = load(part.file), j = g.json
    for (const e of j.extensionsUsed ?? []) ext.add(e)
    assert(!j.extensionsRequired?.length && !j.skins, `${part.file} : extension requise ou squelette non gérés`)
    // shortcut: animations ignorées, les portes du donjon restent figées fermées ; les garder si une porte doit s'ouvrir en jeu.
    let meshMap = meshMaps.get(part.file)
    if (!meshMap) {
      const base = pad4(binLen)
      if (base > binLen) bins.push(Buffer.alloc(base - binLen))
      bins.push(g.bin); binLen = base + g.bin.length
      const bvOff = out.bufferViews.length, accOff = out.accessors.length
      for (const bv of j.bufferViews) out.bufferViews.push({ ...bv, buffer: 0, byteOffset: (bv.byteOffset ?? 0) + base })
      for (const a of j.accessors) { assert(!a.sparse && a.bufferView != null); out.accessors.push({ ...a, bufferView: a.bufferView + bvOff }) }
      const img = (j.images ?? []).map(im => { assert(im.uri, `${part.file} : image embarquée non gérée`); return dedupe(out.images, { uri: im.uri }) })
      const smp = (j.samplers ?? []).map(s => dedupe(out.samplers, s))
      const tex = (j.textures ?? []).map(t => dedupe(out.textures, { source: img[t.source], ...(t.sampler != null && { sampler: smp[t.sampler] }) }))
      const mat = (j.materials ?? []).map(m0 => {
        const m = structuredClone(m0), pbr = (m.pbrMetallicRoughness ??= {})
        assert(!m.normalTexture && !m.occlusionTexture && !m.emissiveTexture && !pbr.metallicRoughnessTexture, `${part.file} : texture de matériau non gérée`)
        pbr.metallicFactor = 0
        if (part.nature && pbr.baseColorFactor) pbr.baseColorFactor = NATURE_COLORS[m.name] ?? [...pbr.baseColorFactor.slice(0, 3).map(srgbToLinear), pbr.baseColorFactor[3]]
        if (pbr.baseColorTexture) pbr.baseColorTexture.index = tex[pbr.baseColorTexture.index]
        return dedupe(out.materials, m)
      })
      meshMap = j.meshes.map(m => out.meshes.push({ ...m, primitives: m.primitives.map(p => {
        assert(!p.targets, `${part.file} : morph targets non gérés`)
        return { ...p, attributes: Object.fromEntries(Object.entries(p.attributes).map(([k, v]) => [k, v + accOff])),
          ...(p.indices != null && { indices: p.indices + accOff }), ...(p.material != null && { material: mat[p.material] }) }
      }) }) - 1)
      meshMaps.set(part.file, meshMap)
    }
    const copy = i => {
      const { children, mesh, ...n } = j.nodes[i]
      assert(n.camera == null && n.skin == null)
      const o = { ...n, ...(mesh != null && { mesh: meshMap[mesh] }) }
      const idx = out.nodes.push(o) - 1
      if (children) o.children = children.map(copy)
      return idx
    }
    const s = part.s ?? 1
    const holder = { translation: part.p ?? [0, 0, 0], rotation: quatY(part.r ?? 0), scale: Array.isArray(s) ? s : [s, s, s], children: j.scenes[j.scene ?? 0].nodes.map(copy) }
    out.nodes[0].children.push(out.nodes.push(holder) - 1)
  }
  if (center) { const b = bbox(out); out.nodes[0].translation = [-(b.min[0] + b.max[0]) / 2, 0, -(b.min[2] + b.max[2]) / 2] }
  out.buffers.push({ byteLength: pad4(binLen) })
  if (ext.size) out.extensionsUsed = [...ext]
  for (const k of ['textures', 'images', 'samplers']) if (!out[k].length) delete out[k]
  return { json: out, bin: Buffer.concat(bins) }
}

// ---------- recettes ----------
// Nature Kit : le pack écrit ses couleurs sRGB (Kd du .mtl) telles quelles dans baseColorFactor, qui est linéaire en glTF :
// three les éclaircirait (délavées). Ses facteurs sont donc convertis de sRGB en linéaire, puis NATURE_COLORS remplace
// chaque matériau du pack par une teinte terne accordée aux modèles médiévaux texturés (voir docs/donnees.md, table des couleurs).
const srgbToLinear = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
assert(Math.abs(srgbToLinear(0.5) - 0.214) < 1e-3 && srgbToLinear(0) === 0 && srgbToLinear(1) === 1)
// Facteurs linéaires calculés pour qu'une face au sol sorte dans les sprites 2D (même lumière que sprites-page.js, ACES,
// désaturation 0,65 de shadePatch) en la couleur sRGB du commentaire ; repère : herbe médiévale m-herbe 85,85,58.
// shortcut: teintes calées sur le rendu des sprites, pas mesurées en 3D, et formes low-poly inchangées ; remplacer par un pack de végétation texturé quand il y en aura un.
const NATURE_COLORS = {
  grass: [0.099, 0.139, 0.05, 1], // 92,100,62 vert olive grisé (sol, rives, buisson, mousse des rochers, tige des fleurs)
  water: [0.046, 0.095, 0.12, 1], // 58,76,80 gris-bleu-vert sombre
  dirt: [0.301, 0.223, 0.108, 1], dirtDark: [0.171, 0.127, 0.08, 1], // 160,140,104 terre battue, 118,100,78 berge
  leafsGreen: [0.064, 0.129, 0.039, 1], leafsDark: [0.037, 0.081, 0.057, 1], leafsFall: [0.315, 0.116, 0.029, 1], // mousse 72,92,52, sapin 48,66,52, roux 150,100,58
  woodBark: [0.16, 0.111, 0.077, 1], woodBarkDark: [0.103, 0.077, 0.064, 1], woodBirch: [0.459, 0.471, 0.417, 1], // écorces 112,92,74, 84,70,60, bouleau 196,190,176
  wood: [0.242, 0.147, 0.081, 1], woodDark: [0.137, 0.091, 0.059, 1], woodInner: [0.395, 0.266, 0.133, 1], // planches 140,112,84, 100,80,62, cœur 178,154,118
  colorRed: [0.318, 0.051, 0.036, 1], // 140,62,52 rouge brique (fleurs, champignons, tente)
  stone: [0.228, 0.254, 0.256, 1], stoneDark: [0.133, 0.149, 0.155, 1], _defaultMat: [0.532, 0.564, 0.529, 1], // 150,148,140, 110,109,104, blanc cassé 205,200,188
}
// pièce simple. Nature : sol à y = -0,05 dans le pack, relevé de 0,05. Donjon : 4 unités par case → échelle 0,25. Survival : 0,5 unité par case → échelle 2.
const part = (pack, name, o = {}) => {
  const s = o.s ?? (pack === D ? 0.25 : pack === S ? 2 : 1)
  return { file: srcFile(pack, name), ...o, s, p: o.p ?? [0, pack === N ? 0.05 * s : 0, 0], ...(pack === N && { nature: true }) }
}
const one = (pack, name, o = {}) => ({ pack, out: o.out ?? name, parts: [part(pack, name, o)], center: o.center })

// Maison du fantasy-town-kit : murs posés sur le bord des cases (pièce d'origine : mur sur le bord +x), toit pyramidal étiré.
// Porte au milieu de la façade sud (+z). floors = [{ plain, door, win }] du rez-de-chaussée vers le haut.
function house(out, w, d, floors, roof, roofH) {
  const parts = []
  floors.forEach((f, y) => {
    for (let i = 0; i < w; i++) for (let k = 0; k < d; k++) {
      const cx = i - w / 2 + 0.5, cz = k - d / 2 + 0.5
      const sides = [[k === d - 1, -90, i], [k === 0, 90, i], [i === w - 1, 0, k], [i === 0, 180, k]] // sud, nord, est, ouest
      sides.forEach(([edge, r, n], side) => {
        if (!edge) return
        const name = y === 0 && side === 0 && i === Math.floor((w - 1) / 2) ? f.door : n % 2 === 0 ? f.win : f.plain
        parts.push(part(T, name, { p: [cx, y, cz], r }))
      })
    }
  })
  parts.push(part(T, roof, { p: [0, floors.length, 0], s: [w, roofH, d] }))
  return { pack: T, out, parts }
}
const pierre = { plain: 'wall', door: 'wall-door', win: 'wall-window-shutters' }
const bois = { plain: 'wall-wood', door: 'wall-wood-door', win: 'wall-wood-window-shutters' }

const WALL = { r: -90, center: true } // mur du town-kit : de « bord +x, le long de z » à « centré, le long de x, face avant vers +z »
const rive = (out, name, r) => ({ pack: N, out, parts: [part(N, name, { r })] })

const RECIPES = [
  // --- village (fantasy-town-kit) ---
  one(T, 'road'), one(T, 'planks'),
  one(T, 'wall', WALL), one(T, 'wall-door', WALL), one(T, 'wall-window-shutters', WALL),
  one(T, 'wall-wood', WALL), one(T, 'wall-wood-door', WALL), one(T, 'wall-wood-window-shutters', WALL),
  house('maison-pierre', 2, 2, [pierre], 'roof-high-point', 1.2),
  house('maison-bois', 2, 2, [pierre, bois], 'roof-point', 2),
  house('maison-longue', 3, 2, [bois], 'roof-high-point', 1.4),
  house('grande-maison', 3, 3, [pierre, bois], 'roof-high-point', 1.8),
  one(T, 'fountain-round-detail'), one(T, 'stall-red'), one(T, 'stall-green'), one(T, 'cart', { center: true }), one(T, 'lantern'), one(T, 'stall-bench'),
  one(T, 'tree'), one(T, 'tree-high'), one(T, 'tree-crooked'),
  one(T, 'fence', WALL), one(T, 'fence-gate', WALL), one(T, 'hedge-large', WALL), one(T, 'stairs-wide-stone', { center: true, r: 90 }),
  // --- nature (nature-kit) ---
  one(N, 'ground_grass'), one(N, 'ground_pathOpen'), one(N, 'ground_riverOpen'),
  // rives : la pièce d'origine a la terre au nord (-z) et l'eau au sud ; un sol ne tourne pas, d'où une variante par côté
  rive('rive-n', 'ground_riverSide', 0), rive('rive-e', 'ground_riverSide', -90), rive('rive-s', 'ground_riverSide', 180), rive('rive-o', 'ground_riverSide', 90),
  // coin : terre au nord et à l'ouest, eau au sud-est
  // shortcut: pas de coin intérieur (ground_riverCornerSmall), un lac concave garde un angle droit ; l'ajouter si l'éditeur de cartes en a besoin.
  rive('rive-no', 'ground_riverCorner', 0), rive('rive-ne', 'ground_riverCorner', -90), rive('rive-se', 'ground_riverCorner', 180), rive('rive-so', 'ground_riverCorner', 90),
  one(N, 'tree_pineTallA', { s: 1.5 }), one(N, 'tree_pineRoundA', { s: 1.5 }), one(N, 'tree_oak', { s: 1.5 }), one(N, 'tree_default', { s: 1.4 }), one(N, 'tree_default_fall', { s: 1.4 }),
  one(N, 'rock_largeA'), one(N, 'rock_tallA'), one(N, 'plant_bushDetailed', { s: 1.5 }), one(N, 'stump_round', { s: 1.5 }), one(N, 'log_large'), one(N, 'log_stack', { s: 1.5 }),
  one(N, 'campfire_stones', { s: 1.5 }), one(N, 'pot_large', { s: 1.5 }), one(N, 'tent_detailedOpen', { s: 1.5 }), one(N, 'bridge_wood'), one(N, 'fence_simple', { center: true }),
  one(N, 'statue_column', { s: 1.5 }), one(N, 'mushroom_redGroup', { s: 1.5 }), one(N, 'flower_redA', { s: 1.5 }), one(N, 'lily_large', { s: 1.5 }), one(N, 'canoe', { s: 1.5, r: 90 }),
  // --- château (castle-kit) ---
  one(C, 'ground'), one(C, 'wall'), one(C, 'wall-corner'), one(C, 'rocks-large'), one(C, 'flag-banner-long', { center: true }),
  { pack: C, out: 'tour', parts: [part(C, 'tower-square-base'), part(C, 'tower-square-mid-windows', { p: [0, 1.01, 0] }), part(C, 'tower-square-top-roof-high', { p: [0, 2.02, 0] })] },
  // --- donjon (modular-dungeon-kit) ---
  one(D, 'template-floor'), one(D, 'template-floor-detail'),
  one(D, 'template-wall', { center: true }), one(D, 'template-wall-detail-a', { center: true }), one(D, 'template-detail'),
  one(D, 'gate-door'), one(D, 'gate-metal-bars'), one(D, 'gate'), one(D, 'stairs', { center: true, r: 180 }),
  one(D, 'corridor'), one(D, 'corridor-corner'), one(D, 'corridor-junction'), one(D, 'corridor-intersection'), one(D, 'corridor-end'), one(D, 'room-small'),
  // --- mobilier (mini-dungeon, déjà à 1 unité par case ; tonneau et coffre pris ici plutôt que dans survival-kit : bois cerclé, plus médiéval) ---
  one(M, 'barrel'), one(M, 'chest'), one(M, 'table'), one(M, 'chair'), one(M, 'pot'), one(M, 'trap'), one(M, 'stones'),
  one(M, 'wood-support'), one(M, 'wood-structure'),
  one(M, 'banner'), // suspendue au bord nord de sa case (z = -0,5), face au sud : à poser au pied d'un mur
  // panoplie : armes debout contre le bord nord de la case, face au sud
  { pack: M, out: 'armes', parts: [part(M, 'weapon-spear', { p: [-0.38, 0, -0.3] }), part(M, 'weapon-sword', { p: [-0.18, 0, -0.3] }),
    part(M, 'shield-rectangle', { p: [0.06, 0, -0.32] }), part(M, 'shield-round', { p: [0.3, 0.19, -0.26] })] },
  // --- caisses (survival-kit) ---
  one(S, 'box'), one(S, 'box-large'),
]

// ---------- génération ----------
if (RECOLOR) {
  const dir = join(OUT, N)
  for (const f of readdirSync(dir).filter(f => f.endsWith('.glb'))) {
    const { json, bin } = load(join(dir, f))
    for (const m of json.materials ?? []) if (NATURE_COLORS[m.name]) m.pbrMetallicRoughness.baseColorFactor = NATURE_COLORS[m.name]
    writeGlb(join(dir, f), json, bin)
  }
  console.log('couleurs du nature-kit réappliquées')
  process.exit(0)
}
rmSync(OUT, { recursive: true, force: true })
let total = 0
for (const pack of [T, N, C, D, M, S]) {
  mkdirSync(join(OUT, pack), { recursive: true })
  copyFileSync(join(SRC, pack, 'License.txt'), join(OUT, pack, 'License.txt'))
}
for (const r of RECIPES) {
  const { json, bin } = build(r.parts, { center: r.center })
  const dest = join(OUT, r.pack, `${r.out}.glb`)
  for (const im of json.images ?? []) { // texture externe partagée du pack, copiée à côté au même chemin relatif
    const to = join(OUT, r.pack, im.uri)
    if (!existsSync(to)) { mkdirSync(join(to, '..'), { recursive: true }); copyFileSync(join(srcFile(r.pack, 'x'), '..', im.uri), to) }
  }
  writeGlb(dest, json, bin)
  const b = bbox(json), f = v => v.toFixed(2).padStart(6)
  const size = readFileSync(dest).length; total += size
  console.log(`${r.pack.split('-')[0].padEnd(8)} ${r.out.padEnd(28)} ${String(size).padStart(7)}  x ${f(b.min[0])} ${f(b.max[0])}  y ${f(b.min[1])} ${f(b.max[1])}  z ${f(b.min[2])} ${f(b.max[2])}`)
}
console.log(`${RECIPES.length} modèles, ${(total / 1024).toFixed(0)} Ko de .glb`)
