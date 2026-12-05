import { OrbitControls, useGLTF } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Component, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { activeMap, activeTokenId } from '../game/reducer'
import { VISION } from '../game/types'
import { isVisible, lightSources } from '../game/vision'
import { dispatch } from '../net/session'
import { Props3D } from './Decor3D'
import { TURN_COLOR, brushAction, brushCells, shadeCanvas, shownProps, tokenLook, type MapProps } from './map'

// Étiquette nom + jauge de PV : un sprite, toujours face caméra et lisible dans le noir (matériau non éclairé).
function Label({ name, ratio, bar, color, y }: { name: string; ratio: number; bar: string; color: string; y: number }) {
  const texture = useMemo(() => {
    const cv = document.createElement('canvas')
    cv.width = 256; cv.height = 64
    const c = cv.getContext('2d')!
    c.font = '600 30px Rajdhani, sans-serif'
    c.textAlign = 'center'; c.textBaseline = 'middle'
    c.lineWidth = 6; c.strokeStyle = 'rgba(0,0,0,.85)'
    c.strokeText(name, 128, 22, 250)
    c.fillStyle = color
    c.fillText(name, 128, 22, 250)
    c.fillStyle = 'rgba(0,0,0,.7)'; c.fillRect(48, 46, 160, 10)
    c.fillStyle = bar; c.fillRect(48, 46, 160 * ratio, 10)
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [name, ratio, bar, color])
  useEffect(() => () => texture.dispose(), [texture])
  return (
    <sprite position-y={y} scale={[2.8, 0.7, 1]} raycast={() => null}>
      <spriteMaterial map={texture} transparent depthTest={false} />
    </sprite>
  )
}

// Figurine .glb : erreur de chargement → on affiche le repli (cylindre), jamais de plantage de la carte.
class Guard extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

/** Figurine clonée pour ce pion, mise à l'échelle (tient dans une case, 1,6 case de haut au plus), posée au sol et centrée. */
function Figure({ url, dead, label }: { url: string; dead: boolean; label: (h: number) => ReactNode }) {
  const { scene } = useGLTF(url)
  const [obj, h, mats] = useMemo(() => {
    const o = cloneSkinned(scene)
    const mats: THREE.Material[] = []
    o.traverse(m => {
      if (!(m instanceof THREE.Mesh)) return
      m.castShadow = true
      // matériaux propres au pion (le cache useGLTF est partagé) pour l'estomper s'il est mort
      m.material = (Array.isArray(m.material) ? m.material : [m.material]).map((x: THREE.Material) => {
        const c = x.clone()
        if (dead) Object.assign(c, { transparent: true, opacity: 0.35 })
        mats.push(c)
        return c
      })
      if (m.material.length === 1) m.material = m.material[0]
    })
    o.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(o), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3())
    const k = Math.min(0.85 / (Math.max(size.x, size.z) || 1), 1.6 / (size.y || 1))
    const w = new THREE.Group()
    w.add(o)
    w.scale.setScalar(k)
    w.position.set(-c.x * k, -box.min.y * k, -c.z * k)
    return [w, size.y * k, mats] as const
  }, [scene, dead])
  useEffect(() => () => mats.forEach(m => m.dispose()), [mats])
  return <><primitive object={obj} />{label(h)}</>
}

