// Construit public/medieval/ (style médiéval terne) depuis les packs CC0 Quaternius et les textures ambientCG.
// Usage : node scripts/medieval.mjs <sources> <dossier où `sharp` est installé>
//   <sources> contient quaternius/village/Medieval Village MegaKit[Standard]/glTF/, quaternius/props/Exports/glTF/, textures/x/<Nom>/
//   sharp (redimensionnement / JPEG) n'est pas une dépendance du projet : `npm i sharp --prefix <dossier>` hors du dépôt.
// Voir docs/donnees.md, « Modèles 3D médiévaux ». Contrat identique à scripts/kenney.mjs : 1 case = 1 unité = 1 m,
// origine au centre de l'empreinte, posé sur y = 0, avant (façade extérieure, porte) vers +z à rot 0.
// Textures : fichiers JPEG partagés dans public/medieval/textures/ (URI externe relative), jamais dupliqués dans les .glb.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, rmSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'

const [SRC, TOOLS] = process.argv.slice(2)
assert(SRC && existsSync(SRC) && TOOLS, 'usage : node scripts/medieval.mjs <sources> <dossier avec node_modules/sharp>')
const sharp = createRequire(join(resolve(TOOLS), 'x.js'))('sharp')
const OUT = new URL('../public/medieval/', import.meta.url).pathname
const VIL = join(SRC, 'quaternius/village/Medieval Village MegaKit[Standard]')
const PRO = join(SRC, 'quaternius/props')
const ACG = join(SRC, 'textures/x')
const V = n => join(VIL, 'glTF', `${n}.gltf`), P = n => join(PRO, 'Exports/glTF', `${n}.gltf`)

// ---------- textures partagées ----------
// shortcut: un sol ambientCG se répète à chaque case (UV 0..1 par dalle, motif visible sur une grande surface), passer à des UV monde dans Tiles3D si ça gêne
// kind : color (1024, ou 512 pour les sols), normal (512), rough (256 : rugosité seule ou ORM). grade : ternir les plus vives.
const SIZE = { color: 1024, sol: 512, normal: 512, rough: 256 }
const ROUGH_MIN = 0.8 // rugosité moyenne minimale des ORM ambientCG (sols mats)
const GRADE = {
  T_RoundTiles_BaseColor: { saturation: 0.35, brightness: 0.68 }, T_WoodTrim_BaseColor: { saturation: 0.7, brightness: 0.8 },
  T_Plaster_BaseColor: { saturation: 0.75, brightness: 0.88 }, Grass004_Color: { saturation: 0.6, brightness: 0.85 }, Planks021_Color: { saturation: 0.7, brightness: 0.6 }, PavingStones133_Color: { saturation: 0.7, brightness: 0.7 },
}
const textures = new Map() // nom de sortie → { src, kind, orm? }
function texture(src, kind, name, orm) {
  const prev = textures.get(name)
  if (prev) assert.equal(prev.kind, kind, `${name} : deux usages différents`)
  else { assert(existsSync(src), `${src} introuvable`); textures.set(name, { src, kind, orm }) }
  return `textures/${name}.jpg`
}
async function writeTextures() {
  mkdirSync(join(OUT, 'textures'), { recursive: true })
  for (const [name, { src, kind, orm }] of textures) {
    const size = SIZE[kind], dest = join(OUT, 'textures', `${name}.jpg`)
    let img = sharp(src).resize(size, size)
    if (orm) { // ambientCG : R = occlusion, G = rugosité, B = 0 (métal), comme un ORM glTF
      const [ao, ro] = await Promise.all([orm.ao, orm.rough].map(f => sharp(f).resize(size, size).greyscale().raw().toBuffer()))
      // rugosité ambientCG trop basse pour nos sols (bois et herbe ~0,3 : cirés) : décalée pour une moyenne ≥ ROUGH_MIN, variation gardée
      const shift = Math.max(0, ROUGH_MIN * 255 - ro.reduce((s, v) => s + v, 0) / ro.length)
      const px = Buffer.alloc(size * size * 3)
      for (let i = 0; i < size * size; i++) { px[i * 3] = ao[i]; px[i * 3 + 1] = Math.min(255, ro[i] + shift) }
      img = sharp(px, { raw: { width: size, height: size, channels: 3 } })
    } else img = img.removeAlpha()
    if (GRADE[name]) img = img.modulate(GRADE[name])
    await img.jpeg({ quality: kind === 'normal' ? 90 : 82, mozjpeg: true }).toFile(dest)
  }
}

