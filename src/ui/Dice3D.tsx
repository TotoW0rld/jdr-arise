import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import * as THREE from 'three'
import type { DiceSkin, LogEntry } from '../game/types'
import { BOUNCES, CAMERA, FADE, HOLD, ROLL, SKINS, dieModel, dropY, emitShare, restQuaternion, rgb, rollOutcome, splitRoll, totalText, type DieKind, type Emitter, type SkinLook } from './dice'
import { playDice, preloadDice } from './diceSound'

const GOLD = '#e9c46a'
const GAP = 1.4, PER_ROW = 10, MAX_DICE = 20
const POOL = 160 // particules au plus par jet, un seul THREE.Points
const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

// ——— Textures (cache de module, jamais libérées : quelques Ko chacune) ———

function seeded(label: string) {
  let s = [...label].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32)
}

function drawPattern(c: CanvasRenderingContext2D, k: SkinLook, rnd: () => number) {
  c.strokeStyle = c.fillStyle = k.accent
  switch (k.pattern) {
    case 'brosse': // métal brossé : fines rayures horizontales
      for (let i = 0; i < 70; i++) { c.globalAlpha = 0.05 + rnd() * 0.12; c.fillStyle = rnd() < 0.5 ? '#ffffff' : '#000000'; c.fillRect(0, rnd() * 128, 128, 1) }
      break
    case 'veines': // obsidienne : veines rouges lumineuses
      c.lineWidth = 2; c.shadowColor = k.accent; c.shadowBlur = 6
      for (let v = 0; v < 3; v++) {
        c.globalAlpha = 0.7 + rnd() * 0.3; c.beginPath()
        let x = rnd() * 128, y = 0; c.moveTo(x, y)
        while (y < 128) { x += (rnd() - 0.5) * 34; y += 10 + rnd() * 14; c.lineTo(x, y) }
        c.stroke()
      }
      break
    case 'cristal': // facettes claires
      c.lineWidth = 1.5
      for (let i = 0; i < 6; i++) { c.globalAlpha = 0.25 + rnd() * 0.25; c.beginPath(); c.moveTo(64, 64); const a = rnd() * Math.PI * 2; c.lineTo(64 + Math.cos(a) * 90, 64 + Math.sin(a) * 90); c.stroke() }
      break
    case 'grille': // hologramme : grille + cadre
      c.lineWidth = 1; c.globalAlpha = 0.45
      for (let i = 8; i < 128; i += 16) { c.fillRect(i, 0, 1, 128); c.fillRect(0, i, 128, 1) }
      c.globalAlpha = 0.9; c.lineWidth = 3; c.strokeRect(5, 5, 118, 118)
      break
    case 'fumee': // volutes violettes
      for (let i = 0; i < 6; i++) {
        const x = rnd() * 128, y = rnd() * 128, r = 18 + rnd() * 30, g = c.createRadialGradient(x, y, 0, x, y, r)
        g.addColorStop(0, k.accent); g.addColorStop(1, 'transparent'); c.globalAlpha = 0.45; c.fillStyle = g; c.fillRect(0, 0, 128, 128)
      }
      break
    case 'poli': { // or poli : reflet diagonal
      const g = c.createLinearGradient(0, 0, 128, 128)
      g.addColorStop(0.3, 'transparent'); g.addColorStop(0.45, k.accent); g.addColorStop(0.6, 'transparent')
      c.globalAlpha = 0.55; c.fillStyle = g; c.fillRect(0, 0, 128, 128)
      break
    }
    case 'givre': // fissures de glace ramifiées
      c.lineWidth = 1.2
      for (let i = 0; i < 5; i++) {
        c.globalAlpha = 0.5 + rnd() * 0.4; c.beginPath()
        let x = rnd() * 128, y = rnd() * 128; c.moveTo(x, y)
        for (let j = 0; j < 4; j++) { x += (rnd() - 0.5) * 50; y += (rnd() - 0.5) * 50; c.lineTo(x, y) }
        c.stroke()
      }
      break
    case 'flammes': { // langues de feu depuis le bas
      const g = c.createLinearGradient(0, 128, 0, 0)
      g.addColorStop(0, k.accent); g.addColorStop(0.7, 'transparent')
      c.globalAlpha = 0.8; c.fillStyle = g
      for (let i = 0; i < 5; i++) {
        const x = 10 + i * 27 + rnd() * 8, h = 50 + rnd() * 50
        c.beginPath(); c.moveTo(x - 14, 128); c.quadraticCurveTo(x - 10, 128 - h * 0.5, x + (rnd() - 0.5) * 10, 128 - h); c.quadraticCurveTo(x + 10, 128 - h * 0.5, x + 14, 128); c.fill()
      }
      break
    }
  }
  c.globalAlpha = 1; c.shadowBlur = 0
}

