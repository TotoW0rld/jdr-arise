import { Canvas, useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import type { LogEntry } from '../game/types'
import { CAMERA, dieModel, restQuaternion, splitRoll, type DieKind } from './dice'

const ROLL = 1.3, HOLD = 3, FADE = 0.6 // secondes : roulé, arrêt visible, fondu
const GOLD = '#e9c46a', BODY = '#1a2231'
const GAP = 1.4, PER_ROW = 10, MAX_DICE = 20

// Une texture par chiffre, partagée par tous les dés (fond = couleur du dé, chiffre or).
const textures = new Map<string, THREE.CanvasTexture>()
function faceTexture(label: string) {
  let t = textures.get(label)
  if (t) return t
  const cv = document.createElement('canvas')
  cv.width = cv.height = 128
  const c = cv.getContext('2d')!
  c.fillStyle = BODY; c.fillRect(0, 0, 128, 128)
  c.font = '700 46px Rajdhani, sans-serif'
  c.textAlign = 'center'; c.textBaseline = 'middle'
  c.fillStyle = GOLD
  c.fillText(label, 64, 66, 56)
  if (label === '6' || label === '9') c.fillRect(54, 86, 20, 4) // souligné : distingue 6 et 9
  t = new THREE.CanvasTexture(cv)
  t.colorSpace = THREE.SRGBColorSpace
  textures.set(label, t)
  return t
}

const ease = (p: number) => p * p * (3 - 2 * p)

function Die({ kind, label, x, z, t0 }: { kind: DieKind; label: string; x: number; z: number; t0: number }) {
  const ref = useRef<THREE.Mesh>(null)
  const model = dieModel(kind)
  const materials = useMemo(() => model.labels.map(l => new THREE.MeshStandardMaterial({ map: faceTexture(l), roughness: 0.45, transparent: true })), [model])
  useEffect(() => () => materials.forEach(m => m.dispose()), [materials])
  // trajectoire tirée au hasard ; seule l'orientation finale compte, et elle vient de la valeur reçue
  const [anim] = useState(() => ({
    target: restQuaternion(kind, label),
    axis: new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(),
    spin: 10 + Math.random() * 8,
    from: new THREE.Vector3(x + (Math.random() - 0.5) * 6, 0, z - 4 - Math.random() * 2),
    q: new THREE.Quaternion(),
  }))

  useFrame(() => {
    const m = ref.current
    if (!m) return
    const t = performance.now() / 1000 - t0
    m.visible = t >= 0 // jets enchaînés : départs décalés
    const p = THREE.MathUtils.clamp(t / ROLL, 0, 1)
    m.position.set(
      THREE.MathUtils.lerp(anim.from.x, x, 1 - (1 - p) ** 2),
      0.7 * 4 * (1 - p) ** 2 * Math.abs(Math.cos(p * 3.5 * Math.PI)), // chute puis rebonds amortis
      THREE.MathUtils.lerp(anim.from.z, z, 1 - (1 - p) ** 2),
    )
    anim.q.setFromAxisAngle(anim.axis, anim.spin * (1 - (1 - p) ** 2))
    m.quaternion.copy(anim.q).slerp(anim.target, ease(Math.max(0, (p - 0.45) / 0.55)))
    const o = 1 - Math.max(0, t - ROLL - HOLD) / FADE
    for (const mat of m.material as THREE.Material[]) mat.opacity = Math.max(0, o)
  })

  return <mesh ref={ref} geometry={model.geometry} material={materials} position-y={20} />
}

function Total({ value, z, t0 }: { value: number; z: number; t0: number }) {
  const mat = useRef<THREE.SpriteMaterial>(null)
  const texture = useMemo(() => {
    const cv = document.createElement('canvas')
    cv.width = 256; cv.height = 64
    const c = cv.getContext('2d')!
    c.font = '700 44px Rajdhani, sans-serif'
    c.textAlign = 'center'; c.textBaseline = 'middle'
    c.lineWidth = 6; c.strokeStyle = 'rgba(0,0,0,.85)'
    c.strokeText(`= ${value}`, 128, 34)
    c.fillStyle = GOLD; c.fillText(`= ${value}`, 128, 34)
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [value])
  useEffect(() => () => texture.dispose(), [texture])
  useFrame(() => {
    const t = performance.now() / 1000 - t0
    if (mat.current) mat.current.opacity = Math.min(1, Math.max(0, (t - ROLL) * 4), 1 - Math.max(0, t - ROLL - HOLD) / FADE)
  })
  return (
    <sprite position={[0, 0.2, z]} scale={[2.4, 0.6, 1]}>
      <spriteMaterial ref={mat} map={texture} transparent depthTest={false} opacity={0} />
    </sprite>
  )
}

interface Roll { id: number; sides: number; values: number[]; mod: number; t0: number; slot: number }

function RollView({ roll, done }: { roll: Roll; done: (id: number) => void }) {
  const ended = useRef(false)
  useFrame(() => {
    if (!ended.current && performance.now() / 1000 - roll.t0 > ROLL + HOLD + FADE) { ended.current = true; done(roll.id) }
  })
  // shortcut: un nombre de faces sans modèle (ni d4…d20 ni d100) n'affiche aucun dé, seul le journal donne le résultat ; ajouter une pastille si ces dés servent en jeu
  const dice = roll.values.flatMap(v => splitRoll(roll.sides, v) ?? []).slice(0, MAX_DICE)
  if (!dice.length) return null
  const cols = Math.min(dice.length, PER_ROW), rows = Math.ceil(dice.length / PER_ROW)
  const z0 = (roll.slot - 1) * 3 - ((rows - 1) * GAP) / 2
  return (
    <>
      {dice.map((d, i) => (
        <Die key={i} kind={d.kind} label={d.label} t0={roll.t0} x={((i % PER_ROW) - (cols - 1) / 2) * GAP} z={z0 + Math.floor(i / PER_ROW) * GAP} />
      ))}
      <Total value={roll.values.reduce((s, v) => s + v, 0) + roll.mod} t0={roll.t0} z={z0 + (rows - 1) * GAP + 1.1} />
    </>
  )
}

/** Calque des dés : au-dessus de la carte (2D ou 3D), sous les panneaux, n'intercepte pas la souris. N'anime que les jets reçus après le montage. */
export function DiceTray({ log }: { log: LogEntry[] }) {
  const seen = useRef<number | null>(null)
  const [rolls, setRolls] = useState<Roll[]>([])
  useEffect(() => {
    const last = log.reduce((m, e) => Math.max(m, e.id), 0)
    const after = seen.current
    seen.current = Math.max(after ?? 0, last)
    if (after === null) return // premier rendu : on ne rejoue pas l'historique
    const fresh = log.filter(e => e.id > after && e.dice)
    if (!fresh.length) return
    const now = performance.now() / 1000
    setRolls(rs => [...rs, ...fresh.map((e, i) => ({ id: e.id, ...e.dice!, t0: now + i * 0.25, slot: (rs.length + i) % 3 }))])
  }, [log])

  if (!rolls.length) return null // pas de contexte WebGL tant qu'aucun dé ne roule
  return (
    <div className="absolute inset-0 pointer-events-none" aria-hidden>
      <Canvas camera={{ position: CAMERA, fov: 35 }} onCreated={({ camera }) => camera.lookAt(0, 0, 0)}>
        <ambientLight intensity={1.1} />
        <directionalLight position={[3, 10, 6]} intensity={2.2} />
        {rolls.map(r => <RollView key={r.id} roll={r} done={id => setRolls(rs => rs.filter(x => x.id !== id))} />)}
      </Canvas>
    </div>
  )
}
