// Construit public/items/ : objets 3D portés (armes, bouclier), un .glb autonome par objet (textures embarquées ≤ 512 px).
// Épée et bouclier : Quaternius Fantasy Props MegaKit (CC0, version Standard) ; dague, arc et bâton de mage : faits en code ici.
// Usage : node scripts/items.mjs <dossier du kit (contient Exports/glTF/ et License_Standard.txt)> <dossier où `sharp` est installé>
// sharp n'est pas une dépendance du projet : `npm i sharp --prefix <dossier>` hors du dépôt. Voir docs/donnees.md, « Objets 3D ».
// Convention (commune à tous, aucun réglage par objet) : 1 unité = 1 m, taille réelle ; origine = centre du poing fermé ;
// axe principal le long de +Y (pointe / haut vers +Y) ; lame : plat dans le plan YZ (tranchants vers ±Z, épaisseur en X) ;
// arc : corps dans le plan YZ, dos vers +Z, corde côté −Z ; bouclier : origine à la poignée, face extérieure vers +Z, haut vers +Y.
// Un seul nœud (racine) nommé comme le fichier, portant le maillage ; ni lumière, ni caméra, ni animation.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const [KIT, TOOLS] = process.argv.slice(2)
assert(KIT && existsSync(join(KIT, 'Exports/glTF')) && TOOLS, 'usage : node scripts/items.mjs <Fantasy Props MegaKit> <dossier avec node_modules/sharp>')
const sharp = createRequire(join(resolve(TOOLS), 'x.js'))('sharp')
const GL = join(KIT, 'Exports/glTF'), OUT = join(new URL('..', import.meta.url).pathname, 'public/items')
const srgb = hex => new THREE.Color(hex).toArray().map(c => +c.toFixed(4)) // couleur CSS (sRGB) → linéaire, comme three

// ---------- lecture d'un objet du kit (.gltf + .bin) : primitives en coordonnées de la scène ----------
const CT = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }
function readKit(name) {
  const json = JSON.parse(readFileSync(join(GL, `${name}.gltf`), 'utf8')), bin = readFileSync(join(GL, json.buffers[0].uri))
  const read = i => {
    const a = json.accessors[i], bv = json.bufferViews[a.bufferView], n = NC[a.type], T = CT[a.componentType]
    assert(!a.sparse && !bv.byteStride, `${name} : accesseur clairsemé ou entrelacé`)
    const src = new T(bin.buffer.slice(bin.byteOffset + (bv.byteOffset ?? 0) + (a.byteOffset ?? 0)), 0, a.count * n)
    const div = a.normalized ? { 5121: 255, 5123: 65535 }[a.componentType] : 1
    return Float32Array.from(src, v => v / div)
  }
  assert(json.nodes.length === 1, `${name} : un seul nœud attendu`)
  const node = json.nodes[0], M = new THREE.Matrix4().compose(new THREE.Vector3(...(node.translation ?? [0, 0, 0])),
    new THREE.Quaternion(...(node.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(node.scale ?? [1, 1, 1])))
  return json.meshes[node.mesh].primitives.map(p => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(read(p.attributes.POSITION), 3))
    g.setAttribute('normal', new THREE.BufferAttribute(read(p.attributes.NORMAL), 3))
    g.setAttribute('uv', new THREE.BufferAttribute(read(p.attributes.TEXCOORD_0), 2))
    if (p.attributes.COLOR_0 !== undefined) g.setAttribute('color', new THREE.BufferAttribute(read(p.attributes.COLOR_0), json.accessors[p.attributes.COLOR_0].type === 'VEC4' ? 4 : 3))
    g.setIndex(Array.from(read(p.indices)))
    return { geo: g.applyMatrix4(M), mat: json.materials[p.material].name }
  })
}

// ---------- textures embarquées (JPEG) ----------
// Trim sheets du kit (2048) réduites : couleur 512, normale et ORM 256 (moins pour le bouclier, 3 matériaux).
// shortcut: normales réduites à 256 (biseaux des trims un peu flous de très près), passer à 512 si le budget de 150 Ko est relevé
const tex = (file, size, q = 85) => sharp(join(GL, file)).resize(size, size).removeAlpha().jpeg({ quality: q, mozjpeg: true }).toBuffer()
async function trim(kind, { color = 512, normal = 256, orm = 256 } = {}) { // MI_Trim_<kind> : couleur, normale, ORM (occlusion, rugosité, métal)
  return { color: { jpg: await tex(`T_Trim_${kind}_BaseColor.png`, color) }, normal: normal && { jpg: await tex(`T_Trim_${kind}_Normal.png`, normal, 90) },
    orm: { jpg: await tex(`T_Trim_${kind}_ORM.png`, orm, 90) } }
}