// Une texture par (skin, chiffre), partagée par tous les dés de ce skin.
const textures = new Map<string, THREE.CanvasTexture>()
function faceTexture(skin: DiceSkin, label: string) {
  const key = `${skin}:${label}`
  let t = textures.get(key)
  if (t) return t
  const k = SKINS[skin], cv = document.createElement('canvas')
  cv.width = cv.height = 128
  const c = cv.getContext('2d')!
  if (k.pattern === 'uni') { c.fillStyle = k.body; c.fillRect(0, 0, 128, 128) } // classique : rendu d'origine
  else {
    const g = c.createRadialGradient(64, 64, 8, 64, 64, 90)
    g.addColorStop(0, k.face); g.addColorStop(1, k.body)
    c.globalAlpha = k.bodyAlpha; c.fillStyle = g; c.fillRect(0, 0, 128, 128); c.globalAlpha = 1
    drawPattern(c, k, seeded(label))
    // plaque opaque sous le chiffre : lisible même sur le cristal et l'hologramme
    const p = c.createRadialGradient(64, 64, 18, 64, 64, 40)
    p.addColorStop(0, k.face); p.addColorStop(1, `${k.face}00`)
    c.fillStyle = p; c.fillRect(0, 0, 128, 128)
  }
  c.font = '700 46px Rajdhani, sans-serif'
  c.textAlign = 'center'; c.textBaseline = 'middle'
  const write = (color: string, dx = 0) => {
    c.fillStyle = color; c.fillText(label, 64 + dx, 66 + dx, 56)
    if (label === '6' || label === '9') c.fillRect(54 + dx, 86 + dx, 20, 4) // souligné : distingue 6 et 9
  }
  if (k.outline) { c.lineWidth = 6; c.strokeStyle = k.outline; c.strokeText(label, 64, 66, 56) }
  if (k.engrave) write(k.engrave, 1.5) // gravé : reflet décalé sous le chiffre sombre
  write(k.ink)
  t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  textures.set(key, t)
  return t
}

let atlas: THREE.CanvasTexture | null = null
/** Formes blanches des particules (teintées par sommet), 2 × 2 tuiles de 64 px : lueur, étincelle, fumée, code. */
function particleAtlas() {
  if (atlas) return atlas
  const cv = document.createElement('canvas')
  cv.width = cv.height = 128
  const c = cv.getContext('2d')!
  const blob = (x: number, y: number, r: number, a: number) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill()
  }
  blob(32, 32, 32, 1)
  c.fillStyle = '#fff' // étincelle : croix fine + cœur
  c.beginPath(); c.moveTo(96, 2); c.lineTo(99, 32); c.lineTo(96, 62); c.lineTo(93, 32); c.fill()
  c.beginPath(); c.moveTo(66, 32); c.lineTo(96, 29); c.lineTo(126, 32); c.lineTo(96, 35); c.fill()
  blob(96, 32, 10, 1)
  const rnd = seeded('fumee')
  for (let i = 0; i < 7; i++) blob(18 + rnd() * 28, 82 + rnd() * 28, 12 + rnd() * 8, 0.35)
  c.font = '15px "Share Tech Mono", monospace'; c.fillStyle = '#fff'; c.textAlign = 'center'
  ;['1 0 1', '0 1 1', '1 1 0'].forEach((s, i) => c.fillText(s, 96, 82 + i * 16))
  return (atlas = new THREE.CanvasTexture(cv))
}

let glow: THREE.CanvasTexture | null = null
function glowTexture() {
  if (glow) return glow
  const cv = document.createElement('canvas')
  cv.width = cv.height = 64
  const c = cv.getContext('2d')!, g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)')
  c.fillStyle = g; c.fillRect(0, 0, 64, 64)
  return (glow = new THREE.CanvasTexture(cv))
}

const edges = new Map<DieKind, THREE.EdgesGeometry>()
const dieEdges = (kind: DieKind) => edges.get(kind) ?? edges.set(kind, new THREE.EdgesGeometry(dieModel(kind).geometry)).get(kind)!

/** Matériau d'une face (aperçu du sélecteur) ; émissif = la face elle-même (lueur interne), intensité 0 pour les skins mats. */
function faceMaterial(skin: DiceSkin, label: string) {
  const k = SKINS[skin], map = faceTexture(skin, label)
  return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: k.glow, roughness: k.rough, metalness: k.metal, transparent: true })
}

