// Modèles de dés 3D (pur, sans DOM) : géométrie, faces étiquetées, orientation finale. Utilisé par Dice3D.tsx, testé par dice.test.ts.
import * as THREE from 'three'
import { keptDice } from '../game/rules'
import type { DiceSkin } from '../game/types'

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

// ——— Jet animé : temps, rebonds, critique/échec, réglages des skins (pur, testé) ———

export const ROLL = 1.3, HOLD = 3, FADE = 0.6 // secondes : roulé, arrêt visible, fondu

/** Hauteur du dé à l'avancement p (0–1) : chute puis rebonds amortis. */
export const dropY = (p: number) => 0.7 * 4 * (1 - p) ** 2 * Math.abs(Math.cos(p * 3.5 * Math.PI))

/** Instants des rebonds (s après le départ) : cos(p·3,5π) = 0, p = t / ROLL, avant l'arrêt (p = 1 est l'arrêt). */
export const BOUNCES = [1, 3, 5].map(k => (k / 7) * ROLL)

export type Outcome = 'critique' | 'echec' | null
/**
 * Critique = valeur max, échec = 1, seulement pour un jet d'un seul dé affichable (d100 : 100 / 1). Plusieurs dés : jamais.
 * Avantage / désavantage (`kept`) : se lit sur le dé gardé (`keptDice`), pas sur l'autre.
 */
export function rollOutcome(sides: number, all: number[], kept?: number): Outcome {
  const values = keptDice({ values: all, kept })
  if (values.length !== 1 || !splitRoll(sides, values[0])) return null
  return values[0] === sides ? 'critique' : values[0] === 1 ? 'echec' : null
}

/** Texte du total sous les dés, comme le journal : `= 12`, ou `avantage : 17 / 5 → 17 (+2 = 19)` avec un dé gardé. */
export function totalText(values: number[], mod: number, kept?: number) {
  const sum = keptDice({ values, kept }).reduce((s, v) => s + v, 0)
  if (kept === undefined) return `= ${sum + mod}`
  const [a, b] = values, other = values[1 - kept]
  // shortcut: le moteur n'envoie que l'index gardé, le mot se déduit des valeurs (égalité : aucun mot) ; lire un `dice.adv` si le moteur l'ajoute
  const word = sum > other ? 'avantage : ' : sum < other ? 'désavantage : ' : ''
  return `${word}${a} / ${b} → ${sum}${mod ? ` (${mod > 0 ? '+' : ''}${mod} = ${sum + mod})` : ''}`
}

/** Part des particules émises par dé : un jet de 20 dés n'en émet pas 20 fois plus. */
export const emitShare = (dice: number) => Math.min(1, 4 / Math.max(1, dice))

// Atlas des particules (2 × 2) : 0 lueur ronde, 1 étincelle, 2 fumée, 3 lignes de code
export type Tile = 0 | 1 | 2 | 3
/** Émetteur : `n` = particules par seconde et par dé (traînée) ou par rebond et par dé (rebond). */
export interface Emitter { tile: Tile; color: string; to: string; size: number; life: number; add: boolean; speed: number; rise: number; n: number; a?: number }
export type Pattern = 'uni' | 'brosse' | 'veines' | 'cristal' | 'grille' | 'fumee' | 'poli' | 'givre' | 'flammes'
export interface SkinLook {
  body: string; face: string; ink: string // bord de face, plaque sous le chiffre, chiffre
  accent: string; pattern: Pattern // motif de la face (veines, grille…)
  bodyAlpha: number // opacité du bord de face (la plaque du chiffre reste opaque)
  engrave?: string; outline?: string // reflet décalé (gravé) ou contour sombre du chiffre
  metal: number; rough: number; glow: number // émissif de base (lueur interne)
  halo?: string; haloSize?: number; settle?: number // halo additif ; settle = lueur en plus à l'arrêt
  edge?: string; scan?: boolean // fil de fer ; apparition en scan
  trail?: Emitter; bounce?: Emitter
  burst: string // éclat du critique
  swatch: string // pastille CSS du sélecteur
}