// ---------- géométrie faite en code ----------
// Tube le long d'une ligne médiane dans le plan YZ : sections elliptiques (demi-largeur en X, demi-épaisseur dans le plan YZ,
// perpendiculaire à la ligne), couleur par section ; extrémités fermées par un point. pts : [{ y, z, hx, hz, c }]
function tube(pts, seg = 8) {
  const P = [], C = [], I = [], n = pts.length
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], ty = b.y - a.y, tz = b.z - a.z, l = Math.hypot(ty, tz)
    const ny = -tz / l, nz = ty / l // normale à la ligne dans le plan YZ (+Z pour une ligne vers +Y)
    for (let s = 0; s < seg; s++) {
      const t = s / seg * Math.PI * 2, x = Math.cos(t) * p.hx, w = Math.sin(t) * p.hz
      P.push(x, p.y + ny * w, p.z + nz * w); C.push(...p.c)
    }
  })
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < seg; s++) {
    const a = i * seg + s, b = i * seg + (s + 1) % seg, c = a + seg, d = b + seg
    I.push(a, d, b, a, c, d)
  }
  for (const i of [0, n - 1]) { // bouts fermés : un sommet au centre de la section
    const center = P.length / 3; P.push(0, pts[i].y, pts[i].z); C.push(...pts[i].c)
    for (let s = 0; s < seg; s++) { const a = i * seg + s, b = i * seg + (s + 1) % seg; I.push(center, ...(i ? [b, a] : [a, b])) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I)
  g.computeVertexNormals()
  return g
}
const paint = (g, c) => { g.deleteAttribute('uv'); g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => c).flat(), 3)); return g }
const merge = gs => mergeGeometries(gs.map(g => g.index ? g : g.setIndex([...Array(g.attributes.position.count).keys()])))

// Dague (0,36 m) : lame d'acier à section losange (arête au milieu de chaque plat), garde en barre arrondie, poignée de cuir
// à bourrelets (lanière enroulée), pommeau en fer. Prise au centre de la poignée.
function dagger() {
  const STEEL = srgb('#b9bfc6'), IRON = srgb('#6d6a66'), LEATHER = srgb('#4a3020')
  const G0 = 0.0475, BL = 0.215 // demi-poignée, longueur de lame
  // lame : 4 faces planes (facettes nettes : sommets non partagés), demi-largeur (Z) et demi-épaisseur (X) par section
  const secs = [...Array(13).keys()].map(i => { const s = i / 12; return { y: G0 + 0.012 + s * BL, w: 0.016 * (1 - s ** 1.8), t: 0.0032 * (1 - s ** 1.4) } }) // la base entre dans la garde
  const P = []
  for (let i = 0; i < secs.length - 1; i++) {
    const r = ({ y, w, t }) => [[0, y, w], [t, y, 0], [0, y, -w], [-t, y, 0]], A = r(secs[i]), B = r(secs[i + 1])
    for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; P.push(...A[k], ...A[k2], ...B[k2], ...A[k], ...B[k2], ...B[k]) }
  }
  const blade = new THREE.BufferGeometry(); blade.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); blade.computeVertexNormals()
  const guard = new THREE.CapsuleGeometry(0.009, 0.072, 4, 8).rotateX(Math.PI / 2).scale(1, 1.1, 1).translate(0, G0 + 0.01, 0)
  const prof = [[0.0105, -G0]]; for (let i = 0; i <= 8; i++) { const y = -G0 + 0.006 + i * (2 * G0 - 0.012) / 8; prof.push([0.0125, y - 0.003], [0.0138, y], [0.0125, y + 0.003]) }
  prof.push([0.0105, G0])
  const grip = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 10)
  const pommel = new THREE.SphereGeometry(0.017, 12, 8).scale(1, 0.8, 1).translate(0, -G0 - 0.012, 0)
  return [
    { geo: merge([paint(blade, STEEL), paint(guard, IRON), paint(pommel, IRON)]), mat: { name: 'Metal', pbrMetallicRoughness: { metallicFactor: 1, roughnessFactor: 0.38 } } },
    { geo: paint(grip, LEATHER), mat: { name: 'Cuir', pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.85 } } },
  ]
}