// Jet : toutes les faces d'un dé dans un atlas (skin, type de dé) → un matériau et un appel de dessin par dé (au lieu d'un par face).
const grid = (n: number) => { const cols = Math.ceil(Math.sqrt(n)); return { cols, rows: Math.ceil(n / cols) } }
const atlasGeos = new Map<DieKind, THREE.BufferGeometry>()
function atlasGeometry(kind: DieKind) {
  let g = atlasGeos.get(kind)
  if (g) return g
  const m = dieModel(kind), { cols, rows } = grid(m.labels.length)
  g = m.geometry.clone()
  const uv = g.getAttribute('uv') as THREE.BufferAttribute
  for (const { start, count, materialIndex: i = 0 } of m.geometry.groups)
    for (let v = start; v < start + count; v++) { // 0,98 : marge contre le débord des cases voisines (mipmaps)
      const u0 = 0.5 + (uv.getX(v) - 0.5) * 0.98, v0 = 0.5 + (uv.getY(v) - 0.5) * 0.98
      uv.setXY(v, ((i % cols) + u0) / cols, (rows - 1 - Math.floor(i / cols) + v0) / rows)
    }
  g.clearGroups()
  atlasGeos.set(kind, g)
  return g
}
const atlases = new Map<string, THREE.CanvasTexture>()
function atlasTexture(skin: DiceSkin, kind: DieKind) {
  const key = `${skin}:${kind}`
  let t = atlases.get(key)
  if (!t) {
    const labels = dieModel(kind).labels, { cols, rows } = grid(labels.length), cv = document.createElement('canvas')
    cv.width = cols * 128; cv.height = rows * 128
    const c = cv.getContext('2d')!
    labels.forEach((l, i) => c.drawImage(faceTexture(skin, l).image as HTMLCanvasElement, (i % cols) * 128, Math.floor(i / cols) * 128))
    t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace
    atlases.set(key, t)
  }
  return t
}
/** Prépare l'atlas d20 de chaque skin pendant les temps morts : le 1er jet d'un skin n'a plus d'à-coup (~100 ms de dessin). */
function warmAtlases() {
  const idle = (f: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(f) : setTimeout(f, 50))
  const todo = (Object.keys(SKINS) as DiceSkin[]).filter(k => !atlases.has(`${k}:d20`))
  const step = () => { const k = todo.shift(); if (k) { atlasTexture(k, 'd20'); idle(step) } }
  idle(step)
}
function dieMaterial(skin: DiceSkin, kind: DieKind) {
  const t = atlasTexture(skin, kind)
  const k = SKINS[skin]
  return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: k.glow, roughness: k.rough, metalness: k.metal, transparent: true })
}
const edgeMaterial = (k: SkinLook) => k.edge ? new THREE.LineBasicMaterial({ color: k.edge, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }) : null

// ——— Particules : un THREE.Points par jet, simulé sur le CPU (≤ 160) ———

// Prémultiplié : aAdd = 1 → additif (lueur), 0 → normal (fumée) ; dans un seul draw call.
const VERT = `attribute float aSize; attribute float aAlpha; attribute float aAdd; attribute float aTile; attribute vec3 color;
uniform float uScale; varying vec4 vC; varying float vAdd; varying vec2 vTile;
void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
  gl_PointSize = aAlpha > 0.0 ? aSize * uScale / -mv.z : 0.0; vC = vec4(color, aAlpha); vAdd = aAdd; vTile = vec2(mod(aTile, 2.0), floor(aTile / 2.0)); }`
const FRAG = `uniform sampler2D uMap; varying vec4 vC; varying float vAdd; varying vec2 vTile;
void main() { vec2 uv = vec2(gl_PointCoord.x + vTile.x, 2.0 - gl_PointCoord.y - vTile.y) * 0.5;
  float a = texture2D(uMap, uv).a * vC.a; gl_FragColor = vec4(vC.rgb * a, a * (1.0 - vAdd)); }`

