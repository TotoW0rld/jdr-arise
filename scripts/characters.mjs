// Construit public/characters/ (personnages 3D animés) depuis trois packs CC0 de Quaternius (version Standard) :
// Universal Animation Library (clips), Universal Base Characters (tête, yeux, sourcils, cheveux), Modular Character Outfits - Fantasy (tenues).
// Usage : node scripts/characters.mjs <dossier Q (contient anim/, base/, outfits/)> <dossier où `sharp` est installé> [--shot <dossier>]
// sharp n'est pas une dépendance du projet : `npm i sharp --prefix <dossier>` hors du dépôt. Voir docs/donnees.md, « Personnages animés ».
// Contrat : 1 unité = 1 m, taille réelle (≈ 1,8 m), pieds à y = 0, regard vers +Z, aucun clip dans les personnages.
// Chaque personnage = UN maillage skinné (une primitive par matériau) lié à UN squelette de 65 os aux noms de la UAL
// (root, pelvis, spine_01…, hand_r, hand_l…), sans animation. anims.glb = les clips seuls (nœuds des os, sans maillage ni texture),
// rotations seulement + translation du bassin : chaque personnage garde ses longueurs d'os (pas celles du mannequin des clips).
// --shot <dossier> : rendu de contrôle dans Chrome headless (scripts/characters.html), images PNG écrites dans <dossier>.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync, rmSync, statSync } from 'node:fs'
import { join, resolve, dirname, extname } from 'node:path'
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import * as THREE from 'three'

const args = process.argv.slice(2), shotAt = args.indexOf('--shot'), SHOT = shotAt >= 0 ? resolve(args.splice(shotAt, 2)[1]) : null
const [Q, TOOLS] = args
assert(Q && existsSync(join(Q, 'anim')) && TOOLS, 'usage : node scripts/characters.mjs <dossier Q> <dossier avec node_modules/sharp> [--shot <dossier>]')
const sharp = createRequire(join(resolve(TOOLS), 'x.js'))('sharp')
const ROOT = new URL('..', import.meta.url).pathname, OUT = join(ROOT, 'public/characters')
const ANIM = join(Q, 'anim/Universal Animation Library[Standard]'), BASE = join(Q, 'base/Universal Base Characters[Standard]')
const FIT = join(Q, 'outfits/Modular Character Outfits - Fantasy[Standard]')
const BODY = join(BASE, 'Base Characters/Godot - UE'), HAIR = join(BASE, 'Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)')
const PARTS = join(FIT, 'Exports/glTF (Godot-Unreal)/Modular Parts')

// ---------- lecture glTF / glb ----------
const CT = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }
const GET = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }
const NC = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }
const files = new Map()
function open(path) {
  if (files.has(path)) return files.get(path)
  let json, bin
  if (path.endsWith('.glb')) {
    const b = readFileSync(path), l = b.readUInt32LE(12)
    json = JSON.parse(b.subarray(20, 20 + l).toString()); bin = b.subarray(28 + l)
  } else { json = JSON.parse(readFileSync(path, 'utf8')); bin = readFileSync(join(dirname(path), json.buffers[0].uri)) }
  assert(json.buffers.length === 1 && json.skins?.length === 1, `${path} : un buffer et un squelette attendus`)
  const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength)
  // valeurs d'un accesseur (pas d'accesseur clairsemé), en nombres ; les entiers normalisés ramenés dans [0, 1] ou [-1, 1]
  const read = i => {
    const a = json.accessors[i], bv = json.bufferViews[a.bufferView], n = NC[a.type], sz = CT[a.componentType].BYTES_PER_ELEMENT
    assert(!a.sparse, `${path} : accesseur clairsemé`)
    const stride = bv.byteStride || n * sz, base = (bv.byteOffset ?? 0) + (a.byteOffset ?? 0), get = GET[a.componentType]
    const out = a.componentType === 5126 || a.normalized ? new Float32Array(a.count * n) : new CT[a.componentType](a.count * n)
    const div = a.normalized ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType] : 1
    for (let v = 0; v < a.count; v++) for (let k = 0; k < n; k++) out[v * n + k] = dv[get](base + v * stride + k * sz, true) / div
    return out
  }
  const f = { path, json, read }
  files.set(path, f)
  return f
}

