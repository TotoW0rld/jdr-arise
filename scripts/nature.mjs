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
  Grass: { saturation: 0.6, brightness: 0.75 }, Flowers: { saturation: 0.7, brightness: 0.9 }, Mushrooms: { saturation: 0.75 },
  Bark_NormalTree: { saturation: 0.45, brightness: 0.7 }, Rocks_Diffuse: { saturation: 0.7 }, PathRocks_Diffuse: { saturation: 0.7 },
}
const textures = new Map() // nom → kind
function tex(name, kind) {
  assert(existsSync(join(G, `${name}.png`)), `${name}.png introuvable`)
  assert(!textures.has(name) || textures.get(name) === kind, `${name} : deux usages`)
  textures.set(name, kind)
  return `textures/${name}.${KIND[kind].ext}`
}
// Herbe : les touffes ne lisent que la bande verte (x 84–111 sur 512) ; à droite la texture est blanche, à gauche orange.
// De loin, les mip-maps mélangeaient ce blanc : touffes blanchâtres. La colonne verte (dégradé vertical) est recopiée sur
// toute la largeur, sauf la bande olive x < 28 des herbes folles.
async function grassBand(file) {
  const { data, info } = await sharp(file).raw().toBuffer({ resolveWithObject: true })
  assert(info.channels === 4 && info.width === 512, 'Grass.png : 512 px RGBA attendu')
  for (let y = 0; y < info.height; y++) for (let x = 28; x < info.width; x++) data.copy(data, (y * 512 + x) * 4, (y * 512 + 100) * 4, (y * 512 + 101) * 4)
  return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
}
async function writeTextures() {
  mkdirSync(join(OUT, 'textures'), { recursive: true })
  for (const [name, kind] of [...textures].sort()) {
    const { size, ext } = KIND[kind]
    let img = (name === 'Grass' ? await grassBand(join(G, 'Grass.png')) : sharp(join(G, `${name}.png`))).resize(size, size)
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

// ---------- cultures (générées ici : les packs n'ont aucune culture) ----------
// Une case de 1 × 1 m par modèle, taille réelle, déterministe (mulberry32). Un seul matériau (atlas textures/Cultures.png
// peint ci-dessous, alpha découpé) : un appel de dessin par modèle. Blé, chaume et feuillage de vigne : cartes verticales
// croisées (technique standard, tient à hauteur d'yeux), chacune en deux faces explicites à normales relevées vers le ciel
// (champ éclairé de façon homogène, pas de dos noir) ; matériau simple face. Choux, piquets et ceps : géométrie pleine.
const AT = [1024, 512] // atlas, 512 px par mètre pour les cartes
const REG = { // [x, y, largeur, hauteur] en px
  ble: [0, 0, 512, 512], vigne: [512, 0, 512, 256], chaume: [512, 256, 512, 128], // 1 × 1 m, 1 × 0,5 m, 1 × 0,25 m
  chouExt: [512, 384, 128, 128], chouInt: [640, 384, 128, 128], bois: [768, 384, 128, 128], cep: [896, 384, 128, 128], // aplats
}
function paintAtlas() {
  const [W, H] = AT, px = new Uint8ClampedArray(W * H * 4), rand = mulberry32(7)
  let clip = REG.ble
  const rgb = (c, k = 1) => c.map(v => v * k)
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)
  const set = (x, y, c) => { const k = (y * W + x) * 4; px[k] = c[0]; px[k + 1] = c[1]; px[k + 2] = c[2]; px[k + 3] = 255 }
  const box = (x0, y0, x1, y1, f) => { // pixels de la boîte dans la région courante
    const [cx, cy, cw, ch] = clip
    for (let y = Math.max(cy, Math.floor(y0)); y <= Math.min(cy + ch - 1, Math.ceil(y1)); y++)
      for (let x = Math.max(cx, Math.floor(x0)); x <= Math.min(cx + cw - 1, Math.ceil(x1)); x++) f(x, y)
  }
  // trait de (x0, y0) à (x1, y1), rayon r0 → r1, couleur fixe ou col(t)
  const seg = (x0, y0, x1, y1, r0, r1, col) => {
    const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1, R = Math.max(r0, r1)
    box(Math.min(x0, x1) - R, Math.min(y0, y1) - R, Math.max(x0, x1) + R, Math.max(y0, y1) + R, (x, y) => {
      const t = Math.max(0, Math.min(1, ((x + 0.5 - x0) * dx + (y + 0.5 - y0) * dy) / L2)), r = r0 + (r1 - r0) * t
      if ((x + 0.5 - x0 - t * dx) ** 2 + (y + 0.5 - y0 - t * dy) ** 2 <= r * r) set(x, y, typeof col === 'function' ? col(t) : col)
    })
  }
  const ell = (cx, cy, rx, ry, a, col) => { // ellipse tournée de a ; col(u, v) avec u, v dans [-1, 1]
    const R = Math.max(rx, ry), c = Math.cos(a), s = Math.sin(a)
    box(cx - R, cy - R, cx + R, cy + R, (x, y) => {
      const X = x + 0.5 - cx, Y = y + 0.5 - cy, u = (X * c + Y * s) / rx, v = (-X * s + Y * c) / ry
      if (u * u + v * v <= 1) set(x, y, col(u, v))
    })
  }
  const path = (pts, r0, r1, col) => pts.slice(1).forEach((p, i) => seg(pts[i][0], pts[i][1], p[0], p[1], r0 + (r1 - r0) * i / (pts.length - 1), r0 + (r1 - r0) * (i + 1) / (pts.length - 1), t => col((i + t) / (pts.length - 1))))

  // blé mûr : ~180 tiges (bas sombre : ombre du champ), quelques feuilles sèches, épis penchés en grains alternés
  const [bx, by, bw, bh] = REG.ble, STRAW = [184, 148, 80], SHADE = [84, 74, 44], GRAIN = [206, 166, 88], GRAIN2 = [166, 126, 62]
  const ears = []
  for (let i = 0; i < 180; i++) {
    const x = bx + 10 + rand() * (bw - 20), top = by + bh * (0.03 + rand() * 0.15), lean = (rand() - 0.5) * 44, k = 0.82 + rand() * 0.3, L = 42 + rand() * 16
    const neck = top + L * 0.9, pts = Array.from({ length: 7 }, (_, j) => { const q = j / 6; return [x + lean * q * q, by + bh + 2 - (by + bh + 2 - neck) * q] })
    path(pts, 1.6, 1.2, t => rgb(mix(SHADE, STRAW, t ** 0.7), k))
    if (rand() < 0.45) { // feuille sèche qui retombe
      const q = 0.45 + rand() * 0.25, p = pts[Math.round(q * 6)], dir = rand() < 0.5 ? -1 : 1, len = 40 + rand() * 30
      path(Array.from({ length: 6 }, (_, j) => { const f = j / 5; return [p[0] + dir * len * f, p[1] - len * 0.35 * f + len * 0.6 * f * f] }), 2.2, 0.5, () => rgb(mix(SHADE, [150, 134, 86], 0.4 + q * 0.6), k))
    }
    const tx = pts[6][0] - pts[5][0], ty = pts[6][1] - pts[5][1], a = Math.atan2(ty, tx) + (rand() - 0.5) * 0.7
    ears.push({ x: pts[6][0], y: pts[6][1], a, L, k })
  }
  for (const { x, y, a, L, k } of ears) { // grains : paires alternées le long de l'épi, plus petits vers la pointe
    const dx = Math.cos(a), dy = Math.sin(a)
    for (let j = 0; j < 9; j++) {
      const t = (j + 0.5) / 9, sz = 1 - 0.45 * t * t, cx = x + dx * t * L, cy = y + dy * t * L, side = j % 2 ? 1 : -1
      for (const sd of [side, 0]) ell(cx - dy * sd * 2.6 * sz, cy + dx * sd * 2.6 * sz, L / 13, 3.1 * sz, a, (u, v) => rgb(mix(GRAIN, GRAIN2, Math.max(0, (v + u) * 0.5)), k))
    }
  }

  // chaume : tiges coupées à 15–20 cm, quelques pousses vertes
  clip = REG.chaume
  const [cx0, cy0, cw] = REG.chaume, cyb = cy0 + REG.chaume[3]
  for (let i = 0; i < 260; i++) {
    const x = cx0 + 4 + rand() * (cw - 8), h = 40 + rand() * 60, k = 0.8 + rand() * 0.35, tilt = (rand() - 0.5) * 16
    seg(x, cyb + 2, x + tilt, cyb - h, 1.8, 1.5, t => rgb(mix([96, 86, 58], [192, 174, 124], t), k))
  }
  for (let i = 0; i < 24; i++) {
    const x = cx0 + 6 + rand() * (cw - 12), len = 20 + rand() * 26, dir = rand() - 0.5
    path([[x, cyb + 2], [x + dir * len * 0.5, cyb - len * 0.7], [x + dir * len, cyb - len]], 2.2, 0.5, () => rgb([86, 104, 56], 0.85 + rand() * 0.3))
  }

  // vigne : sarments, feuilles à 5 lobes (10 à 15 cm), grappes noires
  clip = REG.vigne
  const [vx, vy, vw, vh] = REG.vigne, LEAF = [66, 90, 44]
  const leafAt = () => {
    const R = 20 + rand() * 14, x = vx + R + rand() * (vw - 2 * R), y = vy + R + rand() * (vh - 2 * R), a0 = -Math.PI / 2 + (rand() - 0.5) * 1.6, k = 0.78 + rand() * 0.4
    const col = (u, v) => rgb(LEAF, k * (1.06 - 0.12 * (u + v) * 0.5))
    ell(x, y, R * 0.5, R * 0.5, 0, col)
    for (const d of [0, 1.15, -1.15, 2.3, -2.3]) ell(x + Math.cos(a0 + d) * R * 0.55, y + Math.sin(a0 + d) * R * 0.55, R * (d ? 0.46 : 0.52), R * 0.3, a0 + d, col) // lobes pointus
    for (const d of [0, 1.2, -1.2, 2.4, -2.4]) seg(x, y, x + Math.cos(a0 + d) * R * 0.85, y + Math.sin(a0 + d) * R * 0.85, 0.9, 0.4, rgb(LEAF, k * 1.3))
    seg(x, y, x - Math.cos(a0) * R * 0.9, y - Math.sin(a0) * R * 0.9, 1.2, 1, rgb([96, 92, 52], k)) // pétiole
  }
  for (let i = 0; i < 5; i++) { // sarments
    let x = vx + rand() * vw, y = vy + vh, a = -Math.PI / 2 + (rand() - 0.5)
    const pts = [[x, y]]
    for (let j = 0; j < 8; j++) { a += (rand() - 0.5) * 0.8; x += Math.cos(a) * 34; y += Math.sin(a) * 34; pts.push([x, y]) }
    path(pts, 2.4, 1.2, () => [92, 72, 52])
  }
  for (let i = 0; i < 34; i++) leafAt()
  for (let i = 0; i < 5; i++) { // grappes : grains de 1,5 cm en cône renversé
    const x = vx + 40 + rand() * (vw - 80), y = vy + 20 + rand() * (vh - 110), k = 0.85 + rand() * 0.3
    for (let r = 0; r < 8; r++) for (let n = 0, m = Math.max(1, 5 - Math.floor(r * 0.6)); n < m; n++) {
      const gx = x + (n - (m - 1) / 2) * 7 + (rand() - 0.5) * 3, gy = y + r * 7
      ell(gx, gy, 4.2, 4.2, 0, (u, v) => rgb(u + v < -0.9 ? [118, 98, 128] : [58, 42, 70], k * (1 - 0.15 * (u + v))))
    }
  }
  for (let i = 0; i < 26; i++) leafAt()

  // aplats pour la géométrie (bruit léger) : feuille de chou nervurée, cœur de chou, piquet, écorce de cep
  const flat = (reg, f) => { clip = reg; box(reg[0], reg[1], reg[0] + reg[2] - 1, reg[1] + reg[3] - 1, (x, y) => set(x, y, rgb(f(x - reg[0], y - reg[1]), 0.94 + rand() * 0.12))) }
  flat(REG.chouExt, (x, y) => Math.abs(x - 64) < 2.5 ? [128, 156, 140] : (y + Math.abs(x - 64)) % 22 < 2 ? [104, 134, 120] : [70, 104, 92])
  flat(REG.chouInt, (x, y) => (y + Math.abs(x - 64)) % 26 < 2 ? [150, 176, 146] : [128, 158, 130])
  flat(REG.bois, x => rgb([112, 96, 76], 0.9 + 0.1 * Math.sin(x * 0.7) + 0.05 * Math.sin(x * 2.3)))
  flat(REG.cep, x => rgb([84, 66, 52], 0.85 + 0.15 * Math.sin(x * 0.9) * Math.sin(x * 0.31)))
  for (const reg of [REG.ble, REG.vigne, REG.chaume]) { // pixels transparents à la couleur moyenne : pas de liseré noir dans les mip-maps
    const sum = [0, 0, 0, 0], at = []
    for (let y = reg[1]; y < reg[1] + reg[3]; y++) for (let x = reg[0]; x < reg[0] + reg[2]; x++) { const k = (y * W + x) * 4; if (px[k + 3]) { for (let j = 0; j < 3; j++) sum[j] += px[k + j]; sum[3]++ } else at.push(k) }
    for (const k of at) for (let j = 0; j < 3; j++) px[k + j] = sum[j] / sum[3]
  }
  return px
}
async function writeAtlas() {
  const [width, height] = AT
  await sharp(Buffer.from(paintAtlas().buffer), { raw: { width, height, channels: 4 } })
    .png({ palette: true, quality: 90, effort: 10, compressionLevel: 9 }).toFile(join(OUT, 'textures', 'Cultures.png'))
}

const add = (a, b) => a.map((v, i) => v + b[i]), mul = (a, k) => a.map(v => v * k), sub = (a, b) => a.map((v, i) => v - b[i])
const norm = a => mul(a, 1 / Math.hypot(...a)), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const UP = [0, 1, 0]
const uvIn = (reg, fx, fy) => [(reg[0] + fx * reg[2]) / AT[0], (reg[1] + fy * reg[3]) / AT[1]] // fx, fy dans [0, 1] de la région
function newMesh() {
  const m = { P: [], N: [], T: [], I: [] }
  m.v = (p, n, uv) => { m.P.push(...p); m.N.push(...n); m.T.push(...uv); return m.P.length / 3 - 1 }
  m.tri = (a, b, c) => m.I.push(a, b, c)
  m.flat2 = (a, b, c, ua, ub, uc) => { // triangle visible des deux côtés, normale plate de chaque côté
    const n = norm(cross(sub(b, a), sub(c, a)))
    m.tri(m.v(a, n, ua), m.v(b, n, ub), m.v(c, n, uc))
    m.tri(m.v(a, mul(n, -1), ua), m.v(c, mul(n, -1), uc), m.v(b, mul(n, -1), ub))
  }
  return m
}
// carte : rectangle de largeur w, base au sol en c (+ y0), orienté selon ang (autour de y), haut penché de tilt (rad) ;
// texture : fenêtre [u0, u0 + du] (fraction de la largeur de la région) sur toute sa hauteur
function card(m, c, ang, w, h, tilt, reg, u0, du, y0 = 0) {
  const d = [Math.cos(ang), 0, -Math.sin(ang)], n = [Math.sin(ang), 0, Math.cos(ang)]
  const base = add(c, [0, y0, 0]), top = add(mul(UP, h * Math.cos(tilt)), mul(n, h * Math.sin(tilt)))
  const bl = add(base, mul(d, -w / 2)), br = add(base, mul(d, w / 2)), corners = [bl, br, add(br, top), add(bl, top)]
  for (const s of [1, -1]) {
    const nn = norm(add(mul(n, 0.5 * s), UP)), q = corners.map((p, k) => m.v(p, nn, uvIn(reg, u0 + (k === 1 || k === 2 ? du : 0), k < 2 ? 1 : 0)))
    if (s === 1) { m.tri(q[0], q[1], q[2]); m.tri(q[0], q[2], q[3]) } else { m.tri(q[0], q[2], q[1]); m.tri(q[0], q[3], q[2]) }
  }
}
function tube(m, pts, rad, reg) { // prisme à 4 pans le long de pts (sans bouchons), normales radiales
  const ring = pts.map(p => [0, 1, 2, 3].map(k => { const a = k * Math.PI / 2 + Math.PI / 4; return add(p, [Math.cos(a) * rad, 0, Math.sin(a) * rad]) }))
  for (let i = 0; i + 1 < pts.length; i++) for (let k = 0; k < 4; k++) {
    const k2 = (k + 1) % 4, a = k * Math.PI / 2 + Math.PI / 4, b = a + Math.PI / 2
    const na = [Math.cos(a), 0, Math.sin(a)], nb = [Math.cos(b), 0, Math.sin(b)]
    const v = [m.v(ring[i][k], na, uvIn(reg, k / 4, 1 - i / pts.length)), m.v(ring[i][k2], nb, uvIn(reg, (k + 1) / 4, 1 - i / pts.length)),
      m.v(ring[i + 1][k2], nb, uvIn(reg, (k + 1) / 4, 1 - (i + 1) / pts.length)), m.v(ring[i + 1][k], na, uvIn(reg, k / 4, 1 - (i + 1) / pts.length))]
    m.tri(v[0], v[2], v[1]); m.tri(v[0], v[3], v[2])
  }
}
const grid = (r, G, f) => { for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) f([(i + 0.5) / G - 0.5 + (r() - 0.5) * 0.4 / G, 0, (j + 0.5) / G - 0.5 + (r() - 0.5) * 0.4 / G]) }
// blé mûr (~1 m) : 16 touffes de 3 cartes de 34 cm, en étoile, penchées de ±10°
// shortcut: cartes en alpha découpé sans niveau de détail (remplissage et ombres de ~11 000 cartes sur le grand village), passer à 3 × 3 touffes ou couper l'ombre au loin si les i/s baissent dans les champs
function wheat(seed) {
  const r = mulberry32(seed), m = newMesh()
  grid(r, 4, c => { const a0 = r() * Math.PI; for (let k = 0; k < 3; k++) card(m, c, a0 + k * Math.PI / 3, 0.34, 0.92 + r() * 0.14, (r() - 0.5) * 0.35, REG.ble, r() * 0.66, 0.34) })
  return m
}
// chaume (après moisson) : 16 touffes de 2 cartes de 40 × 18 cm
function stubble(seed) {
  const r = mulberry32(seed), m = newMesh()
  grid(r, 4, c => { const a0 = r() * Math.PI; for (let k = 0; k < 2; k++) card(m, c, a0 + k * Math.PI / 2, 0.4, 0.16 + r() * 0.05, (r() - 0.5) * 0.4, REG.chaume, r() * 0.6, 0.4) })
  return m
}
// vigne sur échalas (conduite médiévale, un pied par piquet, rang le long de x) : piquet de 1,45 m, cep court, 10 cartes de
// feuillage étagées de 0,2 à 1,4 m le long du piquet (colonne étroite, pas une boule d'arbre)
function vine(seed) {
  const r = mulberry32(seed), m = newMesh(), sx = (r() - 0.5) * 0.12, W = 0.0225
  const sp = [[sx - W, sx + W], [-W, W]] // piquet carré de 4,5 cm, une face par côté, dessus
  for (const [a, b, n, u] of [[[sp[0][0], 0, sp[1][1]], [sp[0][1], 0, sp[1][1]], [0, 0, 1], 0], [[sp[0][1], 0, sp[1][1]], [sp[0][1], 0, sp[1][0]], [1, 0, 0], 0.25],
    [[sp[0][1], 0, sp[1][0]], [sp[0][0], 0, sp[1][0]], [0, 0, -1], 0.5], [[sp[0][0], 0, sp[1][0]], [sp[0][0], 0, sp[1][1]], [-1, 0, 0], 0.75]]) {
    const H = [0, 1.45, 0], q = [m.v(a, n, uvIn(REG.bois, u, 1)), m.v(b, n, uvIn(REG.bois, u + 0.25, 1)), m.v(add(b, H), n, uvIn(REG.bois, u + 0.25, 0)), m.v(add(a, H), n, uvIn(REG.bois, u, 0))]
    m.tri(q[0], q[1], q[2]); m.tri(q[0], q[2], q[3])
  }
  const t = [[sp[0][0], 1.45, sp[1][1]], [sp[0][1], 1.45, sp[1][1]], [sp[0][1], 1.45, sp[1][0]], [sp[0][0], 1.45, sp[1][0]]].map((p, k) => m.v(p, UP, uvIn(REG.bois, k % 2, k > 1 ? 1 : 0)))
  m.tri(t[0], t[1], t[2]); m.tri(t[0], t[2], t[3])
  const cep = [0, 1, 2, 3].map(i => [sx + 0.05 + Math.sin(i * 1.7 + seed) * 0.025, i * 0.14, 0.04 + Math.cos(i * 1.3 + seed) * 0.02])
  tube(m, cep, 0.022, REG.cep)
  for (let k = 0; k < 10; k++) card(m, [sx + (r() - 0.5) * 0.36, 0, (r() - 0.5) * 0.14], (r() - 0.5) * 1.4, 0.4, 0.45, (r() - 0.5) * 0.7, REG.vigne, r() * 0.6, 0.4, 0.2 + k * 0.08 + r() * 0.1)
  return m
}
// choux (4 par case, rangs à 50 cm) : tête en sphère 8 × 5 aplatie (~20 cm) et 6 feuilles extérieures évasées (~40 cm hors tout)
function cabbages(seed) {
  const r = mulberry32(seed), m = newMesh()
  for (const [px, pz] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) {
    const s = 0.85 + r() * 0.3, c = [px + (r() - 0.5) * 0.08, 0, pz + (r() - 0.5) * 0.08], rot = r() * Math.PI * 2, RAD = 0.1 * s
    const bump = Array.from({ length: 8 }, () => 0.92 + r() * 0.16), rows = []
    for (let i = 0; i <= 5; i++) {
      const th = i / 5 * Math.PI, row = []
      for (let j = 0; j <= 8; j++) {
        const ph = j / 8 * Math.PI * 2 + rot, k = i === 0 || i === 5 ? 1 : bump[j % 8], dir = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)]
        row.push(m.v(add(c, [dir[0] * RAD * k, RAD * 0.85 + dir[1] * RAD * 0.85 * k, dir[2] * RAD * k]), dir, uvIn(REG.chouInt, j / 8, i / 5)))
      }
      rows.push(row)
    }
    for (let i = 0; i < 5; i++) for (let j = 0; j < 8; j++) {
      const [a, b, cc, d] = [rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]]
      if (i > 0) m.tri(a, b, d) // face extérieure : (θ, φ) croissants vus du dehors
      if (i < 4) m.tri(b, cc, d)
    }
    for (let k = 0; k < 6; k++) {
      const ph = rot + k * Math.PI / 3 + (r() - 0.5) * 0.35, o = [Math.cos(ph), 0, Math.sin(ph)], sd = [-Math.sin(ph), 0, Math.cos(ph)], L = s * (0.9 + r() * 0.2)
      const at = (d, y) => add(c, add(mul(o, d * L), [0, y * L, 0]))
      const B = at(0.05, 0.01), M = at(0.15, 0.08), T = at(0.21, 0.17)
      const ML = add(add(M, mul(sd, -0.075 * L)), [0, 0.02 * L, 0]), MR = add(add(M, mul(sd, 0.075 * L)), [0, 0.02 * L, 0])
      const TL = add(add(T, mul(sd, -0.05 * L)), [0, 0.01 * L, 0]), TR = add(add(T, mul(sd, 0.05 * L)), [0, 0.01 * L, 0]), TT = add(T, add(mul(o, 0.03 * L), [0, 0.02 * L, 0]))
      const U = (fx, fy) => uvIn(REG.chouExt, 0.05 + fx * 0.9, 0.05 + fy * 0.9)
      m.flat2(B, MR, ML, U(0.5, 1), U(0.95, 0.5), U(0.05, 0.5)); m.flat2(ML, MR, TT, U(0.05, 0.5), U(0.95, 0.5), U(0.5, 0))
      m.flat2(ML, TT, TL, U(0.05, 0.5), U(0.5, 0), U(0.15, 0.1)); m.flat2(MR, TR, TT, U(0.95, 0.5), U(0.85, 0.1), U(0.5, 0))
    }
  }
  return m
}
const CROPS = [
  ['ble-1', wheat(101)], ['ble-2', wheat(102)], ['ble-3', wheat(103)],
  ['choux-1', cabbages(201)], ['choux-2', cabbages(202)],
  ['vigne-1', vine(301)], ['vigne-2', vine(302)], ['vigne-3', vine(303)],
  ['chaume-1', stubble(401)], ['chaume-2', stubble(402)],
]
function cropGlb(m) {
  const f32 = a => Buffer.from(new Float32Array(a).buffer), idx = Buffer.from(new Uint16Array(m.I).buffer)
  assert(m.P.length / 3 < 65536)
  const parts = [f32(m.P), f32(m.N), f32(m.T), idx], bufferViews = [], bins = []
  let len = 0
  parts.forEach((b, i) => { bufferViews.push({ buffer: 0, byteOffset: len, byteLength: b.length, target: i < 3 ? 34962 : 34963 }); bins.push(b, Buffer.alloc(pad4(b.length) - b.length)); len += pad4(b.length) })
  const n = m.P.length / 3, min = [0, 1, 2].map(k => Math.min(...m.P.filter((_, i) => i % 3 === k))), max = [0, 1, 2].map(k => Math.max(...m.P.filter((_, i) => i % 3 === k)))
  const json = { asset: { version: '2.0', generator: 'Arise scripts/nature.mjs (cultures générées, CC0)' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: 'root', mesh: 0 }],
    meshes: [{ name: 'cultures', primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0 }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: n, type: 'VEC3', min: min.map(r4), max: max.map(r4) }, { bufferView: 1, componentType: 5126, count: n, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: n, type: 'VEC2' }, { bufferView: 3, componentType: 5123, count: m.I.length, type: 'SCALAR' }],
    bufferViews, buffers: [{ byteLength: len }],
    materials: [{ name: 'Cultures', pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.9 }, alphaMode: 'MASK', alphaCutoff: 0.5 }],
    textures: [{ source: 0, sampler: 0 }], images: [{ uri: 'textures/Cultures.png' }], samplers: [{ magFilter: 9729, minFilter: 9987 }] }
  return { json, bin: Buffer.concat(bins), tris: m.I.length / 3, bb: [0, 1, 2].map(k => [min[k], max[k]]) }
}