// Lumière décalée de ~25° de l'axe caméra : son reflet ne tombe plus sur la face lue (chiffre délavé sur acier, givre, or) ; intensité relevée pour garder le même éclairage de cette face.
const LIGHT: [number, number, number] = [-8, 12, -2]
const RGB = new Map<string, [number, number, number]>()
class Sparks {
  geo = new THREE.BufferGeometry()
  mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, uniforms: { uMap: { value: particleAtlas() }, uScale: { value: 500 } },
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  })
  points = new THREE.Points(this.geo, this.mat)
  pos = new Float32Array(POOL * 3); col = new Float32Array(POOL * 3); size = new Float32Array(POOL); alpha = new Float32Array(POOL)
  add = new Float32Array(POOL); tile = new Float32Array(POOL)
  vel = new Float32Array(POOL * 3); age = new Float32Array(POOL); life = new Float32Array(POOL); s0 = new Float32Array(POOL)
  a0 = new Float32Array(POOL); rise = new Float32Array(POOL); c0 = new Float32Array(POOL * 3); c1 = new Float32Array(POOL * 3)
  reserved: number; next: number
  constructor(reserved: number) { // les `reserved` premières = halos, pilotés à la main
    this.reserved = this.next = reserved
    const set = (n: string, a: Float32Array, s: number) => this.geo.setAttribute(n, new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage))
    set('position', this.pos, 3); set('color', this.col, 3); set('aSize', this.size, 1); set('aAlpha', this.alpha, 1); set('aAdd', this.add, 1); set('aTile', this.tile, 1)
    this.points.frustumCulled = false
    this.points.renderOrder = 1 // après les dés : le halo derrière un dé est caché par sa profondeur
  }
  spawn(e: Emitter, x: number, y: number, z: number, n: number) {
    const [r0, g0, b0] = rgb(e.color), [r1, g1, b1] = rgb(e.to)
    for (let k = 0; k < n; k++) {
      const i = this.next
      this.next = this.next + 1 >= POOL ? this.reserved : this.next + 1 // le plus ancien est recyclé
      const u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, s = Math.sqrt(1 - u * u) * e.speed
      this.pos.set([x, y, z], i * 3); this.vel.set([Math.cos(th) * s, Math.abs(u) * e.speed, Math.sin(th) * s], i * 3)
      this.c0.set([r0, g0, b0], i * 3); this.c1.set([r1, g1, b1], i * 3)
      this.age[i] = 0; this.life[i] = e.life * (0.7 + Math.random() * 0.6); this.s0[i] = e.size; this.a0[i] = e.a ?? 1
      this.rise[i] = e.rise; this.add[i] = e.add ? 1 : 0; this.tile[i] = e.tile
    }
  }
  halo(i: number, x: number, y: number, z: number, color: string, size: number, a: number) {
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z // appelé à chaque image : aucune allocation
    this.col.set(RGB.get(color) ?? RGB.set(color, rgb(color)).get(color)!, i * 3); this.size[i] = size; this.alpha[i] = a; this.add[i] = 1; this.tile[i] = 0
  }
  update(dt: number, fade: number) {
    for (let i = this.reserved; i < POOL; i++) {
      if (this.life[i] <= 0) { this.alpha[i] = 0; continue }
      const k = (this.age[i] += dt) / this.life[i]
      if (k >= 1) { this.life[i] = 0; this.alpha[i] = 0; continue }
      const drag = 1 - 2.5 * dt
      this.vel[i * 3] *= drag; this.vel[i * 3 + 2] *= drag; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * drag + this.rise[i] * dt
      for (let j = 0; j < 3; j++) {
        this.pos[i * 3 + j] += this.vel[i * 3 + j] * dt
        this.col[i * 3 + j] = this.c0[i * 3 + j] + (this.c1[i * 3 + j] - this.c0[i * 3 + j]) * k
      }
      if (this.pos[i * 3 + 1] < 0.02) { this.pos[i * 3 + 1] = 0.02; this.vel[i * 3 + 1] *= -0.3 } // la table
      this.size[i] = this.s0[i] * (this.tile[i] === 2 ? 1 + k * 1.5 : 1 - k * 0.5) // la fumée gonfle, le reste rétrécit
      this.alpha[i] = this.a0[i] * Math.min(1, k * 10) * (1 - k) * fade
    }
    for (const n of ['position', 'color', 'aSize', 'aAlpha', 'aAdd', 'aTile']) this.geo.getAttribute(n).needsUpdate = true
  }
  scale(px: number) { this.mat.uniforms.uScale.value = px }
  dispose() { this.geo.dispose(); this.mat.dispose() }
}

const CRIT_BURST = (k: SkinLook): Emitter => ({ tile: 1, color: '#ffffff', to: k.burst, size: 0.3, life: 0.8, add: true, speed: 5, rise: -3, n: 24 })
const CRIT_FLASH = (k: SkinLook): Emitter => ({ tile: 0, color: '#ffffff', to: k.burst, size: 3.5, life: 0.35, add: true, speed: 0, rise: 0, n: 1 })
const FAIL_SMOKE: Emitter = { tile: 2, color: '#b01c1c', to: '#2a0505', size: 0.7, life: 1.6, add: false, speed: 0.35, rise: 0.6, n: 12, a: 0.6 }

// ——— Jet ———

const ease = (p: number) => p * p * (3 - 2 * p)

interface Roll { id: number; sides: number; values: number[]; mod: number; skin: DiceSkin; t0: number; slot: number; kept?: number }

