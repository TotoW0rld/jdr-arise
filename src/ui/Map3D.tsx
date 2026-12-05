import { OrbitControls } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { activeMap, activeTokenId } from '../game/reducer'
import { VISION } from '../game/types'
import { isVisible, lightSources } from '../game/vision'
import { dispatch } from '../net/session'
import { TURN_COLOR, tokenLook, type MapProps } from './map'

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

// 1 case = 1 unité ; la case (x, y) a son centre en (x + .5, 0, y + .5) dans le groupe carte.
export function Map3D({ state, assets, me, selected, select, tool, onCell }: MapProps) {
  const map = activeMap(state)
  const isMj = me.role === 'mj'
  const tokens = state.tokens.filter(t => t.mapId === map.id)
  const shown = tokens.filter(t => isMj || t.playerId || isVisible(map, tokens, t.x, t.y))
  const active = activeTokenId(state)
  const src = map.imageId ? assets[map.imageId] : undefined
  const ambient = Math.max(VISION[map.vision].ambient, isMj ? 0.45 : 0)

  const texture = useMemo(() => {
    if (!src) return null
    const t = new THREE.TextureLoader().load(src)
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

  // brouillard : une texture d'un pixel par case, posée juste au-dessus du sol
  const fog = useMemo(() => {
    if (!map.fog) return null
    const data = new Uint8Array(map.cols * map.rows * 4)
    // lignes inversées : la ligne 0 d'une DataTexture est en bas du plan, la ligne 0 de la carte en haut
    for (let i = 0; i < map.revealed.length; i++) {
      const row = map.rows - 1 - Math.floor(i / map.cols)
      data.set([5, 7, 11, map.revealed[i] === '1' ? 0 : isMj ? 140 : 255], (row * map.cols + (i % map.cols)) * 4)
    }
    const t = new THREE.DataTexture(data, map.cols, map.rows)
    t.magFilter = THREE.NearestFilter
    t.needsUpdate = true
    return t
  }, [map.fog, map.revealed, map.cols, map.rows, isMj])
  useEffect(() => () => fog?.dispose(), [fog])

  const span = Math.max(map.cols, map.rows)
  const movable = tokens.find(t => t.id === selected && (isMj || t.playerId === me.id))
  // glisser un token : aperçu local, un seul moveToken au relâchement
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null)
  const ground = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), [])
  const cellOf = (ray: THREE.Ray) => {
    const p = ray.intersectPlane(ground, new THREE.Vector3())
    if (!p) return null
    const x = Math.floor(p.x + map.cols / 2), y = Math.floor(p.z + map.rows / 2)
    return x < 0 || y < 0 || x >= map.cols || y >= map.rows ? null : { x, y }
  }

  return (
    <div className="absolute inset-0" aria-label={`Carte ${map.name}, vue 3D`}>
      <Canvas key={map.id} camera={{ position: [0, span * 0.75, span * 0.7], fov: 45, far: 500 }} onPointerMissed={() => select(null)}>
        <color attach="background" args={['#05070b']} />
        <ambientLight intensity={ambient * 1.6} />
        <directionalLight position={[span, span * 2, span]} intensity={ambient * 1.4} />
        <OrbitControls makeDefault enabled={!drag} maxPolarAngle={Math.PI / 2.2} minDistance={3} maxDistance={span * 2.5} />
        <group position={[-map.cols / 2, 0, -map.rows / 2]}>
          <mesh rotation-x={-Math.PI / 2} position={[map.cols / 2, 0, map.rows / 2]} onClick={e => {
            e.stopPropagation()
            const x = Math.floor(e.point.x + map.cols / 2), y = Math.floor(e.point.z + map.rows / 2)
            if (x < 0 || y < 0 || x >= map.cols || y >= map.rows) return
            if (isMj && (tool.kind === 'light' || tool.kind === 'monster')) onCell(x, y)
            else if (movable && e.delta < 4) dispatch({ type: 'moveToken', tokenId: movable.id, x, y }) // clic franc, pas une rotation de caméra
          }}>
            <planeGeometry args={[map.cols, map.rows]} />
            <meshStandardMaterial map={texture} color={texture ? '#ffffff' : '#263043'} roughness={1} />
          </mesh>
          <lineSegments geometry={grid} position-y={0.01}>
            <lineBasicMaterial color="#ffffff" transparent opacity={0.1} />
          </lineSegments>
          {fog && (
            <mesh rotation-x={-Math.PI / 2} position={[map.cols / 2, 0.03, map.rows / 2]} raycast={() => null}>
              <planeGeometry args={[map.cols, map.rows]} />
              <meshBasicMaterial map={fog} transparent depthWrite={false} />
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

          {drag && (
            // plan géant invisible pendant le glisser : reçoit move/up même quand le pointeur quitte le pion
            <mesh rotation-x={-Math.PI / 2} position={[map.cols / 2, 0.05, map.rows / 2]}
              onPointerMove={e => {
                const c = cellOf(e.ray)
                if (c && (c.x !== drag.x || c.y !== drag.y)) setDrag({ id: drag.id, ...c })
              }}
              onPointerUp={() => {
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
            return (
              <group key={t.id} position={[at.x + 0.5, 0, at.y + 0.5]} onClick={e => { e.stopPropagation(); select(t.id) }}
                onPointerDown={e => {
                  if (!(isMj || t.playerId === me.id) || (isMj && tool.kind !== 'move')) return
                  e.stopPropagation()
                  setDrag({ id: t.id, x: t.x, y: t.y })
                }}>
                <mesh position-y={h / 2}>
                  <cylinderGeometry args={[t.monster ? 0.36 : 0.3, 0.38, h, 20]} />
                  <meshStandardMaterial color={look.color} emissive={look.color} emissiveIntensity={0.25} transparent opacity={look.dead ? 0.35 : 1} roughness={0.6} />
                </mesh>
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
                <Label name={look.name} ratio={look.ratio} bar={look.bar} color={t.id === active ? TURN_COLOR : '#e8edf4'} y={h + 0.45} />
              </group>
            )
          })}
        </group>
      </Canvas>
    </div>
  )
}
