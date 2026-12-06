// Pions 3D sans React : animation par pion (mixer, clips partagés), bâton du mage fait en code, et `Motion` (mouvement de tous
// les pions, un seul useFrame dans `PawnMotion`). Composants dans Pawn3D.tsx ; voir docs/carte.md.
import type { RefObject } from 'react'
import * as THREE from 'three'
import type { Fx, LogEntry, Token } from '../game/types'
import { SHADOW, shadowDirty } from './Decor3D'
import { clipOf, prune, stepWalker, track, type Clip, type Walker } from './walk'

/** Fondu entre deux animations (s) ; retour de la mort vers l'attente quand le pion est relevé. */
const FADE = 0.2, REVIVE = 0.6
/** Animations jouées une fois (combat, `LogEntry.fx`), puis retour à la boucle en cours ; `death` = état (PV ≤ 0), figée à la fin. */
export type Shot = 'spellIn' | 'spell' | 'attack' | 'punch' | 'hitChest' | 'hitHead' | 'interact' | 'death'
const SHOTS: Record<Exclude<Fx, 'hit'>, Shot[]> = { spell: ['spellIn', 'spell'], attack: ['attack'], punch: ['punch'], interact: ['interact'] }
export type Clips = Partial<Record<Clip | Shot, THREE.AnimationClip>>
/**
 * Animation d'un pion : un mixer par pion monté, clips partagés. `cur` = boucle jouée (null pendant une animation unique) ;
 * `shots` = animations uniques en attente, `shotEnd` = fin de celle en cours (s) ; `dead` = pose de mort (null : pas encore vu).
 */
export type Rig = {
  mixer: THREE.AnimationMixer; clips: Clips; cur: Clip | null; act: THREE.AnimationAction | null
  shots: THREE.AnimationClip[]; shotEnd: number; dead: boolean | null
}
export function play(r: Rig, c: Clip, fade = FADE) {
  if (r.cur === c) return
  r.cur = c
  const clip = r.clips[c] ?? r.clips.idle
  if (!clip) return
  const next = r.mixer.clipAction(clip)
  if (next === r.act) return
  next.reset().fadeIn(r.act ? fade : 0).play()
  if (!r.act) next.time = Math.random() * clip.duration // premier clip : les pions ne respirent pas ensemble
  r.act?.fadeOut(fade)
  r.act = next
}
/** Joue `clip` une fois (fondu FADE, figé sur sa dernière image) ; `jump` = directement la dernière image (mort déjà là au montage). */
function once(r: Rig, clip: THREE.AnimationClip, now: number, jump = false) {
  const a = r.mixer.clipAction(clip)
  a.reset().setLoop(THREE.LoopOnce, 1).clampWhenFinished = true
  if (a !== r.act) { a.fadeIn(jump || !r.act ? 0 : FADE); r.act?.fadeOut(jump ? 0 : FADE) }
  a.play()
  if (jump) a.time = clip.duration
  r.act = a
  r.cur = null
  r.shotEnd = now + clip.duration - FADE // le retour à la boucle se fond dans la fin du clip
}