/** Éclair + onde de choc du critique, sur le dé seul ou le dé gardé (x). */
function Shock({ x, z, t0, color }: { x: number; z: number; t0: number; color: string }) {
  const ring = useRef<THREE.Mesh>(null), bolt = useRef<THREE.Mesh>(null)
  const [geo] = useState(() => { // ruban en zigzag du haut vers le dé, face à la caméra
    const view = new THREE.Vector3(...CAMERA).normalize(), p: number[] = []
    const pts = Array.from({ length: 9 }, (_, i) => new THREE.Vector3(i && i < 8 ? (Math.random() - 0.5) * 0.9 : 0, 7 - i * 0.82, z - 1.5 + i * 0.19))
    for (let i = 0; i < 8; i++) {
      const a = pts[i], b = pts[i + 1], w = new THREE.Vector3().subVectors(b, a).cross(view).normalize().multiplyScalar(0.012 + 0.004 * i)
      const [a0, a1, b0, b1] = [a.clone().add(w), a.clone().sub(w), b.clone().add(w), b.clone().sub(w)]
      for (const v of [a0, a1, b0, a1, b1, b0]) p.push(v.x, v.y, v.z)
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
  })
  useEffect(() => () => geo.dispose(), [geo])
  useFrame(() => {
    const t = performance.now() / 1000 - t0 - ROLL
    if (ring.current) {
      const k = clamp01(t / 0.7)
      ring.current.visible = t >= 0 && k < 1
      ring.current.scale.setScalar(0.3 + 4.5 * (1 - (1 - k) ** 3))
      ;(ring.current.material as THREE.MeshBasicMaterial).opacity = 1 - k
    }
    if (bolt.current) {
      bolt.current.visible = t >= -0.05 && t < 0.35
      ;(bolt.current.material as THREE.MeshBasicMaterial).opacity = (Math.sin(t * 90) > -0.3 ? 1 : 0.25) * (1 - clamp01(t / 0.35))
    }
  })
  return (
    <group position-x={x}>
      <mesh ref={ring} rotation-x={-Math.PI / 2} position={[0, 0.03, z]} visible={false} renderOrder={2}>
        <ringGeometry args={[0.85, 1, 48]} />
        <meshBasicMaterial color={color} transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh ref={bolt} geometry={geo} visible={false} renderOrder={2}>
        <meshBasicMaterial color="#e6f6ff" transparent blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
      </mesh>
    </group>
  )
}

function Total({ text, z, t0 }: { text: string; z: number; t0: number }) {
  const mat = useRef<THREE.SpriteMaterial>(null)
  const texture = useMemo(() => {
    const cv = document.createElement('canvas'), font = '700 44px Rajdhani, sans-serif'
    const c0 = cv.getContext('2d')!
    c0.font = font
    cv.width = Math.max(256, Math.ceil(c0.measureText(text).width) + 24); cv.height = 64 // largeur suivant le texte (avantage : plus long)
    const c = cv.getContext('2d')!
    c.font = font
    c.textAlign = 'center'; c.textBaseline = 'middle'
    c.lineWidth = 6; c.strokeStyle = 'rgba(0,0,0,.85)'
    c.strokeText(text, cv.width / 2, 34)
    c.fillStyle = GOLD; c.fillText(text, cv.width / 2, 34)
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [text])
  useEffect(() => () => texture.dispose(), [texture])
  useFrame(() => {
    const t = performance.now() / 1000 - t0
    if (mat.current) mat.current.opacity = Math.min(1, Math.max(0, (t - ROLL) * 4), 1 - Math.max(0, t - ROLL - HOLD) / FADE)
  })
  return (
    <sprite position={[0, 0.2, z]} scale={[(2.4 * texture.image.width) / 256, 0.6, 1]} renderOrder={10 /* au-dessus des effets */}>
      <spriteMaterial ref={mat} map={texture} transparent depthTest={false} opacity={0} />
    </sprite>
  )
}

function RollView({ roll, done }: { roll: Roll; done: (id: number) => void }) {
  const k = SKINS[roll.skin]
  const gl = useThree(s => s.gl)
  // Tout ce qui vit le temps du jet : dés, un matériau atlas par type de dé, particules.
  const [r] = useState(() => {
    // shortcut: un nombre de faces sans modèle (ni d4…d20 ni d100) n'affiche aucun dé, seul le journal donne le résultat ; ajouter une pastille si ces dés servent en jeu
    const dice = roll.values.flatMap(v => splitRoll(roll.sides, v) ?? []).slice(0, MAX_DICE)
    const cols = Math.min(dice.length, PER_ROW), rows = Math.ceil(dice.length / PER_ROW)
    const z0 = (roll.slot - 1) * 3 - ((rows - 1) * GAP) / 2
    const mats = new Map<string, THREE.MeshStandardMaterial>()
    // avantage / désavantage : deux d20, `kept` = le dé gardé (contour accent) ; l'autre a son propre matériau, assombri à l'arrêt
    const keep = roll.kept !== undefined && dice.length === roll.values.length ? roll.kept : undefined
    const dim = keep === undefined ? null : dieMaterial(roll.skin, dice[1 - keep].kind)
    const outline = keep === undefined ? null : new THREE.MeshBasicMaterial({
      color: getComputedStyle(gl.domElement).getPropertyValue('--accent').trim() || '#7cc7ff', // teinte de classe (Game.tsx), Système par défaut
      side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })
    const items = dice.map((d, i) => {
      const x = ((i % PER_ROW) - (cols - 1) / 2) * GAP, z = z0 + Math.floor(i / PER_ROW) * GAP
      const model = dieModel(d.kind)
      if (!mats.has(d.kind)) mats.set(d.kind, dieMaterial(roll.skin, d.kind))
      return { ...d, x, z, model, geometry: atlasGeometry(d.kind), material: dim && i !== keep ? dim : mats.get(d.kind)!,
        // trajectoire tirée au hasard ; seule l'orientation finale compte, et elle vient de la valeur reçue
        target: restQuaternion(d.kind, d.label),
        axis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
        spin: 10 + Math.random() * 8,
        from: new THREE.Vector3(x + (Math.random() - 0.5) * 6, 0, z - 4 - Math.random() * 2),
        q: new THREE.Quaternion() }
    })
    const edge = edgeMaterial(k)
    const scan = k.scan ? new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e3) : null // garde y < constant
    if (scan) for (const m of [...mats.values(), edge, dim, outline]) if (m) m.clippingPlanes = [scan]
    const outcome = rollOutcome(roll.sides, roll.values, roll.kept)
    const fx = k.halo || k.trail || k.bounce || outcome ? new Sparks(k.halo ? items.length : 0) : null
    return { items, z0, rows, mats, edge, scan, outcome, fx, share: emitShare(items.length), keep, main: keep ?? 0, dim, outline }
  })
  const meshes = useRef<(THREE.Mesh | null)[]>([])
  const live = useRef({ acc: 0, bounce: 0, hit: false, ended: false }) // compteurs du roulé
  useEffect(() => () => { r.mats.forEach(m => m.dispose()); r.edge?.dispose(); r.fx?.dispose(); r.dim?.dispose(); r.outline?.dispose() }, [r])

  useFrame((state, delta) => {
    const t = performance.now() / 1000 - roll.t0, dt = Math.min(delta, 0.05), L = live.current
    if (!L.ended && t > ROLL + HOLD + FADE) { L.ended = true; done(roll.id) }
    const p = clamp01(t / ROLL), y = dropY(p), e = 1 - (1 - p) ** 2
    const fade = clamp01(1 - Math.max(0, t - ROLL - HOLD) / FADE), stop = clamp01((t - ROLL) / 0.4)
    r.items.forEach((d, i) => {
      const m = meshes.current[i]
      if (!m) return
      m.visible = t >= 0 // jets enchaînés : départs décalés
      m.position.set(THREE.MathUtils.lerp(d.from.x, d.x, e), y, THREE.MathUtils.lerp(d.from.z, d.z, e))
      d.q.setFromAxisAngle(d.axis, d.spin * e)
      m.quaternion.copy(d.q).slerp(d.target, ease(Math.max(0, (p - 0.45) / 0.55)))
    })
    // matériaux partagés par tout le jet : même fondu, même lueur
    const crit = r.outcome === 'critique' && t >= ROLL ? 2 * Math.max(0, 1 - (t - ROLL) / 0.8) : 0
    const dark = r.outcome === 'echec' ? 1 - 0.5 * stop : 1 // échec : le dé s'assombrit
    const { mats, edge, scan } = r
    for (const m of mats.values()) { m.opacity = fade; m.emissiveIntensity = (k.glow * (1 + (k.settle ?? 0) * stop) + crit) * dark; m.color.setScalar(dark) }
    const d = 1 - 0.65 * stop // dé écarté : assombri à l'arrêt ; dé gardé : contour qui apparaît
    r.dim?.setValues({ opacity: fade * (1 - 0.35 * stop), emissiveIntensity: k.glow * d }); r.dim?.color.setScalar(d)
    r.outline?.setValues({ opacity: 0.9 * stop * fade })
    edge?.setValues({ opacity: fade * (t < 0.45 ? (Math.sin(t * 60) > 0 ? 1 : 0.4) : 0.9) }) // fil de fer qui grésille au scan
    scan?.set(scan.normal, t < 0.45 ? y - 0.8 + 1.7 * clamp01(t / 0.45) : 1e3) // apparition en scan, de bas en haut
    const fx = r.fx
    if (!fx || t < 0) return
    fx.scale((state.size.height * state.viewport.dpr) / (2 * Math.tan(THREE.MathUtils.degToRad(35 / 2)))) // px par unité à distance 1
    const at = (i: number) => meshes.current[i]?.position
    if (k.trail && t < ROLL) { // traînée pendant le roulé
      L.acc += k.trail.n * r.share * r.items.length * dt
      for (; L.acc >= 1; L.acc--) { const q = at(Math.floor(Math.random() * r.items.length)); if (q) fx.spawn(k.trail, q.x, q.y, q.z, 1) }
    }
    for (; L.bounce < BOUNCES.length && t >= BOUNCES[L.bounce]; L.bounce++) { // étincelles aux rebonds
      if (k.bounce) r.items.forEach((_, i) => { const q = at(i); if (q && Math.random() < k.bounce!.n * r.share) fx.spawn(k.bounce!, q.x, 0.05, q.z, Math.max(1, Math.round(k.bounce!.n * r.share))) })
    }
    const q0 = at(r.main) // dé seul, ou dé gardé
    if (!L.hit && t >= ROLL && q0) {
      L.hit = true
      if (r.outcome === 'critique') {
        fx.spawn(CRIT_BURST(k), q0.x, 0.4, q0.z, 24); fx.spawn(CRIT_FLASH(k), q0.x, 0.4, q0.z, 1)
      }
      if (r.outcome) {
        // bandeau sous le total, ou au-dessus du dé s'il n'y a pas la place
        const el = state.gl.domElement.closest('[data-tray]')?.querySelector<HTMLElement>(`[data-crit="${roll.id}"]`)
        const top = (z: number) => ((1 - new THREE.Vector3(0, 0, z).project(state.camera).y) / 2) * state.size.height
        if (el) el.style.top = `${top(r.z0 + 2.1) + 50 < state.size.height ? top(r.z0 + 2.1) : top(r.z0 - 1.5)}px`
      }
    }
    if (r.outcome === 'echec' && q0 && t >= ROLL && t < ROLL + 1.2 && Math.random() < FAIL_SMOKE.n * dt) fx.spawn(FAIL_SMOKE, q0.x + (Math.random() - 0.5) * 0.6, 0.3, q0.z, 1)
    if (k.halo) r.items.forEach((_, i) => { const q = at(i); if (q) fx.halo(i, q.x, q.y, q.z, k.halo!, k.haloSize! * (1 + 0.5 * (k.settle ?? 0) * stop), (0.35 + 0.25 * stop) * fade * (r.dim && i !== r.keep ? 1 - 0.8 * stop : 1)) })
    fx.update(dt, fade)
  })

  if (!r.items.length) return null
  return (
    <>
      {r.items.map((d, i) => (
        <mesh key={i} ref={el => { meshes.current[i] = el }} geometry={d.geometry} material={d.material} position-y={20} visible={false}>
          {r.edge && <lineSegments geometry={dieEdges(d.kind)} material={r.edge} renderOrder={1} scale={1.002} />}
          {r.outline && i === r.keep && <mesh geometry={d.geometry} material={r.outline} scale={1.14} /* faces arrière agrandies : contour */ />}
        </mesh>
      ))}
      {r.fx && <primitive object={r.fx.points} />}
      {r.outcome === 'critique' && <Shock x={r.items[r.main].x} z={r.items[r.main].z} t0={roll.t0} color={k.burst} />}
      <Total text={totalText(roll.values, roll.mod, r.keep)} t0={roll.t0} z={r.z0 + (r.rows - 1) * GAP + 1.1} />
    </>
  )
}

// Bandeaux de résultat (un seul dé) : réussite en bleu Système, échec en rouge sombre.
const BANNER = {
  critique: { text: 'RÉUSSITE CRITIQUE', accent: '#7cc7ff', ink: '#e6f6ff', glow: '#4cc9f0' },
  echec: { text: 'ÉCHEC CRITIQUE', accent: '#c2414b', ink: '#ffdcd8', glow: '#8f1d24' },
}
/** Bandeau « RÉUSSITE CRITIQUE » / « ÉCHEC CRITIQUE » façon fenêtre Système, en DOM (police et cadre de l'appli), au-dessus du calque. */
function CritBanner({ id, t0, outcome }: { id: number; t0: number; outcome: 'critique' | 'echec' }) {
  const b = BANNER[outcome]
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const delay = Math.max(0, (t0 + ROLL - performance.now() / 1000) * 1000)
    const a = ref.current?.animate([
      { opacity: 0, transform: 'scale(1.15)', letterSpacing: '.8em' },
      { opacity: 1, transform: 'scale(1)', letterSpacing: '.4em', offset: 0.06 },
      { opacity: 1, transform: 'scale(1)', letterSpacing: '.4em', offset: 0.85 },
      { opacity: 0, transform: 'scale(1)', letterSpacing: '.4em' },
    ], { duration: (HOLD + FADE) * 1000, delay, fill: 'both', easing: 'ease-out' })
    return () => a?.cancel()
  }, [t0])
  return (
    <div ref={ref} data-crit={id} className="sys absolute left-1/2 top-[16%] -translate-x-1/2 -translate-y-1/2 px-8 py-2 text-center whitespace-nowrap opacity-0" style={{ '--accent': b.accent } as CSSProperties}>
      <div className="text-[10px] font-bold tracking-[.3em] uppercase" style={{ color: b.accent }}>Système</div>
      <div className="text-3xl font-bold pl-[.4em]" style={{ color: b.ink, textShadow: `0 0 14px ${b.glow}` }}>{b.text}</div>
    </div>
  )
}