// squelette d'un fichier : os dans l'ordre de la peau, TRS locaux, parents (par nom), matrices monde (repère de l'Armature)
function skeleton(f) {
  const { json } = f, joints = json.skins[0].joints, names = joints.map(i => json.nodes[i].name)
  const parent = new Map(); json.nodes.forEach((n, i) => n.children?.forEach(c => parent.set(c, i)))
  const local = i => new THREE.Matrix4().compose(new THREE.Vector3(...(json.nodes[i].translation ?? [0, 0, 0])),
    new THREE.Quaternion(...(json.nodes[i].rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(json.nodes[i].scale ?? [1, 1, 1])))
  const world = i => joints.includes(parent.get(i)) ? world(parent.get(i)).multiply(local(i)) : local(i) // root : parent = Armature (sans transformation)
  const armature = parent.get(joints[names.indexOf('root')])
  assert(!json.nodes[armature].translation && !json.nodes[armature].rotation && !json.nodes[armature].scale, `${f.path} : Armature transformée`)
  return { names, nodes: joints.map(i => json.nodes[i]), parent: joints.map(i => names.indexOf(json.nodes[parent.get(i)]?.name)), world: joints.map(world) }
}

// ---------- recettes ----------
// Sexe = fichier de corps de base (tête, yeux, sourcils, squelette de référence) ; tenue = pièces du pack de tenues du même sexe.
// Les tenues ne prennent que la tête du corps de base (Readme du pack : le corps entier traverserait les vêtements).
const srgb = (r, g, b) => [r, g, b].map(c => { c /= 255; return +(c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4).toFixed(4) }).concat(1)
const SEX = { h: 'Superhero_Male_FullBody', f: 'Superhero_Female_FullBody' }
const CHARS = {
  // Magicien : rôdeuse à capuche (Head_Hood), sans épaulière, tenue bleu nuit / anthracite à liseré cyan lumineux (texture Mage).
  mage: { sex: 'f', outfit: 'Mage', parts: ['Female_Ranger_Body', 'Female_Ranger_Arms', 'Female_Ranger_Legs', 'Female_Ranger_Feet', 'Female_Ranger_Head_Hood'],
    hair: 'Hair_Long', hairColor: srgb(24, 26, 34) },
  'rodeur-h': { sex: 'h', outfit: 'Ranger', parts: ['Male_Ranger_Body', 'Male_Ranger_Arms', 'Male_Ranger_Legs', 'Male_Ranger_Feet_Boots', 'Male_Ranger_Acc_Pauldron'],
    hair: 'Hair_SimpleParted', hairColor: srgb(92, 62, 38) },
  'rodeur-f': { sex: 'f', outfit: 'Ranger', parts: ['Female_Ranger_Body', 'Female_Ranger_Arms', 'Female_Ranger_Legs', 'Female_Ranger_Feet', 'Female_Ranger_Head_Hood', 'Female_Ranger_Acc_Pauldrons'],
    hair: 'Hair_Long', hairColor: srgb(70, 44, 26) },
  'paysan-h': { sex: 'h', outfit: 'Peasant', parts: ['Male_Peasant_Body', 'Male_Peasant_Arms', 'Male_Peasant_Legs', 'Male_Peasant_Feet'],
    hair: 'Hair_Buzzed', hairColor: srgb(58, 40, 26), beard: true },
  'paysan-f': { sex: 'f', outfit: 'Peasant', parts: ['Female_Peasant_Body', 'Female_Peasant_Arms', 'Female_Peasant_Legs', 'Female_Peasant_Feet'],
    hair: 'Hair_Buns', hairColor: srgb(120, 64, 30) },
}
// Matériaux du pack → clé de matériau de sortie (un appel de dessin par clé)
const MATKEY = { MI_Ranger: 'outfit', MI_Peasant: 'outfit', MI_Regular_Male: 'skin', MI_Regular_Female: 'skin', MI_Superhero_Male: 'skin', MI_Superhero_Female: 'skin',
  MI_Eyes: 'eyes', MI_Hair_1: 'hair1', MI_Hair_2: 'hair2' }

// ---------- textures ----------
// shortcut: ni carte de normales ni rugosité de la peau (relief peint dans la couleur du pack), ajouter les normales en 512 si la vue rapprochée paraît plate
// Corps en 1024 (vue rapprochée prévue), ORM (occlusion, rugosité, métal) en 512, cheveux 512, yeux 256 (taille du pack). JPEG (aucun alpha utile).
const TEX = {
  Ranger: { src: join(PARTS, 'T_Ranger_BaseColor.png'), size: 1024 }, Ranger_ORM: { src: join(PARTS, 'T_Ranger_ORM.png'), size: 512 },
  Peasant: { src: join(PARTS, 'T_Peasant_BaseColor.png'), size: 1024 }, Peasant_ORM: { src: join(PARTS, 'T_Peasant_ORM.png'), size: 512 },
  Mage: { src: join(PARTS, 'T_Ranger_BaseColor.png'), size: 1024, mage: true }, Mage_Emissive: { png: true },
  Skin_Male: { src: join(PARTS, 'T_Regular_Male_Dark_BaseColor.png'), size: 1024 }, Skin_Female: { src: join(PARTS, 'T_Regular_Female_Dark_BaseColor.png'), size: 1024 },
  Hair_1: { src: join(HAIR, 'T_Hair_1_BaseColor.png'), size: 512 }, Hair_2: { src: join(HAIR, 'T_Hair_2_BaseColor.png'), size: 512 },
  Eye: { src: join(BODY, 'T_Eye_Brown.png'), size: 256 },
}
const texUri = name => `textures/${name}.${TEX[name].png ? 'png' : 'jpg'}`
const LISERE = [0x4c, 0xc9, 0xf0] // cyan du liseré du magicien
// Magicien : le vert du tissu devient bleu nuit, le cuir brun anthracite, le métal reste ; liseré = bord (3 px) des zones de tissu,
// en cyan dans la couleur ET dans la texture émissive (seul le liseré s'allume).
async function mageTextures() {
  const { data, info } = await sharp(TEX.Mage.src).resize(1024, 1024).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const W = info.width, N = W * W, cloth = new Uint8Array(N)
  for (let p = 0; p < N; p++) {
    const r = data[p * 3], g = data[p * 3 + 1], b = data[p * 3 + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx ? (mx - mn) / mx : 0
    const y = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
    let out
    if (sat > 0.2 && g >= r && g > b) { cloth[p] = 1; out = [0.30, 0.38, 0.78].map(c => c * y * 1.05) } // tissu vert → bleu nuit
    else if (sat > 0.2 && r > b) out = [0.62, 0.64, 0.70].map(c => c * y * 0.75) // cuir brun → anthracite
    else out = [y * 0.95, y, y * 1.08] // métal, blancs : gris froid
    for (let k = 0; k < 3; k++) data[p * 3 + k] = Math.min(255, Math.round(out[k] * 255))
  }
  // bord du tissu : pixel de tissu à 3 px ou moins d'un pixel hors tissu
  const emi = Buffer.alloc(N * 3), R = 3
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    if (!cloth[y * W + x]) continue
    let edge = false
    for (let dy = -R; dy <= R && !edge; dy++) for (let dx = -R; dx <= R && !edge; dx++) {
      const xx = x + dx, yy = y + dy
      if (dx * dx + dy * dy <= R * R && xx >= 0 && yy >= 0 && xx < W && yy < W && !cloth[yy * W + xx]) edge = true
    }
    if (edge) for (let k = 0; k < 3; k++) { emi[(y * W + x) * 3 + k] = LISERE[k]; data[(y * W + x) * 3 + k] = LISERE[k] }
  }
  const raw = { raw: { width: W, height: W, channels: 3 } }
  await sharp(data, raw).jpeg({ quality: 85, mozjpeg: true }).toFile(join(OUT, texUri('Mage')))
  await sharp(emi, raw).png({ palette: true, colours: 4, compressionLevel: 9, effort: 10 }).toFile(join(OUT, texUri('Mage_Emissive')))
}
async function writeTextures(used) {
  mkdirSync(join(OUT, 'textures'), { recursive: true })
  for (const name of [...used].sort()) {
    const t = TEX[name]
    if (t.png) continue
    if (t.mage) { await mageTextures(); continue }
    await sharp(t.src).resize(t.size, t.size).removeAlpha().jpeg({ quality: /ORM/.test(name) ? 90 : 85, mozjpeg: true }).toFile(join(OUT, texUri(name)))
  }
}

// ---------- écriture glb ----------
const pad4 = n => (n + 3) & ~3
const CTOF = new Map([[Float32Array, 5126], [Uint16Array, 5123], [Uint32Array, 5125], [Uint8Array, 5121], [Int16Array, 5122]])
function builder(generator, oneView = false) { // oneView : toutes les données dans une seule vue (clips : ~600 accesseurs, JSON plus court)
  const json = { asset: { version: '2.0', generator }, scene: 0, scenes: [{ nodes: [] }], nodes: [], accessors: [], bufferViews: [], buffers: [] }
  const bins = []; let len = 0
  const dedupe = new Map()
  // accesseur sur un tableau typé ; minmax pour POSITION et les temps de clip ; normalized pour les quaternions en int16
  const accessor = (arr, type, { target, minmax, normalized } = {}) => {
    const buf = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength), key = `${type}${normalized}${target}` + buf.toString('base64')
    if (dedupe.has(key)) return dedupe.get(key)
    const off = pad4(len); if (off > len) bins.push(Buffer.alloc(off - len)); bins.push(buf); len = off + buf.length
    if (oneView && !json.bufferViews.length) json.bufferViews.push({ buffer: 0, byteOffset: 0, byteLength: 0 })
    if (oneView) json.bufferViews[0].byteLength = len
    const n = NC[type], a = { bufferView: oneView ? 0 : json.bufferViews.push({ buffer: 0, byteOffset: off, byteLength: buf.length, ...(target && { target }) }) - 1,
      ...(oneView && off && { byteOffset: off }), componentType: CTOF.get(arr.constructor), count: arr.length / n, type, ...(normalized && { normalized: true }) }
    if (minmax) { a.min = []; a.max = []; for (let k = 0; k < n; k++) { let lo = Infinity, hi = -Infinity; for (let i = k; i < arr.length; i += n) { lo = Math.min(lo, arr[i]); hi = Math.max(hi, arr[i]) } a.min.push(lo); a.max.push(hi) } }
    const i = json.accessors.push(a) - 1
    dedupe.set(key, i)
    return i
  }
  const glb = () => {
    const bin = Buffer.concat([...bins, Buffer.alloc(pad4(len) - len)])
    json.buffers = [{ byteLength: bin.length }]
    const js = Buffer.from(JSON.stringify(json)), jsP = Buffer.concat([js, Buffer.alloc(pad4(js.length) - js.length, 0x20)])
    const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + jsP.length + 8 + bin.length, 8)
    const ch = (l, type) => { const c = Buffer.alloc(8); c.writeUInt32LE(l, 0); c.writeUInt32LE(type, 4); return c }
    return Buffer.concat([head, ch(jsP.length, 0x4e4f534a), jsP, ch(bin.length, 0x004e4942), bin])
  }
  return { json, accessor, glb }
}
const r5 = v => +v.toFixed(5)
// nœuds des os (ordre de la peau) sous un nœud Armature ; retourne l'indice de l'Armature
function addSkeleton(b, sk, extraChildren = [], k = 1) {
  sk.nodes.forEach((n, i) => {
    const node = { name: n.name }
    if (n.translation) node.translation = n.translation.map(v => r5(v * k))
    if (n.rotation) node.rotation = n.rotation.map(r5)
    if (n.scale && n.scale.some(s => Math.abs(s - 1) > 1e-4)) node.scale = n.scale.map(r5)
    const kids = sk.parent.flatMap((p, c) => p === i ? [c] : [])
    if (kids.length) node.children = kids
    b.json.nodes.push(node)
  })
  const arm = b.json.nodes.push({ name: 'Armature', children: [sk.names.indexOf('root'), ...extraChildren] }) - 1
  b.json.scenes[0].nodes.push(arm)
  return arm
}