// --- Bâton du mage : fait en code, géométries et matériaux créés une fois, cristal qui pulse (pas de lumière : sprite additif) ---
const STAFF_LEN = 1.65, GRIP = 0.85 // longueur (m), main à 0,85 m du bas (mains à ~0,9 m en attente : le bout frôle le sol)
const SHAFT = new THREE.CylinderGeometry(0.017, 0.024, STAFF_LEN, 7).translate(0, STAFF_LEN / 2 - GRIP, 0)
const FERRULE = new THREE.ConeGeometry(0.026, 0.07, 7).rotateX(Math.PI).translate(0, -GRIP - 0.03, 0)
const COLLAR = new THREE.CylinderGeometry(0.02, 0.034, 0.1, 7).translate(0, STAFF_LEN - GRIP + 0.03, 0)
const GEM = new THREE.OctahedronGeometry(0.055).scale(1, 2.1, 1).translate(0, STAFF_LEN - GRIP + 0.17, 0)
const WOOD = new THREE.MeshStandardMaterial({ color: '#3a2618', roughness: 0.75 })
const METAL = new THREE.MeshStandardMaterial({ color: '#8d939c', metalness: 0.85, roughness: 0.35 })
const GLOW = new THREE.MeshStandardMaterial({ color: '#3fc8f0', emissive: '#12a6ff', emissiveIntensity: 1.3, roughness: 0.15 })
let haloTex: THREE.Texture | null = null
const HALO = new THREE.SpriteMaterial({ color: '#59d8ff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })
export function makeStaff() {
  if (!haloTex) {
    const cv = document.createElement('canvas')
    cv.width = cv.height = 64
    const c = cv.getContext('2d')!, g = c.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = g; c.fillRect(0, 0, 64, 64)
    haloTex = HALO.map = new THREE.CanvasTexture(cv)
    HALO.needsUpdate = true
  }
  const s = new THREE.Group()
  for (const [geo, mat] of [[SHAFT, WOOD], [FERRULE, METAL], [COLLAR, METAL], [GEM, GLOW]] as const) {
    const m = new THREE.Mesh(geo, mat)
    m.castShadow = mat !== GLOW
    m.raycast = () => null
    s.add(m)
  }
  const halo = new THREE.Sprite(HALO)
  halo.position.y = STAFF_LEN - GRIP + 0.17
  halo.scale.setScalar(0.42)
  halo.raycast = () => null
  s.add(halo)
  return s
}
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), sv = new THREE.Vector3()
/** Tient le bâton (enfant de l'os de la main) vertical dans la pose actuelle, à l'échelle du monde ; il suit ensuite la main. */
export function upright(staff: THREE.Object3D, body: THREE.Object3D) {
  const hand = staff.parent!
  hand.updateWorldMatrix(true, false)
  body.updateWorldMatrix(true, false)
  staff.quaternion.copy(hand.getWorldQuaternion(qa).invert().multiply(body.getWorldQuaternion(qb)))
  staff.scale.setScalar(1 / hand.getWorldScale(sv).y) // pion et carte à l'échelle 1 : bâton en mètres
  staff.position.set(-0.035, 0.08, 0) // dans le poing : +Y local vers les doigts, paume côté −X (mètres)
}

type Cell = { x: number; y: number } | null
/**
 * Mouvement des pions 3D, partagé par Map3D et `PawnMotion` (pas de rendu React par image). Coordonnées en cases.
 * `sync` (Map3D, après chaque rendu) : marcheurs suivant `Token.walk`, glisser du MJ, pion du tour, groupe ; `step` (un seul useFrame) :
 * position affichée (glisser, sinon marcheur), orientation adoucie vers le pas en cours, animation selon le mode, lumière du tour,
 * barycentre affiché du groupe pour la caméra qui suit (`at`, `partyMoving`), pulsation du cristal. Aucune allocation par image.
 */
export class Motion {
  walkers = new Map<string, Walker>()
  groups = new Map<string, THREE.Group>()
  rigs = new Map<string, Rig>()
  light: RefObject<THREE.PointLight | null> = { current: null }
  at = new THREE.Vector3()
  partyMoving = false
  private drag: { id: string; x: number; y: number } | null = null
  private turn?: string
  private party: string[] = []
  private hover: ((c: Cell) => void) | null = null
  private walking = false
  private tick = 0
  private dead = new Set<string>()
  /** Orientation voulue d'un pion à l'arrêt (vers sa cible), oubliée au premier pas. */
  private face = new Map<string, number>()
  /** Dernier id du journal déjà vu ; null avant le premier `sync` (rien n'est rejoué au montage). */
  private seen: number | null = null
  sync(tokens: Token[], drag: { id: string; x: number; y: number } | null, turn: string | undefined, party: string[], dead: Set<string>, log: LogEntry[]) {
    const now = performance.now() / 1000
    for (const t of tokens) track(this.walkers, t, now)
    prune(this.walkers, tokens)
    this.drag = drag
    this.turn = turn
    this.party = party
    this.dead = dead
    this.fx(tokens, log)
  }
  /**
   * Nouvelles entrées du journal (id > dernier vu) : leurs `fx` mis en file sur le rig du pion. Coup (hit) : Hit_Chest ou Hit_Head
   * selon la parité de l'id (même choix sur tous les écrans). Attaque, coup de poing, sort : le pion se tourne vers le premier pion
   * touché (`hit`) dans les entrées suivantes. Pion sans rig (statique, pas encore chargé) ou mort : rien.
   */
  private fx(tokens: Token[], log: LogEntry[]) {
    const last = log.length ? log[log.length - 1].id : 0
    if (this.seen === null || last <= this.seen) { this.seen = Math.max(this.seen ?? 0, last); return }
    const fresh = log.filter(e => e.id > this.seen! && e.fx)
    this.seen = last
    fresh.forEach((e, i) => {
      for (const { tokenId, fx } of e.fx!) {
        const r = this.rigs.get(tokenId)
        if (!r || r.dead || r.shots.length > 3) continue
        for (const s of fx === 'hit' ? [e.id % 2 ? 'hitHead' as const : 'hitChest' as const] : SHOTS[fx]) {
          const clip = r.clips[s]
          if (clip) r.shots.push(clip)
        }
        if (fx === 'hit' || fx === 'interact') continue
        const hit = fresh.slice(i + 1).flatMap(n => n.fx ?? []).find(f => f.fx === 'hit' && f.tokenId !== tokenId)
        const a = tokens.find(t => t.id === tokenId), b = hit && tokens.find(t => t.id === hit.tokenId)
        if (a && b && (a.x !== b.x || a.y !== b.y)) this.face.set(tokenId, Math.atan2(b.x - a.x, b.y - a.y))
      }
    })
  }
  /** Ref du groupe d'un pion (callback ref de React 19, avec nettoyage). */
  pawn(id: string, g: THREE.Group | null) {
    if (!g) return
    this.groups.set(id, g)
    return () => { if (this.groups.get(id) === g) this.groups.delete(id) }
  }
  /** Case survolée → aperçu du chemin (`PathPreview` s'abonne). */
  aim(c: Cell) { this.hover?.(c) }
  listen(f: ((c: Cell) => void) | null) { this.hover = f }
  step(t: number, dt: number) {
    const now = performance.now() / 1000
    let moving = false, n = 0
    this.partyMoving = false
    this.at.set(0, 0, 0)
    for (const [id, g] of this.groups) {
      const w = this.walkers.get(id)
      if (!w) continue
      const was = w.moving
      if (stepWalker(w, now)) moving = true
      const d = this.drag?.id === id ? this.drag : null
      const x = (d ? d.x : w.x) + 0.5, z = (d ? d.y : w.y) + 0.5
      g.position.set(x, 0, z)
      const r = this.rigs.get(id), dead = this.dead.has(id)
      if (w.moving) this.face.delete(id)
      const aim = dead ? undefined : w.moving ? Math.atan2(w.dx, w.dy) : this.face.get(id)
      if (aim !== undefined) {
        const a = aim - w.yaw
        w.yaw += Math.atan2(Math.sin(a), Math.cos(a)) * Math.min(1, dt * 10)
      }
      g.rotation.y = w.yaw
      if (r) {
        // mort = état : Death01 figée (directement la dernière image si déjà mort au montage), plus rien d'autre ; relevé : fondu vers la boucle
        if (dead !== r.dead) {
          r.shots.length = 0
          if (dead && r.clips.death) once(r, r.clips.death, now, r.dead === null)
          else if (r.dead) { r.cur = null; play(r, clipOf(w, now), REVIVE) }
          r.dead = dead
        }
        if (!dead && now >= r.shotEnd) {
          const next = r.shots.shift()
          if (next) once(r, next, now)
          else play(r, clipOf(w, now))
        }
        r.mixer.update(dt) // shortcut: mixers avancés même hors champ, sauter les pions hors du frustum si beaucoup de pions
      }
      if (id === this.turn) this.light.current?.position.set(x, 1.6, z)
      if (this.party.includes(id)) { this.at.x += x; this.at.z += z; n++; this.partyMoving ||= was } // was : la dernière image compte
    }
    if (n) this.at.divideScalar(n)
    // Ombres des pions qui marchent : une image sur quatre (~15 recalculs/s ; la carte d'ombre d'un grand village coûte 5 à 8 ms), puis à l'arrivée.
    // shortcut: ombre d'un pion qui marche en retard d'1/8 de case (1/4 en course), ombre propre aux pions (disque, lumière dédiée) si ça se voit
    // shortcut: ombre de l'attente animée jamais recalculée à l'arrêt, à rafraîchir lentement si des pions animés immobiles se voient mal
    if (moving && ++this.tick % 4 === 0) SHADOW.frames = Math.max(SHADOW.frames, 1)
    else if (!moving && this.walking) shadowDirty()
    this.walking = moving
    const p = Math.sin(t * 2.2)
    GLOW.emissiveIntensity = 1.3 + 0.45 * p
    HALO.opacity = 0.55 + 0.2 * p
  }
}