// ---------- lecture glTF (+ .bin externe) ----------
const cache = new Map()
function load(file) {
  if (!cache.has(file)) {
    const json = JSON.parse(readFileSync(file, 'utf8'))
    assert.equal(json.buffers.length, 1)
    cache.set(file, { json, bin: readFileSync(join(file, '..', json.buffers[0].uri)), dir: join(file, '..') })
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

// ---------- transformations et boîte englobante (comme kenney.mjs) ----------
const quatY = deg => [0, Math.sin((deg * Math.PI) / 360), 0, Math.cos((deg * Math.PI) / 360)]
function mul(a, b) { const r = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) r[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return r }
function trs(n) {
  if (n.matrix) return n.matrix
  const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = n.scale ?? [1, 1, 1], [tx, ty, tz] = n.translation ?? [0, 0, 0]
  return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0, 2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, tx, ty, tz, 1]
}
function bbox(json, roots = json.scenes[0].nodes) {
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
  for (const r of roots) visit(r, trs({}))
  return { min, max }
}

// ---------- géométrie générée (dalles de sol, blocs de pierre, margelle) ----------
// Les UV suivent les coordonnées du bloc (uv = position × k) : deux blocs voisins de même matériau se raccordent.
function geo() { return { pos: [], nor: [], uv: [], idx: [] } }
function quad(g, o, du, dv, n, k, uv0 = [0, 0]) { // coin o, côtés du et dv (n = du × dv), uv = (u, v) × k
  const b = g.pos.length / 3
  for (const [a, c] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
    g.pos.push(...[0, 1, 2].map(i => o[i] + a * du[i] + c * dv[i])); g.nor.push(...n)
    g.uv.push(uv0[0] + a * Math.hypot(...du) * k, uv0[1] + (1 - c) * Math.hypot(...dv) * k)
  }
  g.idx.push(b, b + 1, b + 2, b, b + 2, b + 3)
}
function box(g, [x0, y0, z0], [x1, y1, z1], k = 0.5, bottom = false) {
  quad(g, [x0, y0, z1], [x1 - x0, 0, 0], [0, y1 - y0, 0], [0, 0, 1], k, [x0 * k, 0]) // sud
  quad(g, [x1, y0, z0], [x0 - x1, 0, 0], [0, y1 - y0, 0], [0, 0, -1], k, [-x1 * k, 0]) // nord
  quad(g, [x1, y0, z1], [0, 0, z0 - z1], [0, y1 - y0, 0], [1, 0, 0], k, [-z1 * k, 0]) // est
  quad(g, [x0, y0, z0], [0, 0, z1 - z0], [0, y1 - y0, 0], [-1, 0, 0], k, [z0 * k, 0]) // ouest
  quad(g, [x0, y1, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], [0, 1, 0], k, [x0 * k, -z1 * k]) // dessus
  if (bottom) quad(g, [x0, y0, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], [0, -1, 0], k, [x0 * k, z0 * k])
  return g
}
function ring(g, rIn, rOut, y0, y1, segs, k = 0.5) { // margelle de puits : tube fermé en haut
  const pt = (r, a, y) => [r * Math.cos(a), y, r * Math.sin(a)]
  for (let s = 0; s < segs; s++) {
    const a0 = (s / segs) * 2 * Math.PI, a1 = ((s + 1) / segs) * 2 * Math.PI, am = (a0 + a1) / 2, len = 2 * Math.PI * rOut * k / segs
    const faces = [[rOut, 1], [rIn, -1]]
    for (const [r, sg] of faces) {
      const b = g.pos.length / 3, n = [sg * Math.cos(am), 0, sg * Math.sin(am)]
      const v = sg > 0 ? [pt(r, a1, y0), pt(r, a0, y0), pt(r, a0, y1), pt(r, a1, y1)] : [pt(r, a0, y0), pt(r, a1, y0), pt(r, a1, y1), pt(r, a0, y1)]
      v.forEach((p, i) => { g.pos.push(...p); g.nor.push(...n); g.uv.push(s * len + (i === 1 || i === 2 ? 0 : len), (i < 2 ? y0 : y1) * k) })
      g.idx.push(b, b + 1, b + 2, b, b + 2, b + 3)
    }
    const b = g.pos.length / 3
    for (const p of [pt(rOut, a0, y1), pt(rOut, a1, y1), pt(rIn, a1, y1), pt(rIn, a0, y1)]) { g.pos.push(...p); g.nor.push(0, 1, 0); g.uv.push(p[0] * k, p[2] * k) }
    g.idx.push(b, b + 2, b + 1, b, b + 3, b + 2)
  }
  return g
}

// matériaux des pièces générées : textures du kit village (raccord avec ses murs) ou ambientCG (sols)
const acg = n => ({
  name: `G_${n}`,
  color: texture(join(ACG, n, `${n}_1K-JPG_Color.jpg`), 'sol', `${n}_Color`),
  normal: texture(join(ACG, n, `${n}_1K-JPG_NormalGL.jpg`), 'normal', `${n}_Normal`),
  orm: texture(join(ACG, n, `${n}_1K-JPG_Roughness.jpg`), 'rough', `${n}_ORM`, { ao: join(ACG, n, `${n}_1K-JPG_AmbientOcclusion.jpg`), rough: join(ACG, n, `${n}_1K-JPG_Roughness.jpg`) }),
})
const vil = (name, t, rough = 'Roughness') => ({
  name, color: texture(join(VIL, 'glTF', `T_${t}_BaseColor.png`), 'color', `T_${t}_BaseColor`),
  normal: texture(join(VIL, 'glTF', `T_${t}_Normal.png`), 'normal', `T_${t}_Normal`),
  [rough === 'ORM' ? 'orm' : 'rough']: texture(join(VIL, 'glTF', `T_${t}_${rough}.png`), 'rough', `T_${t}_${rough}`),
})
const MAT = {
  pierre: vil('G_UnevenBrick', 'UnevenBrick'), platre: vil('G_Plaster', 'Plaster', 'ORM'),
  dalle: acg('Bricks075A'), bois: acg('WoodFloor043'),
}

// ---------- assemblage ----------
// part : { file, p:[x,y,z], r: degrés autour de y, s: nombre | [sx,sy,sz], rx/rz: degrés autour de x/z, group: nom du nœud parent (ex. 'roof') }
//     ou { geo, mat: clé de MAT | objet matériau, p, r, s, group }
const ROT = (ax, deg) => { const h = (deg * Math.PI) / 360, q = [0, 0, 0, Math.cos(h)]; q[ax] = Math.sin(h); return q }
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]]
const DROP = new Set(['TEXCOORD_1', 'JOINTS_0', 'WEIGHTS_0']) // TEXCOORD_1 : aucune texture ne s'en sert
// shortcut: squelette du coffre retiré (figé fermé en pose de repos), le rendre animable si un coffre doit s'ouvrir en jeu
function build(parts, { center = false } = {}) {
  const out = { asset: { version: '2.0', generator: 'Arise scripts/medieval.mjs (Quaternius + ambientCG, CC0)' }, scene: 0, scenes: [{ nodes: [0] }],
    nodes: [{ name: 'root', children: [] }], meshes: [], accessors: [], bufferViews: [], buffers: [], materials: [], textures: [], images: [], samplers: [{ magFilter: 9729, minFilter: 9987 }] }
  const bins = []
  let binLen = 0
  const pushView = (buf, target) => {
    const off = pad4(binLen)
    if (off > binLen) bins.push(Buffer.alloc(off - binLen))
    bins.push(buf); binLen = off + buf.length
    return out.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: buf.length, ...(target && { target }) }) - 1
  }
  const dedupe = (arr, obj) => { const k = JSON.stringify(obj); let i = arr.findIndex(o => JSON.stringify(o) === k); if (i < 0) i = arr.push(obj) - 1; return i }
  const texIdx = uri => dedupe(out.textures, { source: dedupe(out.images, { uri }), sampler: 0 })
  const material = m => { // m : { name, color, normal, rough | orm, extra? } (uris de sortie)
    // métal explicite : 1 pour les vrais métaux du kit (canal B de leur texture), 0 partout ailleurs (sinon métal = 1 par défaut en glTF)
    // shortcut: MI_MetalOrnaments n'a qu'une rugosité grise (B = rugosité => métal partiel), lui faire un ORM si les ornements paraissent ternes
    const pbr = { baseColorTexture: { index: texIdx(m.color) }, metallicFactor: /Metal/.test(m.name) ? 1 : 0 }
    if (m.rough || m.orm) pbr.metallicRoughnessTexture = { index: texIdx(m.rough ?? m.orm) }
    return dedupe(out.materials, { name: m.name, pbrMetallicRoughness: { ...pbr, ...m.pbr }, ...(m.normal && { normalTexture: { index: texIdx(m.normal) } }),
      ...(m.orm && { occlusionTexture: { index: texIdx(m.orm) } }), ...m.extra })
  }
  const groups = new Map()
  const parentOf = name => {
    if (!name) return out.nodes[0]
    if (!groups.has(name)) { const i = out.nodes.push({ name, children: [] }) - 1; out.nodes[0].children.push(i); groups.set(name, out.nodes[i]) }
    return groups.get(name)
  }
  const meshMaps = new Map(), genMeshes = new Map()
  for (const part of parts) {
    const s = part.s ?? 1
    let rot = quatY(part.r ?? 0)
    if (part.rx) rot = qmul(rot, ROT(0, part.rx))
    if (part.rz) rot = qmul(rot, ROT(2, part.rz))
    const holder = { translation: part.p ?? [0, 0, 0], rotation: rot, scale: Array.isArray(s) ? s : [s, s, s], children: [] }
    if (part.geo) {
      let mi = genMeshes.get(part.geo)
      if (mi == null) {
        const g = part.geo, f32 = a => Buffer.from(new Float32Array(a).buffer)
        const acc = (arr, type, n) => out.accessors.push({ bufferView: pushView(f32(arr), 34962), componentType: 5126, count: arr.length / n, type }) - 1
        const pa = acc(g.pos, 'VEC3', 3)
        out.accessors[pa].min = [0, 1, 2].map(k => Math.min(...g.pos.filter((_, i) => i % 3 === k)))
        out.accessors[pa].max = [0, 1, 2].map(k => Math.max(...g.pos.filter((_, i) => i % 3 === k)))
        const attributes = { POSITION: pa, NORMAL: acc(g.nor, 'VEC3', 3), TEXCOORD_0: acc(g.uv, 'VEC2', 2) }
        const idx = out.accessors.push({ bufferView: pushView(Buffer.from(new Uint32Array(g.idx).buffer), 34963), componentType: 5125, count: g.idx.length, type: 'SCALAR' }) - 1
        mi = out.meshes.push({ name: part.name ?? 'bloc', primitives: [{ attributes, indices: idx, material: material(typeof part.mat === 'string' ? MAT[part.mat] : part.mat) }] }) - 1
        genMeshes.set(part.geo, mi)
      }
      holder.mesh = mi
      if (part.name) holder.name = part.name
    } else {
      const g = load(part.file), j = g.json
      assert(!j.extensionsRequired?.length, `${part.file} : extension requise`)
      let meshMap = meshMaps.get(part.file)
      if (!meshMap) {
        const accMap = new Map()
        const copyAcc = i => {
          if (accMap.has(i)) return accMap.get(i)
          const a = j.accessors[i], bv = j.bufferViews[a.bufferView]
          assert(!a.sparse && a.bufferView != null)
          const ncomp = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], csz = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[a.componentType]
          assert(!bv.byteStride || bv.byteStride === ncomp * csz, `${part.file} : données entrelacées non gérées`)
          const start = (bv.byteOffset ?? 0) + (a.byteOffset ?? 0)
          const { bufferView: _b, byteOffset: _o, ...rest } = a
          const k = out.accessors.push({ ...rest, bufferView: pushView(g.bin.subarray(start, start + a.count * ncomp * csz), bv.target) }) - 1
          accMap.set(i, k)
          return k
        }
        const mat = (j.materials ?? []).map(m => {
          const tx = ti => { const t = j.textures[ti.index]; assert(!ti.texCoord, `${part.file} : texCoord 1`); return join(g.dir, j.images[t.source].uri) }
          const name = p => p.split('/').pop().replace('.png', '')
          const pbr = m.pbrMetallicRoughness ?? {}
          const mr = pbr.metallicRoughnessTexture && tx(pbr.metallicRoughnessTexture)
          const o = { name: m.name, extra: { ...(m.doubleSided && { doubleSided: true }), ...(m.alphaMode && { alphaMode: m.alphaMode }), ...(m.alphaCutoff != null && { alphaCutoff: m.alphaCutoff }) },
            pbr: { ...(pbr.baseColorFactor && { baseColorFactor: pbr.baseColorFactor }), ...(pbr.roughnessFactor != null && { roughnessFactor: pbr.roughnessFactor }) } }
          assert(!m.occlusionTexture && !m.emissiveTexture, `${part.file} : texture non gérée`)
          if (!pbr.baseColorTexture) return dedupe(out.materials, { name: m.name, pbrMetallicRoughness: { ...o.pbr, metallicFactor: 0 }, ...o.extra })
          const c = tx(pbr.baseColorTexture)
          assert(m.alphaMode !== 'MASK', `${part.file} : transparence découpée (JPEG sans alpha)`)
          o.color = texture(c, 'color', name(c))
          if (m.normalTexture) o.normal = texture(tx(m.normalTexture), 'normal', name(tx(m.normalTexture)))
          if (mr) o[/ORM/.test(mr) ? 'orm' : 'rough'] = texture(mr, 'rough', name(mr))
          return material(o)
        })
        meshMap = j.meshes.map(m => out.meshes.push({ name: m.name, primitives: m.primitives.map(p => {
          assert(!p.targets, `${part.file} : morph targets non gérés`)
          return { attributes: Object.fromEntries(Object.entries(p.attributes).filter(([k]) => !DROP.has(k)).map(([k, v]) => [k, copyAcc(v)])),
            ...(p.indices != null && { indices: copyAcc(p.indices) }), ...(p.material != null && { material: mat[p.material] }) }
        }) }) - 1)
        meshMaps.set(part.file, meshMap)
      }
      // squelette (coffre) : seuls les nœuds à maillage sont gardés, posés comme dans la scène (pose de repos)
      const copy = i => {
        const { children, mesh, skin: _s, ...n } = j.nodes[i]
        const o = { ...n, ...(mesh != null && { mesh: meshMap[mesh] }) }
        const idx = out.nodes.push(o) - 1
        if (children) o.children = children.map(copy)
        return idx
      }
      holder.children = j.scenes[j.scene ?? 0].nodes.map(copy)
      holder.name = part.file.split('/').pop().replace('.gltf', '')
    }
    const hi = out.nodes.push(holder) - 1
    if (!holder.children.length) delete holder.children
    parentOf(part.group).children.push(hi)
  }
  if (center) { const b = bbox(out); out.nodes[0].translation = [-(b.min[0] + b.max[0]) / 2, -b.min[1], -(b.min[2] + b.max[2]) / 2] }
  out.buffers.push({ byteLength: pad4(binLen) })
  return { json: out, bin: Buffer.concat(bins) }
}