export const SKINS: Record<DiceSkin, SkinLook> = {
  classique: { body: '#1a2231', face: '#1a2231', ink: '#e9c46a', accent: '#e9c46a', pattern: 'uni', bodyAlpha: 1, metal: 0, rough: 0.45, glow: 0, burst: '#7cc7ff',
    swatch: 'radial-gradient(circle at 50% 50%,#e9c46a 0 16%,transparent 18%),linear-gradient(135deg,#2a3448,#10151f)' },
  acier: { body: '#7d858f', face: '#c3c9d0', ink: '#1b2027', accent: '#ffffff', pattern: 'brosse', bodyAlpha: 1, engrave: '#eef2f6', metal: 0.55, rough: 0.35, glow: 0, burst: '#cfe3ff',
    bounce: { tile: 1, color: '#fff2c0', to: '#ff7a1a', size: 0.2, life: 0.35, add: true, speed: 3.2, rise: -4, n: 5 },
    swatch: 'repeating-linear-gradient(0deg,rgb(255 255 255/.08) 0 1px,transparent 1px 3px),linear-gradient(135deg,#dfe4ea,#6b7380)' },
  obsidienne: { body: '#09080c', face: '#141118', ink: '#ffb08a', accent: '#d0301c', pattern: 'veines', bodyAlpha: 1, outline: '#000000', metal: 0.1, rough: 0.12, glow: 0.9,
    halo: '#ff3a1a', haloSize: 1.5, burst: '#ff5a2a',
    trail: { tile: 0, color: '#ff7a2a', to: '#5a0a00', size: 0.14, life: 0.7, add: true, speed: 0.4, rise: 0.8, n: 10 },
    bounce: { tile: 1, color: '#ffb060', to: '#b01a00', size: 0.16, life: 0.5, add: true, speed: 1.8, rise: -2, n: 4 },
    swatch: 'linear-gradient(160deg,transparent 45%,#c0281c 48%,transparent 52%),linear-gradient(135deg,#2a2230,#050407)' },
  cristal: { body: '#2a6fd0', face: '#0f3270', ink: '#eef8ff', accent: '#bfe9ff', pattern: 'cristal', bodyAlpha: 0.5, metal: 0, rough: 0.05, glow: 0.7,
    halo: '#4cc9f0', haloSize: 1.8, burst: '#9fe6ff',
    trail: { tile: 0, color: '#9fe6ff', to: '#2a6fd0', size: 0.24, life: 0.5, add: true, speed: 0.1, rise: 0, n: 18 },
    bounce: { tile: 1, color: '#e6faff', to: '#4cc9f0', size: 0.16, life: 0.4, add: true, speed: 2, rise: -2, n: 3 },
    swatch: 'radial-gradient(circle at 40% 35%,#e6faff 0 10%,transparent 40%),linear-gradient(135deg,#7fc8ff,#1d4fa8)' },
  systeme: { body: '#06142a', face: '#081a33', ink: '#cdeeff', accent: '#4cc9f0', pattern: 'grille', bodyAlpha: 0.35, metal: 0, rough: 0.6, glow: 0.8,
    halo: '#4cc9f0', haloSize: 1.5, edge: '#7cc7ff', scan: true, burst: '#7cc7ff',
    trail: { tile: 3, color: '#7cc7ff', to: '#1b4a7a', size: 0.32, life: 0.8, add: true, speed: 0.2, rise: 1.2, n: 8 },
    bounce: { tile: 0, color: '#bfe9ff', to: '#4cc9f0', size: 0.18, life: 0.35, add: true, speed: 1.5, rise: 0, n: 3 },
    swatch: 'repeating-linear-gradient(0deg,rgb(124 199 255/.35) 0 1px,transparent 1px 6px),repeating-linear-gradient(90deg,rgb(124 199 255/.35) 0 1px,transparent 1px 6px),linear-gradient(135deg,#0b2a4a,#050b16)' },
  monarque: { body: '#0e0818', face: '#1c1232', ink: '#ece0ff', accent: '#6a32b8', pattern: 'fumee', bodyAlpha: 1, metal: 0.2, rough: 0.3, glow: 0.6,
    halo: '#8a4dff', haloSize: 1.6, settle: 1.5, burst: '#a070ff',
    trail: { tile: 2, color: '#3a1a63', to: '#0b0614', size: 0.55, life: 0.9, add: false, speed: 0.15, rise: 0.6, n: 12, a: 0.6 },
    bounce: { tile: 2, color: '#5b2aa0', to: '#120822', size: 0.4, life: 0.6, add: false, speed: 0.8, rise: 0.5, n: 3, a: 0.5 },
    swatch: 'radial-gradient(circle at 50% 60%,#7b4bd6 0 12%,transparent 45%),linear-gradient(135deg,#2a1748,#07040d)' },
  or: { body: '#b0841f', face: '#ecc35a', ink: '#3a2408', accent: '#fff3c4', pattern: 'poli', bodyAlpha: 1, engrave: '#fff3c4', metal: 0.6, rough: 0.42, glow: 0, burst: '#ffd166', // rugosité 0,42 : le reflet du soleil ne blanchit pas la face lue
    trail: { tile: 1, color: '#fff0b0', to: '#d39b1e', size: 0.12, life: 0.45, add: true, speed: 0.3, rise: 0, n: 6 },
    bounce: { tile: 1, color: '#fff0b0', to: '#d39b1e', size: 0.2, life: 0.5, add: true, speed: 2.6, rise: -3, n: 5 },
    swatch: 'linear-gradient(120deg,transparent 35%,rgb(255 255 255/.45) 45%,transparent 55%),linear-gradient(135deg,#ffe28a,#a8741a)' },
  givre: { body: '#8fc6ea', face: '#e2f4ff', ink: '#0d2a4a', accent: '#ffffff', pattern: 'givre', bodyAlpha: 0.9, metal: 0, rough: 0.2, glow: 0.15, burst: '#dff7ff',
    trail: { tile: 2, color: '#eef8ff', to: '#9fd2f0', size: 0.5, life: 0.8, add: false, speed: 0.1, rise: 0.2, n: 10, a: 0.35 },
    bounce: { tile: 1, color: '#ffffff', to: '#bfe9ff', size: 0.14, life: 0.4, add: true, speed: 1.6, rise: -2, n: 3 },
    swatch: 'linear-gradient(60deg,transparent 46%,#fff 49%,transparent 52%),linear-gradient(135deg,#f0fbff,#7fbde0)' },
  flamme: { body: '#4a0c04', face: '#6e1606', ink: '#fff1b0', accent: '#ff7a1a', pattern: 'flammes', bodyAlpha: 1, outline: '#2a0600', metal: 0, rough: 0.5, glow: 0.9,
    halo: '#ff7a1a', haloSize: 1.6, burst: '#ffb14a',
    trail: { tile: 0, color: '#ffd166', to: '#d1361b', size: 0.36, life: 0.55, add: true, speed: 0.3, rise: 1.6, n: 22 },
    bounce: { tile: 1, color: '#ffe08a', to: '#d1361b', size: 0.18, life: 0.4, add: true, speed: 2, rise: -1, n: 4 },
    swatch: 'radial-gradient(ellipse at 50% 100%,#ffd166 0 20%,transparent 60%),linear-gradient(0deg,#d1361b,#3a0a04)' },
}

export const SKIN_SWATCH = Object.fromEntries(Object.entries(SKINS).map(([k, s]) => [k, s.swatch])) as Record<DiceSkin, string>

/** '#rrggbb' → [r, g, b] en 0–1, valeurs sRGB brutes (shaders sans gestion des couleurs). */
export function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

/** Contraste WCAG entre deux couleurs '#rrggbb' (1–21). */
export function contrast(a: string, b: string) {
  const L = (h: string) => {
    const [r, g, b] = rgb(h).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const [x, y] = [L(a), L(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