// Arc droit (1,30 m) : poignée de cuir au milieu (prise), branches en bois d'if qui s'affinent et reculent vers −Z (arc bandé),
// embouts de corne, corde tendue d'un embout à l'autre (hauteur de bandage ≈ 0,15 m). Un seul matériau (couleurs par sommet).
function bow() {
  const WOOD = srgb('#7a5232'), LEATHER = srgb('#3e2a1c'), HORN = srgb('#d9cfb8'), STRING = srgb('#cfc4a4')
  const H = 0.65, GRIP = 0.065, BACK = 0.13 // demi-longueur, demi-poignée, recul des pointes
  const pts = []
  for (let i = 0; i <= 64; i++) {
    const y = -H + 2 * H * i / 64, a = Math.abs(y), u = Math.max(0, (a - GRIP) / (H - GRIP)) // u : 0 à la poignée, 1 à la pointe
    const inGrip = a < GRIP + 0.005, tip = u > 0.95
    pts.push({ y, z: -BACK * u * u, hx: inGrip ? 0.016 : 0.017 - 0.010 * u, hz: inGrip ? 0.019 : 0.013 - 0.0075 * u, c: inGrip ? LEATHER : tip ? HORN : WOOD })
  }
  const tipZ = -BACK, string = new THREE.CylinderGeometry(0.0013, 0.0013, 2 * H - 0.02, 5, 1, true).translate(0, 0, tipZ - 0.004)
  return [{ geo: merge([tube(pts, 8), paint(string, STRING)]), mat: { name: 'Arc', pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: 0.7 } } }]
}

// Bâton de mage : copie exacte de makeStaff (src/ui/pawns.ts) : hampe de bois sombre, sabot et collier de métal, cristal cyan
// émissif (KHR_materials_emissive_strength 1,3). Le halo (sprite additif) et la pulsation restent côté rendu : pas de sprite en glTF.
function staff() {
  const STAFF_LEN = 1.65, GRIP = 0.85
  const geo = {
    SHAFT: new THREE.CylinderGeometry(0.017, 0.024, STAFF_LEN, 7).translate(0, STAFF_LEN / 2 - GRIP, 0),
    FERRULE: new THREE.ConeGeometry(0.026, 0.07, 7).rotateX(Math.PI).translate(0, -GRIP - 0.03, 0),
    COLLAR: new THREE.CylinderGeometry(0.02, 0.034, 0.1, 7).translate(0, STAFF_LEN - GRIP + 0.03, 0),
    GEM: new THREE.OctahedronGeometry(0.055).scale(1, 2.1, 1).translate(0, STAFF_LEN - GRIP + 0.17, 0),
  }
  for (const g of Object.values(geo)) g.deleteAttribute('uv')
  const METAL = { name: 'Metal', pbrMetallicRoughness: { baseColorFactor: [...srgb('#8d939c'), 1], metallicFactor: 0.85, roughnessFactor: 0.35 } }
  return [
    { geo: geo.SHAFT, mat: { name: 'Bois', pbrMetallicRoughness: { baseColorFactor: [...srgb('#3a2618'), 1], metallicFactor: 0, roughnessFactor: 0.75 } } },
    { geo: merge([geo.FERRULE, geo.COLLAR]), mat: METAL },
    { geo: merge([geo.GEM]), mat: { name: 'Cristal', pbrMetallicRoughness: { baseColorFactor: [...srgb('#3fc8f0'), 1], metallicFactor: 0, roughnessFactor: 0.15 },
      emissiveFactor: srgb('#12a6ff'), extensions: { KHR_materials_emissive_strength: { emissiveStrength: 1.3 } } } },
  ]
}