// ---------- recettes ----------
// Échelle 1 : le kit Quaternius est en mètres (module de mur 2 × 3,12 m, porte 2,1 m, table 0,8 m), 1 case = 1 m = 1 unité.
// Un module de mur fait donc 2 cases. Les murs ont leur face extérieure en +z et 0,4 d'épaisseur (z -0,31..0,09) : recentrés (z + 0,11).
const WZ = 0.11, H = 3.12 // décalage pour centrer l'épaisseur d'un mur ; hauteur d'un mur (étages tous les 3 m)
const one = (out, file, o = {}) => ({ out, parts: [{ file, ...o }], center: o.center ?? true })
const wall = (out, extra = []) => ({ out, parts: extra.map(e => ({ ...e, p: [e.p?.[0] ?? 0, e.p?.[1] ?? 0, (e.p?.[2] ?? 0) + WZ] })) })

// Sols : dalle 1 × 1 (UV 0..1), textures ambientCG partagées
const FLOOR = geo(); quad(FLOOR, [-0.5, 0, 0.5], [1, 0, 0], [0, 0, -1], [0, 1, 0], 1)
const sol = (out, n) => ({ out, parts: [{ geo: FLOOR, mat: acg(n), name: 'sol' }] })

// Pièces de jonction générées (pierre du kit, UV raccordés) : mur d'une case, angle en L, T. Épaisseur 0,4 centrée dans la case.
const T0 = -0.2, T1 = 0.2
const stone1 = box(geo(), [-0.5, 0, T0], [0.5, H, T1])
const plaster1 = box(geo(), [-0.5, 0, T0], [0.5, H, T1])
const angle = box(box(geo(), [T0, 0, T0], [0.5, H, T1]), [T0, 0, T1], [T1, H, 0.5]) // bras vers l'est et le sud (coin nord-ouest d'une pièce à rot 0)
const tee = box(box(geo(), [-0.5, 0, T0], [0.5, H, T1]), [T0, 0, T1], [T1, H, 0.5]) // mur est-ouest + départ vers le sud

