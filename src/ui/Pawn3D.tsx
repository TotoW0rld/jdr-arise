// Pions 3D : figurines (.glb importés ou personnages prédéfinis `perso:<id>`), animations partagées, objets portés,
// mouvement le long des chemins (`Token.walk`, un seul useFrame pour tous les pions) et aperçu du chemin au survol. Voir docs/carte.md.
import { Html, useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { Suspense, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { ANIMS_FILE, type CharacterId } from '../game/characters'
import { reachable } from '../game/path'
import type { MapDef, MoveMode, Token } from '../game/types'
import { Guard, shadowDirty } from './Decor3D'
import { GLOWS, grip, Motion, play, type Clips, type heldItems, type Rig, type Shot } from './pawns'
import { PATH_BAD, PATH_COLOR, planPath, type Clip } from './walk'

const ANIMS_URL = import.meta.env.BASE_URL + ANIMS_FILE
const noRay = () => null
/** Zone de clic invisible d'une figurine (rayon 0,35 case, hauteur de la figurine). */
const HIT = new THREE.CylinderGeometry(0.35, 0.35, 1, 8).translate(0, 0.5, 0)

// Noms des clips de characters/anims.glb (Universal Animation Library de Quaternius), du préféré au repli.
// shortcut: vitesse des clips non calée sur WALK_SPEED (pieds qui glissent un peu), caler timeScale si ça se voit
const CLIP_NAMES: Record<Clip | Shot, string[]> = {
  idle: ['Idle_Loop'], walk: ['Walk_Loop'], run: ['Jog_Fwd_Loop', 'Sprint_Loop'], sneak: ['Crouch_Fwd_Loop', 'Walk_Loop'], crouch: ['Crouch_Idle_Loop', 'Idle_Loop'],
  spellIn: ['Spell_Simple_Enter'], spell: ['Spell_Simple_Shoot'], attack: ['Sword_Attack', 'Punch_Cross'], punch: ['Punch_Cross'],
  hitChest: ['Hit_Chest'], hitHead: ['Hit_Head', 'Hit_Chest'], interact: ['Interact'], death: ['Death01'],
}
const tables = new WeakMap<THREE.AnimationClip[], Clips>()
/** Clips par rôle (mêmes objets AnimationClip pour tous les pions : seul le mixer est propre au pion). */
function clipTable(all: THREE.AnimationClip[]): Clips {
  let t = tables.get(all)
  if (!t) {
    t = {}
    for (const k of Object.keys(CLIP_NAMES) as (Clip | Shot)[]) t[k] = CLIP_NAMES[k].map(n => all.find(c => c.name === n)).find(Boolean)
    tables.set(all, t)
  }
  return t
}
const fitCache = new WeakMap<THREE.Object3D, boolean>()
/** Le modèle a-t-il les os des pistes (≥ 80 % des pistes de l'attente) ? Testé une fois par modèle chargé. */
function fits(scene: THREE.Object3D, idle?: THREE.AnimationClip) {
  let ok = fitCache.get(scene)
  if (ok === undefined) {
    const names = new Set<string>()
    scene.traverse(o => { names.add(o.name) })
    const tracks = idle?.tracks ?? []
    ok = tracks.length > 0 && tracks.filter(t => names.has(THREE.PropertyBinding.parseTrackName(t.name).nodeName)).length >= tracks.length * 0.8
    fitCache.set(scene, ok)
  }
  return ok
}

/**
 * Figurine clonée pour ce pion (`SkeletonUtils.clone`, géométries et matériaux partagés entre clones ; matériaux clonés seulement
 * pour estomper un mort importé ; un prédéfini mort joue Death01, `Motion.step`). Prédéfini : taille réelle (1 case = 1 m, pieds à 0) ; sinon échelle auto (tient dans 0,85 case, 1,6 de haut
 * au plus), posée au sol et centrée.
 * Animée si ses os correspondent aux clips (`Animate`, chargé à part : sans animations, la figurine reste statique).
 * `held` : objets portés (prédéfinis seulement), chacun chargé à part (`Held`) : la figurine s'affiche sans attendre ses objets.
 */
export function Figure({ url, preset, dead, label, id, rigs, held }: {
  url: string; preset: CharacterId | null; dead: boolean; label: (h: number) => ReactNode; id: string; rigs: Map<string, Rig>
  held: ReturnType<typeof heldItems>
}) {
  const { scene } = useGLTF(url)
  const fade = dead && !preset // pas de nouveau clone à la mort d'un prédéfini : le mixer garderait sinon l'ancien
  const [w, o, h, mats] = useMemo(() => {
    const o = cloneSkinned(scene)
    const mats: THREE.Material[] = []
    o.traverse(m => {
      if (!(m instanceof THREE.Mesh)) return
      m.castShadow = true
      m.raycast = noRay // clic : cylindre HIT ci-dessous (lancer un rayon sur 35 k triangles animés à chaque survol coûte cher et rate souvent)
      if (!fade) return
      m.material = (Array.isArray(m.material) ? m.material : [m.material]).map((x: THREE.Material) => {
        const c = x.clone()
        Object.assign(c, { transparent: true, opacity: 0.35 })
        mats.push(c)
        return c
      })
      if (m.material.length === 1) m.material = m.material[0]
    })
    o.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(o), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3())
    const k = preset ? 1 : Math.min(0.85 / (Math.max(size.x, size.z) || 1), 1.6 / (size.y || 1))
    const w = new THREE.Group()
    w.add(o)
    w.scale.setScalar(k)
    if (!preset) w.position.set(-c.x * k, -box.min.y * k, -c.z * k)
    return [w, o, size.y * k, mats] as const
  }, [scene, fade, preset])
  useLayoutEffect(() => () => mats.forEach(m => m.dispose()), [mats])
  useLayoutEffect(shadowDirty, [w])
  return (
    <>
      <primitive object={w} />
      <mesh geometry={HIT} scale-y={h} visible={false} />
      {label(h)}
      <Guard fallback={null}><Animate scene={scene} root={o} id={id} rigs={rigs} /></Guard>
      {held.map(it => (
        <Guard key={it.bone + it.file} fallback={null}>
          <Suspense fallback={null}><Held url={import.meta.env.BASE_URL + it.file} root={o} bone={it.bone} /></Suspense>
        </Guard>
      ))}
    </>
  )
}

/**
 * Objet porté (`items.ts`) : clone léger du .glb (géométries et matériaux partagés par tous les pions), accroché à l'os `bone` de la
 * figurine (`grip`). Téléchargé seulement quand un pion affiché le porte ; démonté (déséquipé, pion caché) → retiré de l'os.
 */
function Held({ url, root, bone }: { url: string; root: THREE.Object3D; bone: string }) {
  const { scene } = useGLTF(url)
  const obj = useMemo(() => {
    const c = scene.clone()
    c.traverse(m => {
      if (!(m instanceof THREE.Mesh)) return
      m.castShadow = true
      m.raycast = noRay
      const mat = m.material
      if (mat instanceof THREE.MeshStandardMaterial && mat.emissiveIntensity > 0 && mat.emissive.getHex()) {
        mat.userData.glow ??= mat.emissiveIntensity
        GLOWS.add(mat)
      }
    })
    return c
  }, [scene])
  useLayoutEffect(() => {
    const b = root.getObjectByName(bone)
    if (!b) return
    grip(obj, b, root)
    b.add(obj)
    shadowDirty()
    return () => { b.remove(obj); shadowDirty() }
  }, [obj, root, bone])
  return null
}

/** Branche le mixer du pion (s'il a les bons os). Les clips se chargent à la demande. */
function Animate({ scene, root, id, rigs }: {
  scene: THREE.Object3D; root: THREE.Object3D; id: string; rigs: Map<string, Rig>
}) {
  const { animations } = useGLTF(ANIMS_URL)
  useLayoutEffect(() => {
    const clips = clipTable(animations)
    if (!fits(scene, clips.idle)) return
    const rig: Rig = { mixer: new THREE.AnimationMixer(root), clips, cur: null, act: null, shots: [], shotEnd: 0, dead: null }
    play(rig, 'idle')
    rigs.set(id, rig)
    return () => { rig.mixer.stopAllAction(); rig.mixer.uncacheRoot(root); if (rigs.get(id) === rig) rigs.delete(id) }
  }, [animations, scene, root, id, rigs])
  return null
}

export function PawnMotion({ m }: { m: Motion }) {
  useFrame(({ clock }, dt) => m.step(clock.elapsedTime, dt))
  return null
}

const DOT = new THREE.CircleGeometry(0.12, 14).rotateX(-Math.PI / 2)
const SQUARE = new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2)
const mx = new THREE.Matrix4()
/**
 * Aperçu du clic-chemin : pastilles sur les cases (couleur du mode, rouge si refusé, une seule rouge si impossible), coût / PM près
 * de la dernière, et en combat les cases atteignables. Recalculé quand la case survolée change (`Motion.aim`, appelé par Map3D) ou l'état.
 */