// ---------- objets ----------
// Épée : Sword_Bronze du kit (1,13 m, lame vers +Y, plat dans XY) × 0,8 → 0,90 m, tournée de 90° autour de Y (plat dans YZ),
// lame recolorée acier (couleurs par sommet du kit, qui teintent la trim sheet), poignée de cuir gardée. Prise : centre du cuir.
// Bouclier : Shield_Wooden (Ø 0,62 m, face vers +Z, sangle de prise derrière) × 0,9 → Ø 0,55 m ; origine au milieu de la sangle.
// métal = canal B de l'ORM du kit (metallicFactor 1) : acier de la lame, cerclage et clous ; bois et cuir à 0 dans l'ORM
const kitMat = (name, t) => ({ name, pbrMetallicRoughness: { baseColorTexture: t.color, metallicRoughnessTexture: t.orm, metallicFactor: 1 },
  ...(t.normal && { normalTexture: t.normal }), occlusionTexture: t.orm, doubleSided: true })
const ITEMS = {
  epee: { len: [0.85, 0.95], async build() {
    const props = await trim('Props'), [p] = readKit('Sword_Bronze')
    // couleurs par sommet (linéaires) : lame bronze vif → acier, bronze sombre (garde, pommeau, plat) → fer, cuir de la poignée gardé
    const map = [[0.716, srgb('#c3c8cf')], [0.462, srgb('#8a8a8c')]], col = p.geo.attributes.color
    for (let v = 0; v < col.count; v++) for (const [r, to] of map) if (Math.abs(col.getX(v) - r) < 0.01) col.setXYZ(v, ...to)
    const grip = gripCenter(p.geo, col, [0.2086, 0.0723]) // cuir : (13673, 4736) / 65535
    p.geo.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI / 2).multiply(new THREE.Matrix4().makeScale(0.8, 0.8, 0.8)).multiply(new THREE.Matrix4().makeTranslation(-grip.x, -grip.y, -grip.z)))
    return [{ geo: p.geo, mat: kitMat('MI_Trim_Props_Vertex', props) }]
  } },
  dague: { len: [0.33, 0.38], build: dagger },
  'baton-mage': { len: [1.95, 2.05], build: staff },
  arc: { len: [1.25, 1.35], build: bow },
  bouclier: { shield: true, async build() {
    const [wood, metal, props] = readKit('Shield_Wooden'), handle = new THREE.Box3()
    const v = new THREE.Vector3(), pos = props.geo.attributes.position
    for (let i = 0; i < pos.count; i++) if (Math.abs(v.fromBufferAttribute(pos, i).y) < 0.05) handle.expandByPoint(v) // milieu de la sangle
    const c = handle.getCenter(new THREE.Vector3()), M = new THREE.Matrix4().makeScale(0.9, 0.9, 0.9).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z))
    const [tw, tm, tp] = [await trim('Furniture', { orm: 128 }), await trim('Metal', { color: 256, normal: 128, orm: 64 }), await trim('Props', { color: 128, normal: 0, orm: 64 })]
    return [{ geo: wood.geo.applyMatrix4(M), mat: kitMat('MI_Trim_Furniture', tw) }, { geo: metal.geo.applyMatrix4(M), mat: kitMat('MI_Trim_Metal_Vertex', tm) },
      { geo: props.geo.applyMatrix4(M), mat: kitMat('MI_Trim_Props', tp) }]
  } },
}
// centre de la boîte des sommets d'une couleur donnée (poignée de cuir de l'épée)
function gripCenter(geo, col, c) {
  const b = new THREE.Box3(), v = new THREE.Vector3()
  for (let i = 0; i < col.count; i++) if (Math.abs(col.getX(i) - c[0]) < 0.01 && Math.abs(col.getY(i) - c[1]) < 0.01) b.expandByPoint(v.fromBufferAttribute(geo.attributes.position, i))
  assert(!b.isEmpty(), 'épée : poignée introuvable')
  return b.getCenter(v)
}