// ---------- personnages ----------
// Chaque pièce est « cuite » dans la pose de repos de son fichier (somme pondérée des os), puis liée au squelette de référence
// (corps de base du même sexe) avec des matrices de liaison recalculées : une pièce dont le squelette diffère de quelques mm
// (mains des tenues : 4 mm) reste exactement où elle était, sans déformation au repos.
const HEAD_BONES = ['Head', 'neck_01'] // tête du corps de base : triangles dont les 3 sommets sont liés à ≥ 50 % à ces os
function bake(f, prim, refNames, keepTri) {
  const sk = skeleton(f), ibm = f.read(f.json.skins[0].inverseBindMatrices), m = sk.world.map((w, j) => w.clone().multiply(new THREE.Matrix4().fromArray(ibm, j * 16)))
  const A = prim.attributes, pos = f.read(A.POSITION), nor = f.read(A.NORMAL), uv = f.read(A.TEXCOORD_0), idx = f.read(prim.indices)
  // influences : 4 ou 8 par sommet (JOINTS_1 dans certaines pièces) ; toutes servent à la cuisson, les 4 plus fortes sont gardées
  const NI = A.JOINTS_1 !== undefined ? 8 : 4, jo = new Uint16Array(pos.length / 3 * NI), we = new Float32Array(pos.length / 3 * NI)
  for (let s = 0; s < NI / 4; s++) {
    const j = f.read(A[`JOINTS_${s}`]), w = f.read(A[`WEIGHTS_${s}`])
    for (let v = 0; v < pos.length / 3; v++) for (let k = 0; k < 4; k++) { jo[v * NI + s * 4 + k] = j[v * 4 + k]; we[v * NI + s * 4 + k] = w[v * 4 + k] }
  }
  const remap = sk.names.map(n => { const i = refNames.indexOf(n); assert(i >= 0, `${f.path} : os ${n} absent du squelette de référence`); return i })
  // triangles gardés puis sommets compactés
  const tris = []
  for (let t = 0; t < idx.length; t += 3) if (!keepTri || keepTri([idx[t], idx[t + 1], idx[t + 2]], jo, we, NI, sk.names)) tris.push(idx[t], idx[t + 1], idx[t + 2])
  const newIdx = new Map(), order = []
  for (const v of tris) if (!newIdx.has(v)) { newIdx.set(v, order.length); order.push(v) }
  const n = order.length, P = new Float32Array(n * 3), Nn = new Float32Array(n * 3), U = new Float32Array(n * 2), J = new Uint8Array(n * 4), Wt = new Float32Array(n * 4)
  const p = new THREE.Vector3(), q = new THREE.Vector3(), acc = new THREE.Vector3(), accN = new THREE.Vector3(), nm = new THREE.Matrix3()
  order.forEach((v, o) => {
    acc.set(0, 0, 0); accN.set(0, 0, 0)
    const inf = [...Array(NI).keys()].map(k => [jo[v * NI + k], we[v * NI + k]]).filter(([, w]) => w > 0).sort((a, b) => b[1] - a[1])
    const wsum = inf.reduce((t, [, w]) => t + w, 0)
    for (const [j, w] of inf) {
      acc.addScaledVector(p.fromArray(pos, v * 3).applyMatrix4(m[j]), w / wsum)
      accN.addScaledVector(q.fromArray(nor, v * 3).applyMatrix3(nm.getNormalMatrix(m[j])), w / wsum)
    }
    const top = inf.slice(0, 4), tsum = top.reduce((t, [, w]) => t + w, 0)
    top.forEach(([j, w], k) => { J[o * 4 + k] = remap[j]; Wt[o * 4 + k] = w / tsum })
    acc.toArray(P, o * 3); accN.normalize().toArray(Nn, o * 3); U[o * 2] = uv[v * 2]; U[o * 2 + 1] = uv[v * 2 + 1]
  })
  return { P, N: Nn, U, J, W: Wt, I: tris.map(v => newIdx.get(v)) }
}
const headOnly = (vs, jo, we, NI, names) => vs.every(v => { let s = 0; for (let k = 0; k < NI; k++) if (HEAD_BONES.includes(names[jo[v * NI + k]])) s += we[v * NI + k]; return s >= 0.5 })