// 1 case = 1 unité ; la case (x, y) a son centre en (x + .5, 0, y + .5) dans le groupe carte.
export function Map3D({ state, assets, me, selected, select, tool, onCell }: MapProps) {
  const map = activeMap(state)
  const isMj = me.role === 'mj'
  const tokens = state.tokens.filter(t => t.mapId === map.id)
  const shown = tokens.filter(t => isMj || t.playerId || isVisible(map, tokens, t.x, t.y))
  const active = activeTokenId(state)
  const src = map.imageId ? assets[map.imageId] : undefined
  const ambient = Math.max(VISION[map.vision].ambient, isMj ? 0.45 : 0)
  const scene = map.mode === 'scene' // l'image devient une toile de fond verticale derrière un sol neutre
  const [aspect, setAspect] = useState(1.5) // largeur / hauteur de l'image, connue au chargement

  const texture = useMemo(() => {
    if (!src) return null
    const t = new THREE.TextureLoader().load(src, t => setAspect(t.image.width / t.image.height || 1.5))
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [src])
  useEffect(() => () => texture?.dispose(), [texture])

  const grid = useMemo(() => {
    const p: number[] = []
    for (let x = 0; x <= map.cols; x++) p.push(x, 0, 0, x, 0, map.rows)
    for (let y = 0; y <= map.rows; y++) p.push(0, 0, y, map.cols, 0, y)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3))
    return g
  }, [map.cols, map.rows])
  useEffect(() => () => grid.dispose(), [grid])

  // obscurité + brouillard : le même masque qu'en 2D (SHADE_K pixels par case), posé juste au-dessus du sol
  const fog = useMemo(() => {
    const cv = shadeCanvas(map, state.tokens, isMj)
    if (!cv) return null
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace // + toneMapped={false} : même teinte que le fond, comme en 2D
    t.repeat.set(1 - 2 / cv.width, 1 - 2 / cv.height) // recadre la marge d'un échantillon
    t.offset.set(1 / cv.width, 1 / cv.height)
    return t
  }, [map, state.tokens, isMj])
  useEffect(() => () => fog?.dispose(), [fog])

  const span = Math.max(map.cols, map.rows)
  const movable = tokens.find(t => t.id === selected && (isMj || t.playerId === me.id))
  // glisser un token : aperçu local, un seul moveToken au relâchement
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null)
  const [paint, setPaint] = useState<Set<number> | null>(null) // pinceau décor : cases déjà peintes pendant ce glisser
  const brush = (c: { x: number; y: number } | null, big: boolean, seen: Set<number>) => {
    const a = c && brushAction(tool, brushCells(map, c.x, c.y, big, seen))
    if (a) dispatch(a)
  }
  const ground = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), [])
  const cellOf = (ray: THREE.Ray) => {
    const p = ray.intersectPlane(ground, new THREE.Vector3())
    if (!p) return null
    const x = Math.floor(p.x + map.cols / 2), y = Math.floor(p.z + map.rows / 2)
    return x < 0 || y < 0 || x >= map.cols || y >= map.rows ? null : { x, y }
  }

  return (
    <div className="absolute inset-0" aria-label={`Carte ${map.name}, vue 3D`}>
      <Canvas key={`${map.id}:${scene}`} shadows camera={{ position: scene ? [0, span * 0.4, map.rows / 2 + span * 0.6] : [0, span * 0.75, span * 0.7], fov: 45, far: 500 }}
        onPointerMissed={() => select(null)}>
        <color attach="background" args={['#05070b']} />
        <ambientLight intensity={ambient * 1.6} />
        {/* ombres : une seule lumière portée, carte de 1024² cadrée sur la carte */}
        <directionalLight position={[span, span * 2, span]} intensity={ambient * 1.4} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0005}
          shadow-camera-left={-span} shadow-camera-right={span} shadow-camera-top={span} shadow-camera-bottom={-span} shadow-camera-far={span * 5} />
        {scene
          // scène : caméra tenue face au décor (azimut, inclinaison et distance bornés, pas de panoramique)
          ? <OrbitControls makeDefault enabled={!drag && !paint} enablePan={false} minAzimuthAngle={-Math.PI / 4} maxAzimuthAngle={Math.PI / 4}
              minPolarAngle={Math.PI / 5} maxPolarAngle={Math.PI / 2.15} minDistance={3} maxDistance={span * 1.6} />
          : <OrbitControls makeDefault enabled={!drag && !paint} maxPolarAngle={Math.PI / 2.2} minDistance={3} maxDistance={span * 2.5} />}
        <group position={[-map.cols / 2, 0, -map.rows / 2]}>
          <mesh rotation-x={-Math.PI / 2} position={[map.cols / 2, 0, map.rows / 2]} receiveShadow
            onPointerDown={e => {
              if (!isMj || tool.kind !== 'prop') return
              e.stopPropagation()
              const seen = new Set<number>()
              setPaint(seen)
              brush(cellOf(e.ray), e.nativeEvent.shiftKey, seen)
            }}
            onClick={e => {
              e.stopPropagation()
              const x = Math.floor(e.point.x + map.cols / 2), y = Math.floor(e.point.z + map.rows / 2)
              if (x < 0 || y < 0 || x >= map.cols || y >= map.rows || tool.kind === 'prop') return
              if (isMj && (tool.kind === 'light' || tool.kind === 'monster')) onCell(x, y)
              else if (movable && e.delta < 4) dispatch({ type: 'moveToken', tokenId: movable.id, x, y }) // clic franc, pas une rotation de caméra
            }}>
            <planeGeometry args={[map.cols, map.rows]} />
            <meshStandardMaterial map={scene ? null : texture} color={texture && !scene ? '#ffffff' : scene ? '#1a1f29' : '#263043'} roughness={1} />
          </mesh>
          {/* shortcut: toile de scène non couverte par le masque d'obscurité (seul l'éclairage l'assombrit), à masquer si le mode scène sert dans le noir */}
          {scene && texture && (
            <mesh position={[map.cols / 2, (map.cols * 1.5) / aspect / 2 - 0.3, -0.05]} raycast={() => null}>
              <planeGeometry args={[map.cols * 1.5, (map.cols * 1.5) / aspect]} />
              <meshStandardMaterial map={texture} roughness={1} />
            </mesh>
          )}
          <lineSegments geometry={grid} position-y={0.01}>
            <lineBasicMaterial color="#ffffff" transparent opacity={scene ? 0.04 : 0.1} />
          </lineSegments>
          <Props3D props={shownProps(map, tokens, isMj)} pawns={shown.map(t => (drag?.id === t.id ? drag : t))} />
          {fog && (
            <mesh rotation-x={-Math.PI / 2} position={[map.cols / 2, 0.03, map.rows / 2]} raycast={() => null}>
              <planeGeometry args={[map.cols, map.rows]} />
              <meshBasicMaterial map={fog} transparent depthWrite={false} toneMapped={false} />
            </mesh>
          )}

          {map.vision !== 'jour' && lightSources(map, tokens).map((l, i) => (
            <pointLight key={i} position={[l.x + 0.5, 1.4, l.y + 0.5]} color={l.radius > VISION[map.vision].radius ? '#ffb46b' : '#cfd8ff'}
              intensity={4 + l.radius * 3} distance={l.radius * 1.8 + 1} decay={1.1} />
          ))}
          {map.lights.filter(l => isMj || isVisible(map, tokens, l.x, l.y)).map((l, i) => (
            <mesh key={i} position={[l.x + 0.5, 0.35, l.y + 0.5]}>
              <coneGeometry args={[0.14, 0.7, 6]} />
              <meshBasicMaterial color="#ffb46b" />
            </mesh>
          ))}

          {(drag || paint) && (
            // plan géant invisible pendant le glisser (pion ou pinceau) : reçoit move/up même quand le pointeur quitte l'objet
            <mesh rotation-x={-Math.PI / 2} position={[map.cols / 2, 0.05, map.rows / 2]}
              onPointerMove={e => {
                const c = cellOf(e.ray)
                if (paint) brush(c, e.nativeEvent.shiftKey, paint)
                else if (drag && c && (c.x !== drag.x || c.y !== drag.y)) setDrag({ id: drag.id, ...c })
              }}
              onPointerUp={() => {
                setPaint(null)
                if (!drag) return
                const t = tokens.find(k => k.id === drag.id)
                setDrag(null)
                if (t && (drag.x !== t.x || drag.y !== t.y)) dispatch({ type: 'moveToken', tokenId: t.id, x: drag.x, y: drag.y })
              }}>
              <planeGeometry args={[1000, 1000]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          )}
          {shown.map(t => {
            const look = tokenLook(state, t)
            const h = t.monster ? 0.7 : 0.95
            const at = drag?.id === t.id ? drag : t
            const label = (y: number) => <Label name={look.name} ratio={look.ratio} bar={look.bar} color={t.id === active ? TURN_COLOR : '#e8edf4'} y={y + 0.45} />
            const pawn = (
              <>
                <mesh position-y={h / 2} castShadow>
                  <cylinderGeometry args={[t.monster ? 0.36 : 0.3, 0.38, h, 20]} />
                  <meshStandardMaterial color={look.color} emissive={look.color} emissiveIntensity={0.25} transparent opacity={look.dead ? 0.35 : 1} roughness={0.6} />
                </mesh>
                {label(h)}
              </>
            )
            const model = t.playerId ? state.players[t.playerId]?.model : t.monster?.model
            const url = model && assets[model]
            return (
              <group key={t.id} position={[at.x + 0.5, 0, at.y + 0.5]} onClick={e => { e.stopPropagation(); select(t.id) }}
                onPointerDown={e => {
                  if (!(isMj || t.playerId === me.id) || (isMj && tool.kind !== 'move')) return
                  e.stopPropagation()
                  setDrag({ id: t.id, x: t.x, y: t.y })
                }}>
                {url
                  ? <Guard key={url} fallback={pawn}><Suspense fallback={pawn}><Figure url={url} dead={look.dead} label={label} /></Suspense></Guard>
                  : pawn}
                {t.id === active && (
                  <>
                    <mesh rotation-x={-Math.PI / 2} position-y={0.04}>
                      <ringGeometry args={[0.46, 0.58, 40]} />
                      <meshBasicMaterial color={TURN_COLOR} />
                    </mesh>
                    <pointLight position-y={1.6} color={TURN_COLOR} intensity={6} distance={3.5} />
                  </>
                )}
                {t.id === selected && (
                  <mesh rotation-x={-Math.PI / 2} position-y={0.05}>
                    <ringGeometry args={[0.62, 0.66, 40]} />
                    <meshBasicMaterial color="#ffffff" />
                  </mesh>
                )}
              </group>
            )
          })}
        </group>
      </Canvas>
    </div>
  )
}