let preloaded = false
/** Sons du jet, programmés d'un coup sur l'horloge audio : départ, rebonds, résultat. */
function rollSounds(r: Omit<Roll, 'slot'>, now: number) {
  if (!splitRoll(r.sides, r.values[0] ?? 0)) return // aucun dé à l'écran
  if (!preloaded) { preloaded = true; preloadDice() }
  const d = Math.max(0, r.t0 - now)
  playDice('lancer', r.skin, d)
  if (r.skin === 'systeme') playDice('systeme', r.skin, d)
  for (const b of BOUNCES) playDice('rebond', r.skin, d + b)
  const o = rollOutcome(r.sides, r.values, r.kept)
  if (o === 'critique') { playDice('critique', r.skin, d + ROLL); playDice('systeme', r.skin, d + ROLL) }
  if (o === 'echec') playDice('echec', r.skin, d + ROLL)
}

type DiceIn = { id: number; sides: number; values: number[]; mod: number; skin?: DiceSkin; kept?: number }

/** Calque des dés : au-dessus de la carte (2D ou 3D), sous les panneaux, n'intercepte pas la souris. N'anime que les jets reçus après le montage. */
export function DiceTray({ log }: { log: LogEntry[] }) {
  const seen = useRef<number | null>(null)
  const [rolls, setRolls] = useState<Roll[]>([])
  const [keep, setKeep] = useState(false) // démo (dev) : canvas gardé, opaque, pour l'enregistrement
  const [live, setLive] = useState(false) // contexte WebGL gardé après le 1er jet : shaders et textures compilés une fois (sinon à-coup ~200 ms par jet)
  const [add] = useState(() => (fresh: DiceIn[]) => {
    const now = performance.now() / 1000
    const added = fresh.map((e, i) => ({ ...e, skin: e.skin ?? 'classique', t0: now + i * 0.25 }))
    added.forEach(r => rollSounds(r, now))
    setLive(l => l || (warmAtlases(), true))
    setRolls(rs => [...rs, ...added.map((r, i) => ({ ...r, slot: (rs.length + i) % 3 }))]) // jet seul : emplacement du haut, son total reste visible
  })
  useEffect(() => {
    const last = log.reduce((m, e) => Math.max(m, e.id), 0)
    const after = seen.current
    seen.current = Math.max(after ?? 0, last)
    if (after === null) return // premier rendu : on ne rejoue pas l'historique
    const fresh = log.filter(e => e.id > after && e.dice)
    if (fresh.length) add(fresh.map(e => ({ id: e.id, ...e.dice! })))
  }, [log, add])

  useEffect(() => {
    if (!import.meta.env.DEV) return // éliminé du build : démo pour enregistrer une vidéo (MediaRecorder)
    let id = -1
    const w = window as unknown as { __diceDemo?: object }
    w.__diceDemo = {
      roll: (sides: number, values: number[], skin: DiceSkin = 'classique', kept?: number) => add([{ id: id--, sides, values, mod: 0, skin, kept }]),
      keep: (on: boolean) => setKeep(on),
    }
    return () => { delete w.__diceDemo }
  }, [add])

  if (!live && !keep) return null // pas de contexte WebGL tant qu'aucun dé n'a roulé
  return (
    <div className="absolute inset-0 pointer-events-none" aria-hidden data-tray>
      <Canvas key={keep ? 'demo' : 'jeu'} style={{ pointerEvents: 'none' }} /* R3F met pointer-events:auto sur son conteneur : le plateau gardé bloquerait la carte */ frameloop={rolls.length || keep ? 'always' : 'demand'} camera={{ position: CAMERA, fov: 35 }} gl={keep ? { preserveDrawingBuffer: true } : undefined}
        onCreated={({ camera, gl }) => { camera.lookAt(0, 0, 0); gl.localClippingEnabled = true; gl.domElement.dataset.dice = '' }}>
        {keep && <color attach="background" args={['#05070b']} />}
        <ambientLight intensity={1.1} />
        <directionalLight position={LIGHT} intensity={3.2} />
        {rolls.map(r => <RollView key={r.id} roll={r} done={id => setRolls(rs => rs.filter(x => x.id !== id))} />)}
      </Canvas>
      {rolls.map(r => { const o = rollOutcome(r.sides, r.values, r.kept); return o && <CritBanner key={r.id} id={r.id} t0={r.t0} outcome={o} /> })}
    </div>
  )
}