// Porte : chambranle de bois arrondi (1,4 de large) + linteau de pierre jusqu'en haut du mur, battant ouvert ou fermé.
const lintel = box(geo(), [-0.5, 2.5, T0], [0.5, H, T1])
const door = open => ({ out: open ? 'porte' : 'porte-fermee', parts: [
  { file: V('DoorFrame_Round_WoodDark'), p: [0, 0, 0.03], s: [0.72, 1, 1] }, { geo: lintel, mat: 'pierre' },
  { file: V('Door_4_Round'), p: open ? [-0.42, 0, 0] : [-0.39, 0, -0.02], r: open ? -90 : 0, s: [0.73, 0.98, 1] },
] })

// Maison : murs du kit sur le pourtour de l'empreinte (w × d cases), face extérieure au bord, modules étirés pour tomber juste
// (un côté de n cases = ceil(n/2) modules de n/ceil(n/2) m). Porte au milieu de la façade sud. Étages tous les 3 m.
// floors : du rez-de-chaussée vers le haut, { wall, door, win } = noms de modules. Le toit (tuiles rondes + pignons + cheminée) est
// regroupé sous le nœud 'roof' pour que le rendu puisse le masquer (vue de dessus, pion dessous).
function house(out, w, d, floors, o = {}) {
  const parts = [], hw = w / 2, hd = d / 2
  floors.forEach((f, level) => {
    const y = level * 3
    for (const [side, len, r, at] of [['s', w, 0, i => [i, hd]], ['n', w, 180, i => [-i, -hd]], ['e', d, 90, i => [hw, -i]], ['o', d, -90, i => [-hw, i]]]) {
      const n = Math.ceil(len / 2), sx = len / n, k2 = sx / 2 // largeur d'un module (m) ; facteur d'échelle du module source de 2 m
      for (let k = 0; k < n; k++) {
        const off = -len / 2 + sx * (k + 0.5)
        const isDoor = level === 0 && side === 's' && k === Math.floor((n - 1) / 2) // porte côté gauche du milieu si n pair
        const name = isDoor ? f.door : (k + level) % 2 === 0 ? f.win : f.wall
        const [x, z] = at(off), c = Math.cos((r * Math.PI) / 180), sn = Math.sin((r * Math.PI) / 180)
        const loc = (lx, lz) => [x + lx * c + lz * sn, y, z - lx * sn + lz * c] // point du repère du module (face extérieure au bord)
        // le module (face en +z, à z = 0,09) est tourné vers l'extérieur et rentré de 0,09 pour rester dans l'empreinte
        parts.push({ file: V(name), p: loc(0, -0.09), r, s: [k2, 1, 1] })
        if (isDoor) parts.push({ file: V('Door_4_Round'), p: loc(-0.53 * k2, -0.2), r, s: [k2, 1, 1] })
        if (name.includes('Window_Wide_Round')) parts.push({ file: V('Window_Wide_Round1'), p: loc(0, -0.2), r, s: [k2, 1, 1] }, // volets ouverts au milieu d'une façade, fermés en bout (ouverts, ils dépasseraient l'angle de la maison)
          { file: V(k > 0 && k < n - 1 ? 'WindowShutters_Wide_Round_Open' : 'WindowShutters_Wide_Round_Closed'), p: loc(0, -0.2), r, s: [k2, 1, 1] })
        if (name.includes('Window_Wide_Flat')) parts.push({ file: V('Window_Wide_Flat1'), p: loc(0, -0.2), r, s: [k2, 1, 1] })
      }
    }
    // poteaux d'angle (pierre au rez-de-chaussée d'une maison de pierre, bois sinon)
    for (const [cx, cz, r] of [[hw, hd, 0], [-hw, hd, -90], [-hw, -hd, 180], [hw, -hd, 90]])
      parts.push({ file: V(f.corner ?? 'Corner_Exterior_Wood'), p: [cx - Math.sign(cx) * 0.09, y, cz - Math.sign(cz) * 0.09], r })
  })
  // plancher intérieur (visible quand le toit est masqué)
  parts.push({ file: V('Floor_WoodDark'), p: [0, 0.02, 0], s: [(w - 0.4) / 2, 1, (d - 0.4) / 2] })
  const top = floors.length * 3
  // toit : faîte le long du plus grand côté ; Roof_RoundTiles_4x4 couvre 4 × 4 m (+0,76 de débord), pignons Roof_Front_Brick4 (4 m de large)
  const ridgeX = w > d, span = ridgeX ? d : w, length = ridgeX ? w : d
  const roofS = [span / 4, o.roofH ?? span / 4, length / 4]
  parts.push({ file: V('Roof_RoundTiles_4x4'), p: [0, top, 0], r: ridgeX ? 90 : 0, s: roofS, group: 'roof' })
  for (const sg of [1, -1]) parts.push({ file: V(o.gable ?? 'Roof_Front_Brick4'), p: ridgeX ? [sg * (hw - 0.09), top, 0] : [0, top, sg * (hd - 0.09)],
    r: ridgeX ? sg * 90 : sg > 0 ? 0 : 180, s: [span / 4, roofS[1], 1], group: 'roof' })
  if (o.chimney) parts.push({ file: V('Prop_Chimney'), p: [o.chimney[0], top + 1.2, o.chimney[1]], group: 'roof' }) // pied caché dans la pente
  for (const e of o.extra ?? []) parts.push(e)
  return { out, parts }
}
const STONE = { wall: 'Wall_UnevenBrick_Straight', door: 'Wall_UnevenBrick_Door_Round', win: 'Wall_UnevenBrick_Window_Wide_Round', corner: 'Corner_Exterior_Brick' }
const PLASTER = { wall: 'Wall_Plaster_WoodGrid', door: 'Wall_Plaster_Door_Round', win: 'Wall_Plaster_Window_Wide_Round' }
const TIMBER = { wall: 'Wall_Plaster_Straight', door: 'Wall_Plaster_Door_Flat', win: 'Wall_Plaster_Window_Wide_Flat' }