/** Aperçu de portée : cases teintées (`rangeCells`), une seule InstancedMesh, sans rayon (les clics passent au sol). */
export function RangePreview({ cells, cols, color, y }: { cells: number[]; cols: number; color: string; y: number }) {
  const im = useRef<THREE.InstancedMesh>(null)
  const cap = 2 ** Math.ceil(Math.log2(Math.max(64, cells.length)))
  useLayoutEffect(() => {
    const m = im.current
    if (!m) return
    cells.forEach((i, n) => m.setMatrixAt(n, mx.makeTranslation((i % cols) + 0.5, y, Math.floor(i / cols) + 0.5)))
    m.count = cells.length
    m.instanceMatrix.needsUpdate = true
  }, [cells, cap, cols, y])
  return (
    <instancedMesh key={cap} ref={im} args={[SQUARE, undefined, cap]} frustumCulled={false} raycast={noRay} renderOrder={1}>
      <meshBasicMaterial color={color} transparent opacity={0.22} depthWrite={false} toneMapped={false} fog={false} />
    </instancedMesh>
  )
}

export function PathPreview({ m, map, tokens, mover, isMj, mode, budget, y }: {
  m: Motion; map: MapDef; tokens: Token[]; mover: Token; isMj: boolean; mode: MoveMode; budget?: number; y: number
}) {
  const [cell, setCell] = useState<{ x: number; y: number } | null>(null)
  useLayoutEffect(() => {
    m.listen(c => setCell(o => (o?.x === c?.x && o?.y === c?.y ? o : c)))
    return () => m.listen(null)
  }, [m])
  const plan = useMemo(() => (cell ? planPath(map, tokens, mover, cell, mode, isMj, budget) : undefined), [map, tokens, mover, cell, mode, isMj, budget])
  const reach = useMemo(() => (budget ? reachable(map, tokens, mover, budget, { tokenId: mover.id, isMj, mode }) : null), [map, tokens, mover, budget, isMj, mode])
  const cap = reach ? 2 ** Math.ceil(Math.log2(Math.max(64, reach.size))) : 0
  const dots = useRef<THREE.InstancedMesh>(null), squares = useRef<THREE.InstancedMesh>(null)
  const pts = plan?.path ?? (plan && cell ? [[cell.x, cell.y] as [number, number]] : [])
  const last = pts[pts.length - 1]
  useLayoutEffect(() => {
    const im = dots.current
    if (!im) return
    let n = 0
    for (let i = plan?.path ? 1 : 0; i < pts.length; i++) {
      const s = i === pts.length - 1 ? 1.6 : 1
      im.setMatrixAt(n++, mx.makeScale(s, 1, s).setPosition(pts[i][0] + 0.5, y, pts[i][1] + 0.5))
    }
    im.count = n
    im.instanceMatrix.needsUpdate = true
  })
  useLayoutEffect(() => {
    const im = squares.current
    if (!im || !reach) return
    let n = 0
    for (const i of reach.keys()) im.setMatrixAt(n++, mx.makeTranslation((i % map.cols) + 0.5, y - 0.005, Math.floor(i / map.cols) + 0.5))
    im.count = n
    im.instanceMatrix.needsUpdate = true
  }, [reach, cap, map.cols, y])
  const color = plan && !plan.ok ? PATH_BAD : PATH_COLOR[mode]
  return (
    <>
      <instancedMesh ref={dots} args={[DOT, undefined, 201]} frustumCulled={false} raycast={noRay} renderOrder={2}>
        <meshBasicMaterial color={color} transparent opacity={0.9} depthWrite={false} toneMapped={false} fog={false} />
      </instancedMesh>
      {reach && (
        <instancedMesh key={cap} ref={squares} args={[SQUARE, undefined, cap]} frustumCulled={false} raycast={noRay} renderOrder={1}>
          <meshBasicMaterial color={PATH_COLOR[mode]} transparent opacity={0.2} depthWrite={false} toneMapped={false} fog={false} />
        </instancedMesh>
      )}
      {budget !== undefined && plan?.path && last && (
        <Html position={[last[0] + 0.5, y + 0.35, last[1] + 0.5]} center style={{ pointerEvents: 'none' }}>
          <div className={`whitespace-nowrap rounded px-1.5 text-xs font-semibold ${plan.ok ? 'bg-black/75 text-white' : 'bg-red-900/85 text-red-100'}`}>
            {plan.cost} / {budget} PM
          </div>
        </Html>
      )}
    </>
  )
}