// ——— Aperçu du sélecteur ———

const PREVIEW_CAM = new THREE.Vector3(...CAMERA).normalize().multiplyScalar(3.6).toArray()
const PREVIEW_REST = restQuaternion('d20', '20')

function PreviewDie({ skin }: { skin: DiceSkin }) {
  const k = SKINS[skin]
  const mesh = useRef<THREE.Mesh>(null), halo = useRef<THREE.SpriteMaterial>(null)
  const model = dieModel('d20')
  const mats = useMemo(() => model.labels.map(l => faceMaterial(skin, l)), [model, skin])
  const edge = useMemo(() => edgeMaterial(SKINS[skin]), [skin])
  useEffect(() => () => { mats.forEach(m => m.dispose()); edge?.dispose() }, [mats, edge])
  const invalidate = useThree(s => s.invalidate)
  useEffect(() => { const id = setInterval(invalidate, 1000 / 30); return () => clearInterval(id) }, [invalidate]) // 30 i/s suffisent
  const [spin] = useState(() => ({ y: new THREE.Vector3(0, 1, 0), q: new THREE.Quaternion() }))
  useFrame(() => {
    const t = performance.now() / 1000
    mesh.current?.quaternion.copy(spin.q.setFromAxisAngle(spin.y, t * 0.6)).multiply(PREVIEW_REST)
    if (halo.current) halo.current.opacity = 0.45 + 0.15 * Math.sin(t * 2)
  })
  return (
    <>
      <mesh ref={mesh} geometry={model.geometry} material={mats}>
        {edge && <lineSegments geometry={dieEdges('d20')} material={edge} scale={1.002} />}
      </mesh>
      {k.halo && (
        <sprite scale={k.haloSize! * 1.1}>
          <spriteMaterial ref={halo} map={glowTexture()} color={k.halo} blending={THREE.AdditiveBlending} depthWrite={false} transparent toneMapped={false} />
        </sprite>
      )}
    </>
  )
}

/** Petit aperçu 3D d'un skin (d20 qui tourne, avec sa lueur). Un seul monté à la fois ; suit `skin` sans recréer le canvas. */
export function DicePreview({ skin }: { skin: DiceSkin }) {
  return (
    <Canvas dpr={1} frameloop="demand" style={{ width: 120, height: 120 }} camera={{ position: PREVIEW_CAM as [number, number, number], fov: 35 }}
      onCreated={({ camera }) => camera.lookAt(0, 0, 0)}>
      <ambientLight intensity={1.1} />
      <directionalLight position={LIGHT} intensity={3.2} />
      <PreviewDie skin={skin} />
    </Canvas>
  )
}