// ---------- génération ----------
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
copyFileSync(join(SRC, 'License_Standard.txt'), join(OUT, 'License-Quaternius-Stylized-Nature.txt'))
const names = new Set()
for (const [name, { json, bin, tris, bb }] of [...R.map(({ out, parts, recenter }) => [out, build(parts, recenter)]), ...CROPS.map(([out, m]) => [out, cropGlb(m)])]) {
  assert(!names.has(name), `${name} en double`); names.add(name)
  const dest = join(OUT, `${name}.glb`)
  writeGlb(dest, json, bin)
  const f = v => v.toFixed(2).padStart(6)
  console.log(`${name.padEnd(18)} ${String(statSync(dest).size).padStart(7)} o ${String(tris).padStart(6)} tri  x ${f(bb[0][0])} ${f(bb[0][1])}  y ${f(bb[1][0])} ${f(bb[1][1])}  z ${f(bb[2][0])} ${f(bb[2][1])}`)
}
await writeTextures()
await writeAtlas()
const size = d => readdirSync(d).filter(n => statSync(join(d, n)).isFile()).reduce((t, n) => t + statSync(join(d, n)).size, 0)
const glb = size(OUT), tx = size(join(OUT, 'textures'))
console.log(`${names.size} modèles : ${(glb / 1048576).toFixed(2)} Mo de .glb (+ licence), ${textures.size + 1} textures ${(tx / 1048576).toFixed(2)} Mo, total ${((glb + tx) / 1048576).toFixed(2)} Mo`)