// Cheminée : mur de pierre de 3 cases (ligne du mur, z = -0,5) avec un foyer en saillie dans la case de devant (+z), chaudron et bûches.
const hearth = (() => {
  const g = geo()
  box(g, [-1.5, 0, -0.7], [1.5, H, -0.3]) // mur
  box(g, [-1.2, 0, -0.3], [-0.55, H, 0.45]) // jambage ouest
  box(g, [0.55, 0, -0.3], [1.2, H, 0.45]) // jambage est
  box(g, [-0.55, 1.25, -0.3], [0.55, H, 0.45]) // hotte au-dessus du foyer
  return g
})()
const hearthFloor = box(geo(), [-1.3, 0, -0.3], [1.3, 0.12, 0.75])
const mantel = box(geo(), [-1.3, 1.2, -0.3], [1.3, 1.36, 0.55], 1)

// Puits : margelle de pierre, deux montants, petit toit, seau.
const well = ring(geo(), 0.55, 0.8, 0, 0.8, 20)
const wellWater = geo(); quad(wellWater, [-0.6, 0.35, 0.6], [1.2, 0, 0], [0, 0, -1.2], [0, 1, 0], 0.5)
const post = box(geo(), [-0.07, 0, -0.07], [0.07, 2.3, 0.07], 1)
const beam = box(geo(), [-0.95, 2.1, -0.06], [0.95, 2.22, 0.06], 1)