// ---------- écriture glb (glTF de base + KHR_materials_emissive_strength pour le cristal) ----------
const pad4 = n => (n + 3) & ~3
function writeGlb(id, prims) {
  const json = { asset: { version: '2.0', generator: `Arise scripts/items.mjs : ${id}` }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ name: id, mesh: 0 }],
    meshes: [{ name: id, primitives: [] }], materials: [], accessors: [], bufferViews: [] }
  const bins = []; let len = 0
  const view = (buf, target) => { const off = pad4(len); if (off > len) bins.push(Buffer.alloc(off - len)); bins.push(buf); len = off + buf.length
    return json.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: buf.length, ...(target && { target }) }) - 1 }
  const acc = (arr, type, ct, { target, minmax, normalized } = {}) => {
    const a = { bufferView: view(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), target), componentType: ct, count: arr.length / NC[type], type, ...(normalized && { normalized: true }) }
    if (minmax) { const n = NC[type]; a.min = []; a.max = []; for (let k = 0; k < n; k++) { let lo = Infinity, hi = -Infinity; for (let i = k; i < arr.length; i += n) { lo = Math.min(lo, arr[i]); hi = Math.max(hi, arr[i]) } a.min.push(lo); a.max.push(hi) } }
    return json.accessors.push(a) - 1
  }
  const imgs = new Map() // JPEG → indice de texture (dédupliquées : l'ORM sert aussi d'occlusion)
  const texRef = buf => { if (!imgs.has(buf)) { json.images ??= []; json.textures ??= []; json.samplers ??= [{ magFilter: 9729, minFilter: 9987 }]
    json.images.push({ bufferView: view(buf), mimeType: 'image/jpeg' }); imgs.set(buf, json.textures.push({ source: json.images.length - 1, sampler: 0 }) - 1) } return { index: imgs.get(buf) } }
  const mats = new Map()
  let tris = 0
  for (const { geo, mat } of prims) {
    if (!mats.has(mat)) mats.set(mat, json.materials.push(JSON.parse(JSON.stringify(mat, (k, v) => v?.jpg ? texRef(v.jpg) : v))) - 1)
    const A = geo.attributes, attributes = {
      POSITION: acc(Float32Array.from(A.position.array, v => +v.toFixed(5)), 'VEC3', 5126, { target: 34962, minmax: true }),
      NORMAL: acc(Float32Array.from(A.normal.array), 'VEC3', 5126, { target: 34962 }),
    }
    if (A.uv) attributes.TEXCOORD_0 = acc(Float32Array.from(A.uv.array), 'VEC2', 5126, { target: 34962 })
    if (A.color) { // uint8 normalisé, RGBA (alignement sur 4 octets)
      const n = A.color.count, c8 = new Uint8Array(n * 4)
      for (let v = 0; v < n; v++) { c8[v * 4] = Math.round(A.color.getX(v) * 255); c8[v * 4 + 1] = Math.round(A.color.getY(v) * 255); c8[v * 4 + 2] = Math.round(A.color.getZ(v) * 255); c8[v * 4 + 3] = 255 }
      attributes.COLOR_0 = acc(c8, 'VEC4', 5121, { target: 34962, normalized: true })
    }
    assert(A.position.count < 65536, `${id} : trop de sommets pour des indices 16 bits`)
    const I = Uint16Array.from(geo.index.array); tris += I.length / 3
    json.meshes[0].primitives.push({ attributes, indices: acc(I, 'SCALAR', 5123, { target: 34963 }), material: mats.get(mat) })
  }
  if (json.materials.some(m => m.extensions?.KHR_materials_emissive_strength)) json.extensionsUsed = ['KHR_materials_emissive_strength']
  const bin = Buffer.concat([...bins, Buffer.alloc(pad4(len) - len)])
  json.buffers = [{ byteLength: bin.length }]
  const js = Buffer.from(JSON.stringify(json)), jsP = Buffer.concat([js, Buffer.alloc(pad4(js.length) - js.length, 0x20)])
  const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + jsP.length + 8 + bin.length, 8)
  const ch = (l, type) => { const c = Buffer.alloc(8); c.writeUInt32LE(l, 0); c.writeUInt32LE(type, 4); return c }
  return { glb: Buffer.concat([head, ch(jsP.length, 0x4e4f534a), jsP, ch(bin.length, 0x004e4942), bin]), tris }
}