const UAL = join(ANIM, 'Unreal-Godot/UAL1_Standard.glb')
const legLength = sk => ['calf_l', 'foot_l'].reduce((t, n) => t + new THREE.Vector3(...sk.nodes[sk.names.indexOf(n)].translation).length(), 0)
// shortcut: 19 000 à 35 000 triangles par personnage (bottes du rôdeur : 9 000), sans niveau de détail, décimer ou retirer bottes/brassards si les i/s baissent avec beaucoup de pions
function buildCharacter(id, c) {
  const bodyF = open(join(BODY, `${SEX[c.sex]}.gltf`)), ref = skeleton(bodyF)
  // shortcut: pieds à ±2 cm du sol à l'arrêt, jusqu'à +3 cm accroupi ou en marche (os des jambes pas exactement proportionnels au mannequin), caler les pieds en code (IK ou décalage par clip) si ça se voit de près
  // Échelle K : jambes ramenées à la longueur de celles du mannequin des clips. La translation du bassin des clips est absolue :
  // avec des jambes 5 % plus longues, les pieds s'enfonçaient de 4 à 5 cm à l'arrêt. Os (translations) et sommets × K.
  const K = legLength(skeleton(open(UAL))) / legLength(ref)
  const groups = new Map() // clé de matériau → morceaux cuits
  const add = (f, filter) => {
    for (const node of f.json.nodes) {
      if (node.mesh === undefined) continue
      for (const prim of f.json.meshes[node.mesh].primitives) {
        const mname = f.json.materials[prim.material].name, key = MATKEY[mname]
        assert(key, `${f.path} : matériau ${mname} inconnu`)
        const keep = filter?.(node, mname)
        if (keep === false) continue
        if (!groups.has(key)) groups.set(key, [])
        groups.get(key).push(bake(f, prim, ref.names, keep === 'head' ? headOnly : null))
      }
    }
  }
  // corps de base : tête seule (le reste est sous la tenue), yeux, sourcils
  add(bodyF, (node, m) => /^MI_Superhero/.test(m) ? 'head' : true)
  for (const part of c.parts) add(open(join(PARTS, `${part}.gltf`)))
  add(open(join(HAIR, `${c.hair}.gltf`)))
  if (c.beard) add(open(join(HAIR, 'Hair_Beard.gltf')))

  const b = builder(`Arise scripts/characters.mjs (Quaternius UBC + Modular Outfits Fantasy, CC0) : ${id}`)
  // nœuds : os 0–64, Armature (65, racine de la scène), maillage (66) enfant de l'Armature
  addSkeleton(b, ref, [ref.names.length + 1], K)
  b.json.nodes.push({ name: id, mesh: 0, skin: 0 })
  // matrices de liaison = inverses des matrices monde du squelette de référence
  const ibm = new Float32Array(ref.names.length * 16)
  const S = new THREE.Matrix4().makeScale(K, K, K), Si = new THREE.Matrix4().makeScale(1 / K, 1 / K, 1 / K)
  ref.world.forEach((w, j) => S.clone().multiply(w).multiply(Si).invert().toArray(ibm, j * 16))
  b.json.skins = [{ name: 'Armature', joints: ref.names.map((_, i) => i), inverseBindMatrices: b.accessor(ibm, 'MAT4') }]
  // matériaux
  const imgs = [], used = new Set()
  b.json.samplers = [{ magFilter: 9729, minFilter: 9987 }]; b.json.images = []; b.json.textures = []
  const tex = name => { used.add(name); let i = imgs.indexOf(name); if (i < 0) { i = imgs.push(name) - 1; b.json.images.push({ uri: texUri(name) }); b.json.textures.push({ source: i, sampler: 0 }) } return { index: i } }
  const outfitTex = c.outfit, orm = c.outfit === 'Peasant' ? 'Peasant_ORM' : 'Ranger_ORM'
  const MAT = {
    outfit: () => ({ name: c.outfit, pbrMetallicRoughness: { baseColorTexture: tex(outfitTex), metallicRoughnessTexture: tex(orm) }, occlusionTexture: tex(orm),
      ...(c.outfit === 'Mage' && { emissiveTexture: tex('Mage_Emissive'), emissiveFactor: [1, 1, 1] }), doubleSided: true }),
    skin: () => ({ name: 'Peau', pbrMetallicRoughness: { baseColorTexture: tex(c.sex === 'h' ? 'Skin_Male' : 'Skin_Female'), metallicFactor: 0, roughnessFactor: 0.6 } }),
    eyes: () => ({ name: 'Yeux', pbrMetallicRoughness: { baseColorTexture: tex('Eye'), metallicFactor: 0, roughnessFactor: 0.35 } }),
    hair1: () => ({ name: 'Cheveux_1', pbrMetallicRoughness: { baseColorTexture: tex('Hair_1'), baseColorFactor: c.hairColor, metallicFactor: 0, roughnessFactor: 0.8 }, doubleSided: true }),
    hair2: () => ({ name: 'Cheveux_2', pbrMetallicRoughness: { baseColorTexture: tex('Hair_2'), baseColorFactor: c.hairColor, metallicFactor: 0, roughnessFactor: 0.75 }, doubleSided: true }),
  }
  b.json.materials = []
  let tris = 0
  const prims = [...groups].sort(([a], [b2]) => a.localeCompare(b2)).map(([key, parts]) => {
    const cat = (k, T) => { const out = new T(parts.reduce((s, p) => s + p[k].length, 0)); let o = 0; for (const p of parts) { out.set(p[k], o); o += p[k].length } return out }
    let base = 0; const I = []
    for (const p of parts) { for (const v of p.I) I.push(v + base); base += p.P.length / 3 }
    const P = cat('P', Float32Array).map(v => v * K), U = cat('U', Float32Array), Wf = cat('W', Float32Array)
    // compression du glTF de base (sans extension) : UV en uint16 normalisé si tous dans [0, 1], poids en uint8 normalisé (somme 255)
    const uvIn01 = U.every(v => v >= 0 && v <= 1), W8 = new Uint8Array(Wf.length)
    for (let v = 0; v < Wf.length; v += 4) {
      let sum = 0, big = v
      for (let k = v; k < v + 4; k++) { W8[k] = Math.round(Wf[k] * 255); sum += W8[k]; if (Wf[k] > Wf[big]) big = k }
      W8[big] += 255 - sum
    }
    tris += I.length / 3
    return { attributes: { POSITION: b.accessor(P, 'VEC3', { target: 34962, minmax: true }), NORMAL: b.accessor(cat('N', Float32Array), 'VEC3', { target: 34962 }),
      TEXCOORD_0: uvIn01 ? b.accessor(Uint16Array.from(U, v => Math.round(v * 65535)), 'VEC2', { target: 34962, normalized: true }) : b.accessor(U, 'VEC2', { target: 34962 }),
      JOINTS_0: b.accessor(cat('J', Uint8Array), 'VEC4', { target: 34962 }), WEIGHTS_0: b.accessor(W8, 'VEC4', { target: 34962, normalized: true }) },
      indices: b.accessor(base < 65536 ? Uint16Array.from(I) : Uint32Array.from(I), 'SCALAR', { target: 34963 }), material: b.json.materials.push(MAT[key]()) - 1 }
  })
  b.json.meshes = [{ name: id, primitives: prims }]
  return { glb: b.glb(), json: b.json, tris, used, K }
}