// Tapis : rectangle 2 × 3 ; UV sur la bande de drap pâle et marbré du kit (bord gauche de T_Trim_Cloth), teinte rouge passé
const rug = { pos: [-0.95, 0.015, 1.45, 0.95, 0.015, 1.45, 0.95, 0.015, -1.45, -0.95, 0.015, -1.45], nor: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
  uv: [0.03, 0.48, 0.18, 0.48, 0.18, 0.04, 0.03, 0.04], idx: [0, 1, 2, 0, 2, 3] }

const RECIPES = [
  // --- sols ---
  sol('sol-paves', 'PavingStones070'), sol('sol-dalles', 'PavingStones133'), sol('sol-plancher', 'WoodFloor043'), sol('sol-parquet', 'WoodFloor051'),
  sol('sol-planches', 'Planks021'), sol('sol-terre', 'Ground037'), sol('sol-herbe', 'Grass004'), sol('sol-roche', 'Rock030'),
  sol('sol-brique', 'Bricks074'), sol('sol-pierre', 'Bricks075A'),
  // --- murs (module de 2 cases, face extérieure vers +z) ---
  wall('mur-pierre', [{ file: V('Wall_UnevenBrick_Straight') }]),
  wall('mur-pierre-fenetre', [{ file: V('Wall_UnevenBrick_Window_Wide_Round') }, { file: V('Window_Wide_Round1'), p: [0, 0, -0.2] }]),
  wall('mur-platre', [{ file: V('Wall_Plaster_Straight') }]),
  wall('mur-colombage', [{ file: V('Wall_Plaster_WoodGrid') }]),
  wall('mur-platre-fenetre', [{ file: V('Wall_Plaster_Window_Wide_Flat') }, { file: V('Window_Wide_Flat1'), p: [0, 0, -0.2] }]),
  { out: 'mur-pierre-1', parts: [{ geo: stone1, mat: 'pierre' }] },
  { out: 'mur-platre-1', parts: [{ geo: plaster1, mat: 'platre' }] },
  { out: 'angle', parts: [{ geo: angle, mat: 'pierre' }] },
  { out: 'mur-t', parts: [{ geo: tee, mat: 'pierre' }] },
  door(true), door(false),
  wall('arche', [{ file: V('Wall_Arch'), p: [0, 0, -0.14] }]),
  one('escalier', V('Stair_Interior_Solid')),
  one('marches', V('Stairs_Exterior_Straight')),
  wall('cloture', [{ file: V('Prop_WoodenFence_Single'), p: [0, 0, -WZ] }]),
  wall('grille', [{ file: V('Prop_MetalFence_Simple'), p: [0, 0, -WZ], s: [1, 0.7, 1] }]),
  // --- maisons ---
  house('maison-colombage', 4, 4, [PLASTER], { chimney: [1, -0.5] }),
  house('maison-pierre', 4, 3, [STONE], { roofH: 0.85, gable: 'Roof_Front_Brick4' }),
  house('maison-etage', 4, 4, [{ ...STONE, win: 'Wall_UnevenBrick_Window_Wide_Round' }, TIMBER], { chimney: [-1, 0.5],
    extra: [ // balcon d'un mètre sur la façade sud, à l'étage, porté par deux jambes de force
      { file: V('Floor_WoodDark'), p: [0, 3.02, 2.5], s: [1, 1, 0.5] }, { file: V('Balcony_Simple_Straight'), p: [0, 3, 2] },
      { file: V('Prop_Support'), p: [-0.8, 0.5, 2], s: [1, 0.7, 0.5] }, { file: V('Prop_Support'), p: [0.8, 0.5, 2], s: [1, 0.7, 0.5] }] }),
  house('maison-longue', 6, 4, [TIMBER], { chimney: [-2, 0],
    extra: [{ file: V('Roof_Wooden_2x1'), p: [0, 2.35, 2], s: [1.2, 1, 0.7] }] }), // auvent au-dessus de la porte
  house('grande-maison', 6, 5, [STONE, PLASTER], { chimney: [2, 1], roofH: 0.9 }),
  house('masure', 3, 3, [TIMBER], { roofH: 0.9 }),
  // --- taverne ---
  { out: 'cheminee', parts: [
    { geo: hearth, mat: 'pierre' }, { geo: hearthFloor, mat: 'dalle' }, { geo: mantel, mat: 'bois' },
    { file: P('Cauldron'), p: [0, 0.12, 0.08], s: 0.8 }, { file: P('Rope_2'), p: [0.35, 0.12, 0.25], s: 0.6 },
    { file: P('CandleStick'), p: [-0.9, 1.36, 0.25] }, { file: P('Mug'), p: [0.9, 1.36, 0.2] },
  ] },
  { out: 'comptoir', parts: [{ file: P('Workbench'), p: [0, 0, 0] }, { file: P('Workbench_Drawers'), p: [0, 0, 0] },
    { file: P('Mug'), p: [-0.6, 0.89, 0.15] }, { file: P('Mug'), p: [-0.35, 0.89, -0.1], r: 70 }, { file: P('Bottle_1'), p: [0.55, 0.89, 0.1] }] },
  { out: 'etagere-bouteilles', parts: [{ file: P('Cabinet'), p: [0, 0, -0.27] }, { file: P('Shelf_Small_Bottles'), p: [0, 1.0, -0.44] },
    { file: P('Shelf_Small_Bottles'), p: [0, 1.75, -0.44] }, { file: P('SmallBottles_1'), p: [-0.4, 1.0, -0.3] }, { file: P('Bottle_1'), p: [0.45, 1.0, -0.3] }] },
  { out: 'table-garnie', parts: [{ file: P('Table_Large'), s: [0.7, 1, 1] },
    ...[[-0.55, 0.25, 0], [0.5, -0.25, 180], [0.1, 0.28, 10]].flatMap(([x, z, r]) => [{ file: P('Table_Plate'), p: [x, 0.81, z] }, { file: P('Mug'), p: [x + 0.22, 0.81, z * 0.6], r }]),
    { file: P('CandleStick_Triple'), p: [0, 0.81, -0.05] }, { file: P('Bottle_1'), p: [-0.2, 0.81, -0.25] }] },
  one('table', P('Table_Large'), { s: [0.7, 1, 1] }),
  { out: 'tapis', parts: [{ geo: rug, name: 'tapis', mat: { name: 'G_Tapis', color: texture(join(PRO, 'Exports/glTF/T_Trim_Cloth_BaseColor.png'), 'color', 'T_Trim_Cloth_BaseColor'), pbr: { baseColorFactor: [0.42, 0.1, 0.07, 1], roughnessFactor: 1 } } }] },
  // --- mobilier ---
  one('tonneau', P('Barrel')), one('tonneau-pommes', P('Barrel_Apples')), one('tonneaux-support', P('Barrel_Holder')),
  one('chaise', P('Chair_1')), one('tabouret', P('Stool')), one('banc', P('Bench')),
  one('chope', P('Mug')), one('bouteille', P('Bottle_1')), one('bougie', P('Candle_2')), one('chandelier-table', P('CandleStick_Triple')),
  one('chandelier', P('CandleStick_Stand')),
  { out: 'lustre', parts: [{ file: P('Chandelier'), p: [0, 3.0, 0] }] }, // suspendu sous un plafond de 3 m
  // accrochés : dos 0,1 au-delà du bord nord de la case (dans un mur de maison ; à 0,2 d'un mur de taverne centré dans sa rangée), face au sud
  { out: 'lanterne-murale', parts: [{ file: P('Lantern_Wall'), p: [0, 1.4, -0.6], s: 0.7 }] },
  { out: 'lanterne-poteau', parts: [{ file: V('Corner_Exterior_Wood'), s: [1, 0.95, 1] }, { file: P('Lantern_Wall'), p: [0, 1.5, 0.08] }] },
  { out: 'torche', parts: [{ file: P('Torch_Metal'), p: [0, 1.6, -0.6] }] },
  { out: 'banniere', parts: [{ file: P('Banner_1'), p: [-0.8, 2.6, -0.5] }] },
  one('caisse', P('Crate_Wooden')),
  { out: 'caisses', parts: [{ file: P('Crate_Wooden') }, { file: P('Crate_Wooden'), p: [0.05, 0.88, 0.02], r: 20, s: 0.8 }], center: true },
  one('cagette-pommes', P('FarmCrate_Apple')), one('cagette-carottes', P('FarmCrate_Carrot')),
  one('sac', P('Bag')), one('seau', P('Bucket_Wooden_1')), one('chaudron', P('Cauldron')), one('coffre', P('Chest_Wood')),
  one('lit', P('Bed_Twin1')), one('bibliotheque', P('Bookcase_2')), one('enclume', P('Anvil_Log')), one('meule', P('Whetstone')),
  one('ratelier', P('WeaponStand')), one('mannequin', P('Dummy')), one('vase', P('Vase_2')), one('jarre', P('Vase_4')),
  one('etal', P('Stall_Empty')), one('etal-charrette', P('Stall_Cart_Empty')), one('chariot', V('Prop_Wagon')),
  { out: 'puits', parts: [{ geo: well, mat: 'pierre' }, { geo: wellWater, mat: { name: 'G_Eau', color: texture(join(ACG, 'Rock030/Rock030_1K-JPG_Color.jpg'), 'sol', 'Rock030_Color'), pbr: { baseColorFactor: [0.05, 0.08, 0.1, 1], roughnessFactor: 0.1 } } },
    { geo: post, mat: 'bois', p: [-0.9, 0, 0] }, { geo: post, mat: 'bois', p: [0.9, 0, 0] }, { geo: beam, mat: 'bois' },
    { file: V('Roof_Wooden_2x1'), p: [0, 2.2, -0.05], s: [1, 0.7, 0.55] }, { file: V('Roof_Wooden_2x1'), p: [0, 2.2, 0.05], r: 180, s: [1, 0.7, 0.55] },
    { file: P('Bucket_Wooden_1'), p: [0.55, 0.8, 0.35] }, { file: P('Rope_1'), p: [0, 2.0, 0], s: 0.4 }] },
]