// ---------- contrôles (three GLTFLoader dans Node, images retirées) ----------
async function load(buf) {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
  const l = buf.readUInt32LE(12), json = JSON.parse(buf.subarray(20, 20 + l).toString())
  for (const m of json.materials) { delete m.pbrMetallicRoughness.baseColorTexture; delete m.pbrMetallicRoughness.metallicRoughnessTexture; delete m.normalTexture; delete m.occlusionTexture }
  delete json.images; delete json.textures; delete json.samplers
  const js = Buffer.from(JSON.stringify(json)), jsP = Buffer.concat([js, Buffer.alloc(pad4(js.length) - js.length, 0x20)]), bin = buf.subarray(20 + l)
  const head = Buffer.alloc(20); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + jsP.length + bin.length, 8); head.writeUInt32LE(jsP.length, 12); head.writeUInt32LE(0x4e4f534a, 16)
  const all = Buffer.concat([head, jsP, bin])
  return new GLTFLoader().parseAsync(all.buffer.slice(all.byteOffset, all.byteOffset + all.length), '')
}
// coupe de l'objet par le plan y = 0 (intersection des arêtes) à moins de 6 cm de l'axe Y (la corde de l'arc est ignorée) : boîte dans le plan XZ
function sliceY0(root) {
  const b = new THREE.Box3(), a = new THREE.Vector3(), c = new THREE.Vector3(), p = new THREE.Vector3()
  root.traverse(o => { if (!o.isMesh) return
    const pos = o.geometry.attributes.position, idx = o.geometry.index.array
    for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) {
      a.fromBufferAttribute(pos, idx[t + e]); c.fromBufferAttribute(pos, idx[t + (e + 1) % 3])
      if ((a.y <= 0) !== (c.y <= 0) && Math.hypot(p.lerpVectors(a, c, a.y / (a.y - c.y)).x, p.z) < 0.06) b.expandByPoint(p)
    } })
  return b
}
async function check(id, item, glb) {
  const g = await load(glb), f = n => +n.toFixed(3)
  assert.equal(g.scene.children.length, 1, `${id} : un seul nœud racine attendu`)
  const root = g.scene.children[0]
  assert(root.name === id && !g.animations.length && !g.cameras.length, `${id} : nœud racine « ${root.name} », clips ou caméras`)
  g.scene.traverse(o => assert(!o.isLight, `${id} : lumière`))
  assert(glb.length <= 150 * 1024, `${id} : ${glb.length} octets > 150 Ko`)
  const box = new THREE.Box3().setFromObject(g.scene), size = box.getSize(new THREE.Vector3()), cut = sliceY0(g.scene), cs = cut.getSize(new THREE.Vector3()), cc = cut.getCenter(new THREE.Vector3())
  assert(box.containsPoint(new THREE.Vector3()), `${id} : origine hors de l'objet`)
  if (item.shield) { // Ø 0,55 m ± 2 cm, face vers +Z (devant la sangle), sangle autour de l'origine
    assert(Math.abs(size.x - 0.55) < 0.02 && Math.abs(size.y - 0.55) < 0.02 && box.max.z > 0.12 && box.min.z > -0.01, `${id} : boîte ${JSON.stringify(box)}`)
  } else { // long le long de +Y (pointe vers +Y), mince en X ; la coupe à y = 0 est une prise (≤ 5 cm, centrée à 5 mm près)
    assert(size.y >= item.len[0] && size.y <= item.len[1] && size.x < 0.12 && box.max.y >= -box.min.y, `${id} : boîte ${JSON.stringify(box)}`)
    assert(Math.max(cs.x, cs.z) < 0.05 && Math.abs(cc.x) < 0.005 && Math.abs(cc.z) < 0.005, `${id} : prise à y = 0 : ${JSON.stringify(cut)}`)
  }
  return { min: box.min.toArray().map(f), max: box.max.toArray().map(f), taille: size.toArray().map(f), prise: [f(cs.x), f(cs.z)] }
}

// ---------- main ----------
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true })
for (const [id, item] of Object.entries(ITEMS)) {
  const { glb, tris } = writeGlb(id, await item.build())
  writeFileSync(join(OUT, `${id}.glb`), glb)
  const r = await check(id, item, glb)
  console.log(`${id}.glb ${(glb.length / 1024).toFixed(1)} Ko : ${tris} triangles, taille ${r.taille.join(' × ')} m (X × Y × Z), boîte ${r.min} → ${r.max}, prise à y = 0 : ${r.prise.join(' × ')} m (X × Z)`)
}
copyFileSync(join(KIT, 'License_Standard.txt'), join(OUT, 'License-Quaternius-Fantasy-Props-MegaKit.txt'))
