// Modèles de dés 3D (pur, sans DOM) : géométrie, faces étiquetées, orientation finale. Utilisé par Dice3D.tsx, testé par dice.test.ts.
import * as THREE from 'three'

export type DieKind = 'd4' | 'd6' | 'd8' | 'd10' | 'd12' | 'd20' | 'd00' | 'd0' // d00/d0 = dizaines/unités du d100
export interface DieFace { normal: THREE.Vector3; up: THREE.Vector3 } // repère local : sortante + haut du chiffre
export interface DieModel { geometry: THREE.BufferGeometry; faces: DieFace[]; labels: string[] } // groupe i = face i = labels[i]

// Position de la caméra du calque de dés (elle regarde l'origine) : la face lue est tournée vers elle.
export const CAMERA: [number, number, number] = [0, 12, 6]
const VIEW = new THREE.Vector3(...CAMERA).normalize()

const range = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i))
const LABELS: Record<DieKind, string[]> = {
  d4: range(4, i => `${i + 1}`), d6: range(6, i => `${i + 1}`), d8: range(8, i => `${i + 1}`), d10: range(10, i => `${i + 1}`),
  d12: range(12, i => `${i + 1}`), d20: range(20, i => `${i + 1}`), d00: range(10, i => `${i}0`.padStart(2, '0')), d0: range(10, i => `${i}`),
}

/** Dés à montrer pour une valeur tirée ; null si ce nombre de faces n'a pas de modèle. d100 : 100 = « 00 » + « 0 ». */
export function splitRoll(sides: number, value: number): { kind: DieKind; label: string }[] | null {
  if (sides === 100) return [{ kind: 'd00', label: `${Math.floor((value % 100) / 10)}0`.padStart(2, '0') }, { kind: 'd0', label: `${value % 10}` }]
  const kind = `d${sides}` as DieKind
  return sides !== 0 && kind in LABELS ? [{ kind, label: `${value}` }] : null
}

// Trapézoèdre pentagonal (d10) : 2 sommets, 2 anneaux décalés de 36°, faces en cerf-volant (2 triangles).
function trapezohedron(r: number, h: number) {
  const c = Math.cos(Math.PI / 5)
  const a = (h * (1 - c)) / (1 + c) // hauteur des anneaux qui rend chaque cerf-volant plan
  const ring = (k: number, y: number, off: number) => new THREE.Vector3(r * Math.cos((k * 2 * Math.PI) / 5 + off), y, r * Math.sin((k * 2 * Math.PI) / 5 + off))
  const T = new THREE.Vector3(0, h, 0), B = new THREE.Vector3(0, -h, 0)
  const p: number[] = []
  for (let k = 0; k < 5; k++) {
    const u0 = ring(k, a, 0), u1 = ring(k + 1, a, 0), l0 = ring(k, -a, Math.PI / 5), l1 = ring(k + 1, -a, Math.PI / 5)
    for (const v of [T, u0, l0, T, l0, u1, B, l0, u1, B, u1, l1]) p.push(v.x, v.y, v.z)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  return g
}

function shape(kind: DieKind): THREE.BufferGeometry {
  switch (kind) {
    case 'd4': return new THREE.TetrahedronGeometry(0.8)
    case 'd6': return new THREE.BoxGeometry(0.95, 0.95, 0.95)
    case 'd8': return new THREE.OctahedronGeometry(0.7)
    case 'd12': return new THREE.DodecahedronGeometry(0.68)
    case 'd20': return new THREE.IcosahedronGeometry(0.72)
    default: return trapezohedron(0.6, 0.66) // d10, d00, d0
  }
}

// Regroupe les triangles par face (même normale), puis reconstruit la géométrie : un groupe et des UV par face (chiffre centré).
function build(kind: DieKind): DieModel {
  const src = shape(kind)
  const g0 = src.index ? src.toNonIndexed() : src
  const pos = g0.getAttribute('position')
  const raw: { normal: THREE.Vector3; tris: THREE.Vector3[][] }[] = []
  for (let i = 0; i < pos.count; i += 3) {
    const [a, b, c] = [i, i + 1, i + 2].map(j => new THREE.Vector3().fromBufferAttribute(pos, j))
    const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(c, a)).normalize()
    const tri = n.dot(a) < 0 ? (n.negate(), [a, c, b]) : [a, b, c] // dé convexe centré : on force la normale vers l'extérieur
    let f = raw.find(f => f.normal.dot(n) > 0.999)
    if (!f) raw.push(f = { normal: n, tris: [] })
    f.tris.push(tri)
  }
  const labels = LABELS[kind]
  if (raw.length !== labels.length) throw new Error(`${kind} : ${raw.length} faces au lieu de ${labels.length}`)

  const p: number[] = [], uv: number[] = [], faces: DieFace[] = []
  const geometry = new THREE.BufferGeometry()
  raw.forEach(({ normal, tris }, i) => {
    const verts = [...new Map(tris.flat().map(v => [v.toArray().map(x => x.toFixed(4)).join(), v])).values()]
    const center = verts.reduce((s, v) => s.add(v), new THREE.Vector3()).divideScalar(verts.length)
    const R = Math.max(...verts.map(v => v.distanceTo(center)))
    const axis = Math.abs(normal.y) > 0.99 ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(0, 1, 0)
    const up = axis.sub(normal.clone().multiplyScalar(axis.dot(normal))).normalize() // axe Y (ou Z) projeté sur la face
    const right = new THREE.Vector3().crossVectors(up, normal)
    geometry.addGroup(p.length / 3, tris.length * 3, i)
    for (const v of tris.flat()) {
      const d = v.clone().sub(center)
      p.push(v.x, v.y, v.z)
      uv.push(0.5 + d.dot(right) / (2 * R), 0.5 + d.dot(up) / (2 * R))
    }
    faces.push({ normal, up })
  })
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geometry.computeVertexNormals()
  geometry.computeBoundingSphere()
  return { geometry, faces, labels }
}

const models = new Map<DieKind, DieModel>()
export function dieModel(kind: DieKind): DieModel {
  let m = models.get(kind)
  if (!m) models.set(kind, m = build(kind))
  return m
}

/** Orientation finale : la face portant `label` regarde la caméra, chiffre à l'endroit. */
export function restQuaternion(kind: DieKind, label: string): THREE.Quaternion {
  const m = dieModel(kind)
  const f = m.faces[m.labels.indexOf(label)]
  const local = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(f.up, f.normal), f.up, f.normal)
  const screenUp = new THREE.Vector3(0, 1, 0).addScaledVector(VIEW, -VIEW.y).normalize()
  const world = new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(screenUp, VIEW), screenUp, VIEW)
  return new THREE.Quaternion().setFromRotationMatrix(world).multiply(new THREE.Quaternion().setFromRotationMatrix(local).invert())
}

/** Étiquette de la face la plus tournée vers la caméra pour une orientation donnée (vérification). */
export function facingLabel(kind: DieKind, q: THREE.Quaternion): string {
  const m = dieModel(kind)
  const dots = m.faces.map(f => f.normal.clone().applyQuaternion(q).dot(VIEW))
  return m.labels[dots.indexOf(Math.max(...dots))]
}
