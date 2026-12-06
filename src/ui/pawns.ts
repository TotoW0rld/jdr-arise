// Pions 3D sans React : animation par pion (mixer, clips partagés), pose des objets portés, et `Motion` (mouvement de tous
// les pions, un seul useFrame dans `PawnMotion`). Composants dans Pawn3D.tsx ; voir docs/carte.md.
import type { RefObject } from 'react'
import * as THREE from 'three'
import { itemModel, type ItemKind } from '../game/items'
import type { Character, Fx, LogEntry, Slot, Token } from '../game/types'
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

// --- Objets portés (items.ts) : accrochés à un os des personnages prédéfinis (squelette commun), voir docs/carte.md ---
/** Os de chaque emplacement porté (casque : aucun modèle pour l'instant). */
export const HOLD: Partial<Record<Slot, string>> = { mainD: 'hand_r', mainG: 'hand_l', casque: 'head' }
/** Objets 3D portés par un personnage : os, fichier (public/), arme ou bouclier. */
export function heldItems(c: Character | null | undefined) {
  const out: { bone: string; file: string; kind: ItemKind }[] = []
  for (const [slot, bone] of Object.entries(HOLD) as [Slot, string][]) {
    const d = itemModel(c?.equipment[slot]?.model)
    if (d) out.push({ bone, file: d.file, kind: d.kind })
  }
  return out
}
/**
 * Pose de l'objet dans son os, une par os (convention des fichiers : docs/donnees.md « Objets 3D »). Calculée hors ligne sur la
 * pose d'attente (Idle_Loop, t = 0) du squelette commun : +Y de l'objet vers le haut penché de 15° vers l'avant, +Z vers l'extérieur
 * du bras (main gauche = cible miroir). Le point de prise (`p`, m) est dans le poing, côté paume.
 * shortcut: casque sans pose calée (identité sur `head`), à caler avec le premier modèle de casque
 * shortcut: une pose par os pour toutes les poses : Sword_Attack est faite pour une prise le long de ±Z de la main (la lame balaie vers
 *   l'avant au lieu de trancher), à corriger par une pose par clip (ou animations d'arme) si le coup d'épée se voit mal
 */
const GRIP: Record<string, { q: THREE.Quaternion; p: THREE.Vector3 }> = {
  hand_r: { q: new THREE.Quaternion(-0.6576, -0.3269, -0.6472, -0.2045).normalize(), p: new THREE.Vector3(-0.035, 0.08, 0) },
  hand_l: { q: new THREE.Quaternion(0.8006, -0.3171, -0.4786, 0.1715).normalize(), p: new THREE.Vector3(0.035, 0.08, 0) },
}
/** Place `obj` (enfant de `bone`) dans la main, à sa taille réelle (échelle du squelette compensée jusqu'à `root`). */
export function grip(obj: THREE.Object3D, bone: THREE.Object3D, root: THREE.Object3D) {
  const g = GRIP[bone.name]
  if (g) { obj.quaternion.copy(g.q); obj.position.copy(g.p) }
  let k = 1
  for (let n: THREE.Object3D | null = bone; n && n !== root.parent; n = n.parent) k *= n.scale.y
  obj.scale.setScalar(1 / k)
}
/** Matériaux émissifs des objets portés (cristal du bâton) : pulsation dans `Motion.step` (un uniforme, aucun coût de rendu). */
export const GLOWS = new Set<THREE.MeshStandardMaterial>()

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
  /** Pions qui tiennent une arme 3D (`heldItems`) : `attack` joue Sword_Attack, sinon Punch_Cross (mains vides, bouclier seul, monstre). */
  private armed = new Set<string>()
  /** Orientation voulue d'un pion à l'arrêt (vers sa cible), oubliée au premier pas. */
  private face = new Map<string, number>()
  /** Dernier id du journal déjà vu ; null avant le premier `sync` (rien n'est rejoué au montage). */
  private seen: number | null = null
  sync(tokens: Token[], drag: { id: string; x: number; y: number } | null, turn: string | undefined, party: string[], dead: Set<string>, armed: Set<string>, log: LogEntry[]) {
    const now = performance.now() / 1000
    for (const t of tokens) track(this.walkers, t, now)
    prune(this.walkers, tokens)
    this.drag = drag
    this.turn = turn
    this.party = party
    this.dead = dead
    this.armed = armed
    this.fx(tokens, log)
  }
  /**
   * Nouvelles entrées du journal (id > dernier vu) : leurs `fx` mis en file sur le rig du pion. Coup (hit) : Hit_Chest ou Hit_Head
   * selon la parité de l'id (même choix sur tous les écrans). Attaque, coup de poing, sort : le pion se tourne vers le premier pion
   * touché (`hit`) dans les entrées suivantes. `attack` sans arme 3D en main → coup de poing. Pion sans rig (statique, pas encore
   * chargé) ou mort : rien.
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
        for (const s of fx === 'hit' ? [e.id % 2 ? 'hitHead' as const : 'hitChest' as const] : SHOTS[fx === 'attack' && !this.armed.has(tokenId) ? 'punch' : fx]) {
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
    const p = 1 + 0.35 * Math.sin(t * 2.2)
    for (const m of GLOWS) m.emissiveIntensity = m.userData.glow * p
  }
}