// ---------- clips ----------
// Gardés : déplacement, accroupi, sort (entrée, attente, tir), attaques (épée, poing), coups reçus, mort, interaction. Pistes : rotations de tous les os (int16 normalisé),
// translation du bassin seulement (hauteur, balancement, chute) ; échelles (toutes à 1) et translations des autres os retirées :
// le personnage garde ses longueurs d'os. Clés interpolables retirées (écart ≤ 0,1° ou 1 mm), piste constante = 1 clé.
const CLIPS = ['Idle_Loop', 'Walk_Loop', 'Jog_Fwd_Loop', 'Sprint_Loop', 'Crouch_Idle_Loop', 'Crouch_Fwd_Loop',
  'Spell_Simple_Enter', 'Spell_Simple_Idle_Loop', 'Spell_Simple_Shoot', 'Sword_Attack', 'Punch_Cross',
  'Hit_Chest', 'Hit_Head', 'Death01', 'Interact']
const EPS_ROT = 0.002, EPS_POS = 0.001
function reduce(times, vals, n, rot) {
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion()
  const dist = (v, i) => rot ? 2 * Math.acos(Math.min(1, Math.abs(qa.fromArray(v).dot(qb.fromArray(vals, i * 4))))) // angle (rad) ou écart (m)
    : Math.max(...[0, 1, 2].map(k => Math.abs(v[k] - vals[i * 3 + k])))
  const lerp = (a, b, i) => { // valeur interpolée en i entre les clés a et b
    const t = (times[i] - times[a]) / (times[b] - times[a])
    if (rot) return qa.fromArray(vals, a * 4).slerp(qb.fromArray(vals, b * 4), t).toArray()
    return [0, 1, 2].map(k => vals[a * 3 + k] + (vals[b * 3 + k] - vals[a * 3 + k]) * t)
  }
  const eps = rot ? EPS_ROT : EPS_POS, last = times.length - 1
  if ([...times.keys()].every(i => dist(vals.slice(0, n), i) <= eps)) return [0] // constante : une clé
  const keep = [0]
  let a = 0
  for (let b = 2; b <= last; b++) {
    for (let i = a + 1; i < b; i++) if (dist(lerp(a, b, i), i) > eps) { a = b - 1; keep.push(a); break }
  }
  keep.push(last)
  return keep
}
function buildAnims() {
  const f = open(UAL), sk = skeleton(f), { json } = f
  const b = builder('Arise scripts/characters.mjs (Quaternius Universal Animation Library, CC0) : clips seuls', true)
  addSkeleton(b, sk)
  const nodeOf = i => sk.names.indexOf(json.nodes[i].name)
  const names = json.animations.map(a => a.name)
  for (const c of CLIPS) assert(names.includes(c), `clip ${c} absent (présents : ${names.join(', ')})`)
  let keys = 0, keysIn = 0
  b.json.animations = CLIPS.map(name => {
    const a = json.animations.find(x => x.name === name), channels = [], samplers = []
    for (const ch of a.channels) {
      const s = a.samplers[ch.sampler], path = ch.target.path, bone = json.nodes[ch.target.node].name
      assert((s.interpolation ?? 'LINEAR') === 'LINEAR', `${name} : interpolation ${s.interpolation}`)
      const times = f.read(s.input), vals = f.read(s.output), n = path === 'rotation' ? 4 : 3
      if (path === 'scale') { assert(vals.every(v => Math.abs(v - 1) < 1e-3), `${name} ${bone} : échelle animée`); continue }
      if (path === 'translation' && bone !== 'pelvis') continue
      keysIn += times.length
      const keep = reduce(times, vals, n, path === 'rotation')
      keys += keep.length
      const T = Float32Array.from(keep, k => times[k])
      let V
      if (path === 'rotation') {
        V = new Int16Array(keep.length * 4)
        keep.forEach((k, i) => { const q = new THREE.Quaternion().fromArray(vals, k * 4).normalize(); q.toArray().forEach((v, c) => { V[i * 4 + c] = Math.round(v * 32767) }) })
      } else V = Float32Array.from(keep.flatMap(k => [...vals.subarray(k * 3, k * 3 + 3)]))
      const si = samplers.push({ input: b.accessor(T, 'SCALAR', { minmax: true }), output: b.accessor(V, path === 'rotation' ? 'VEC4' : 'VEC3', { normalized: path === 'rotation' }) }) - 1
      channels.push({ sampler: si, target: { node: nodeOf(ch.target.node), path } })
    }
    return { name, channels, samplers }
  })
  return { glb: b.glb(), json: b.json, keys, keysIn, sk }
}