// ---------- génération ----------
rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
copyFileSync(join(VIL, 'License_Standard.txt'), join(OUT, 'License-Quaternius-Medieval-Village.txt'))
copyFileSync(join(PRO, 'License_Standard.txt'), join(OUT, 'License-Quaternius-Fantasy-Props.txt'))
writeFileSync(join(OUT, 'License-ambientCG.txt'), 'Textures de https://ambientcg.com (Lennart Demes), licence CC0 1.0 Universal.\n'
  + 'PavingStones070, PavingStones133, WoodFloor043, WoodFloor051, Planks021, Ground037, Grass004, Rock030, Bricks074, Bricks075A (1K-JPG), réduites.\n')
const names = new Set()
for (const r of RECIPES) {
  assert(!names.has(r.out), `${r.out} en double`); names.add(r.out)
  const { json, bin } = build(r.parts, { center: r.center })
  const dest = join(OUT, `${r.out}.glb`)
  writeGlb(dest, json, bin)
  const b = bbox(json), f = v => v.toFixed(2).padStart(6), roof = json.nodes.some(n => n.name === 'roof') ? ' roof' : ''
  console.log(`${r.out.padEnd(22)} ${String(readFileSync(dest).length).padStart(8)}  x ${f(b.min[0])} ${f(b.max[0])}  y ${f(b.min[1])} ${f(b.max[1])}  z ${f(b.min[2])} ${f(b.max[2])}${roof}`)
}
await writeTextures()
const du = d => readdirSync(d).reduce((s, n) => s + statSync(join(d, n)).size, 0)
const glb = readdirSync(OUT).filter(n => n.endsWith('.glb')).reduce((s, n) => s + statSync(join(OUT, n)).size, 0)
const tex = du(join(OUT, 'textures'))
console.log(`${RECIPES.length} modèles : ${(glb / 1048576).toFixed(2)} Mo de .glb, ${textures.size} textures ${(tex / 1048576).toFixed(2)} Mo, total ${((glb + tex) / 1048576).toFixed(2)} Mo`)