// ---------- vérification (three, dans Node) ----------
// Charge chaque .glb produit avec GLTFLoader (textures retirées : pas d'image dans Node) et vérifie le contrat.
async function loadGlb(buf) {
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
  const l = buf.readUInt32LE(12), json = JSON.parse(buf.subarray(20, 20 + l).toString())
  delete json.images; delete json.textures; delete json.samplers
  for (const m of json.materials ?? []) { delete m.pbrMetallicRoughness?.baseColorTexture; delete m.pbrMetallicRoughness?.metallicRoughnessTexture; delete m.occlusionTexture; delete m.emissiveTexture }
  const js = Buffer.from(JSON.stringify(json)), jsP = Buffer.concat([js, Buffer.alloc(pad4(js.length) - js.length, 0x20)]), bin = buf.subarray(20 + l)
  const head = Buffer.alloc(20); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + jsP.length + bin.length, 8); head.writeUInt32LE(jsP.length, 12); head.writeUInt32LE(0x4e4f534a, 16)
  const all = Buffer.concat([head, jsP, bin])
  return new GLTFLoader().parseAsync(all.buffer.slice(all.byteOffset, all.byteOffset + all.length), '')
}
function skinnedMinY(scene) { // y minimal des sommets skinnés (pose courante)
  scene.updateMatrixWorld(true)
  let y = Infinity; const v = new THREE.Vector3()
  scene.traverse(o => { if (!o.isSkinnedMesh) return; o.skeleton.update(); const n = o.geometry.attributes.position.count
    for (let i = 0; i < n; i += 3) { o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld); y = Math.min(y, v.y) } })
  return y
}
async function check(anims, chars) {
  const A = await loadGlb(anims)
  assert(A.animations.length === CLIPS.length && !A.scene.getObjectByProperty('isMesh', true), 'anims.glb : clips sans maillage attendus')
  const report = {}
  for (const [id, buf] of chars) {
    const g = await loadGlb(buf)
    assert.equal(g.animations.length, 0, `${id} : clip dans le personnage`)
    const meshes = []; g.scene.traverse(o => o.isSkinnedMesh && meshes.push(o))
    assert(meshes.length > 0 && meshes.every(m => m.skeleton.bones.length === 65), `${id} : squelette de 65 os attendu`)
    for (const h of ['hand_r', 'hand_l']) assert(g.scene.getObjectByName(h)?.isBone, `${id} : ${h} introuvable`)
    for (const clip of A.animations) for (const t of clip.tracks) {
      const bone = t.name.slice(0, t.name.lastIndexOf('.'))
      assert(g.scene.getObjectByName(bone)?.isBone, `${id} : os ${bone} du clip ${clip.name} absent`)
    }
    // regard vers +Z : yeux devant l'os de la tête
    g.scene.updateMatrixWorld(true)
    const head = new THREE.Vector3().setFromMatrixPosition(g.scene.getObjectByName('Head').matrixWorld)
    const eyes = new THREE.Box3().setFromObject(meshes.find(m => m.material.name === 'Yeux')).getCenter(new THREE.Vector3())
    assert(eyes.z - head.z > 0.05, `${id} : regard pas vers +Z (yeux ${eyes.z.toFixed(3)}, tête ${head.z.toFixed(3)})`)
    const box = new THREE.Box3().setFromObject(g.scene)
    const restY = skinnedMinY(g.scene)
    // pose de repos et pose de chaque clip (à mi-durée) : pieds au sol, rien d'aberrant (sommet hors d'une boîte de 3 m)
    const mixer = new THREE.AnimationMixer(g.scene), poses = {}
    for (const clip of A.animations) {
      mixer.stopAllAction(); const act = mixer.clipAction(clip); act.play(); mixer.setTime(clip.duration / 2)
      const b3 = new THREE.Box3(); const v = new THREE.Vector3()
      g.scene.updateMatrixWorld(true)
      for (const m of meshes) { m.skeleton.update(); for (let i = 0; i < m.geometry.attributes.position.count; i += 7) { m.getVertexPosition(i, v); b3.expandByPoint(v.applyMatrix4(m.matrixWorld)) } }
      if (/Idle|Walk|Crouch|Interact/.test(clip.name)) assert(Math.abs(b3.min.y) < (clip.name === 'Idle_Loop' ? 0.02 : 0.04), `${id} ${clip.name} : pieds à ${b3.min.y.toFixed(3)} m du sol`)
      assert(b3.max.y < 2.2 && b3.min.y > -0.3 && Math.max(b3.max.x - b3.min.x, b3.max.z - b3.min.z) < 3, `${id} ${clip.name} : skinning aberrant ${JSON.stringify(b3)}`)
      poses[clip.name] = +b3.min.y.toFixed(3)
    }
    report[id] = { regard: +(eyes.z - head.z).toFixed(3), restMinY: +restY.toFixed(3), hauteur: +box.max.y.toFixed(2), poses }
  }
  return report
}
// ---------- rendu de contrôle (Chrome headless) ----------
async function shot(dir) {
  mkdirSync(dir, { recursive: true })
  const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg', '.png': 'image/png' }
  let done
  const finished = new Promise(ok => { done = ok })
  const server = createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0])
    if (req.method === 'POST') { const parts = []; req.on('data', d => parts.push(d)); req.on('end', () => {
      const body = Buffer.concat(parts).toString()
      if (url === '/__shot') { const { name, data } = JSON.parse(body); writeFileSync(join(dir, name), Buffer.from(data.split(',')[1], 'base64')); console.log('  image', join(dir, name)) }
      if (url === '/__done') done(body)
      res.end('ok') }); return }
    const file = join(ROOT, url)
    if (!file.startsWith(ROOT) || !existsSync(file) || !statSync(file).isFile()) { res.statusCode = 404; return res.end() }
    res.setHeader('Content-Type', MIME[extname(file)] ?? 'application/octet-stream'); res.end(readFileSync(file))
  }).listen(0)
  await new Promise(ok => server.once('listening', ok))
  const profile = join(tmpdir(), `arise-characters-${process.pid}`)
  const chrome = spawn(process.env.CHROME || '/usr/bin/google-chrome', ['--headless=new', `--user-data-dir=${profile}`, '--no-first-run', '--disable-extensions',
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--remote-debugging-port=0', `http://localhost:${server.address().port}/scripts/characters.html`],
  { stdio: 'ignore', env: { ...process.env, TMPDIR: '/tmp' } })
  const timer = setTimeout(() => done('délai dépassé (120 s)'), 120000)
  const msg = await finished
  clearTimeout(timer); chrome.kill(); server.close()
  await new Promise(ok => setTimeout(ok, 500)); rmSync(profile, { recursive: true, force: true })
  assert(msg === 'ok', `rendu : ${msg}`)
}

// ---------- main ----------
rmSync(OUT, { recursive: true, force: true }); mkdirSync(join(OUT, 'textures'), { recursive: true })
const used = new Set(['Mage_Emissive']), built = []
const anims = buildAnims()
writeFileSync(join(OUT, 'anims.glb'), anims.glb)
for (const [id, c] of Object.entries(CHARS)) {
  const r = buildCharacter(id, c)
  r.used.forEach(u => used.add(u))
  writeFileSync(join(OUT, `${id}.glb`), r.glb)
  built.push([id, r])
}
await writeTextures(used)
copyFileSync(join(ANIM, 'License.txt'), join(OUT, 'License-Quaternius-Universal-Animation-Library.txt'))
copyFileSync(join(BASE, 'License_Standard.txt'), join(OUT, 'License-Quaternius-Universal-Base-Characters.txt'))
copyFileSync(join(FIT, 'License_Standard.txt'), join(OUT, 'License-Quaternius-Modular-Character-Outfits-Fantasy.txt'))

const ko = b => (b.length / 1024).toFixed(0) + ' Ko'
console.log(`anims.glb ${ko(anims.glb)} : ${CLIPS.length} clips, ${anims.keys} clés (sur ${anims.keysIn})`)
const report = await check(anims.glb, built.map(([id, r]) => [id, r.glb]))
for (const [id, r] of built) console.log(`${id}.glb ${ko(r.glb)} : ${r.tris} triangles, échelle ${r.K.toFixed(3)}, ${r.json.meshes[0].primitives.length} matériaux, ${JSON.stringify(report[id])}`)
for (const name of [...used].sort()) console.log(`textures/${texUri(name).slice(9)} ${ko(readFileSync(join(OUT, texUri(name))))}`)
if (SHOT) await shot(SHOT)
