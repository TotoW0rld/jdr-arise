import { OrbitControls, useGLTF } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { activeMap, activeTokenId, blockedCells } from '../game/reducer'
import { TILE } from '../game/tiles'
import { VISION, type MapObject } from '../game/types'
import { isVisible, lightSources, type Light } from '../game/vision'
import { dispatch } from '../net/session'
import { Guard, Props3D, SHADE, shadePatch } from './Decor3D'
import { SHADE_K, TURN_COLOR, brushAction, brushCells, isBrush, objectFits, shadeCanvas, shownObjects, shownProps, tokenLook, type MapProps } from './map'
import { Tiles3D, footprint } from './Tiles3D'

// Étiquette nom + jauge de PV : un sprite, toujours face caméra et lisible dans le noir (matériau non éclairé).
function Label({ name, ratio, bar, color, y, z = 0 }: { name: string; ratio: number; bar: string; color: string; y: number; z?: number }) {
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
    <sprite position={[0, y, z]} scale={[2.8, 0.7, 1]} raycast={() => null}>
      <spriteMaterial map={texture} transparent depthTest={false} />
    </sprite>
  )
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

// Vue 2D d'une carte en tuiles : caméra orthographique au-dessus, carte cadrée entre la barre du haut (56 px) et le HUD (180 px), comme Map2D.
function FitOrtho({ cols, rows }: { cols: number; rows: number }) {
  const { camera, size, controls } = useThree()
  useEffect(() => {
    const zoom = Math.min(size.width / cols, (size.height - 236) / rows) * 0.95
    const dz = 62 / zoom // centre de la carte remonté de (180 − 56) / 2 px
    camera.zoom = zoom
    camera.position.set(0, 100, dz + 0.001) // léger décalage vers le sud : le nord reste en haut de l'écran
    camera.updateProjectionMatrix()
    const c = controls as unknown as { target: THREE.Vector3; update: () => void } | null
    c?.target.set(0, 0, dz)
    c?.update()
  }, [cols, rows, controls]) // recadre au changement de carte, pas au redimensionnement
  return null
}

/**
 * Environnement des cartes en tuiles (matériaux PBR) : « pièce » générée sur place (RoomEnvironment, pas de CDN), sans quoi
 * un métal (ORM bleu = 1) rend noir. `env` : intensité, suit la lumière ambiante. Tone mapping : ACES de R3F gardé (AgX essayé : laiteux).
 */
function Ambiance({ env }: { env: number }) {
  const { gl, scene } = useThree()
  useEffect(() => {
    const pm = new THREE.PMREMGenerator(gl), room = new RoomEnvironment()
    const t = pm.fromScene(room, 0.04).texture
    scene.environment = t
    return () => { scene.environment = null; t.dispose(); pm.dispose(); room.dispose() }
  }, [gl, scene])
  useEffect(() => { scene.environmentIntensity = env }, [scene, env])
  return null
}

/** Source de lumière 3D (pénombre, obscurité). Chaude (torche, objet lumineux) : orange, scintille ; `shadow` : ombre portée. */
function Lamp({ l, warm, k, shadow, tuiles }: { l: Light; warm: boolean; k: number; shadow: boolean; tuiles: boolean }) {
  const ref = useRef<THREE.PointLight>(null)
  const base = (4 + l.radius * 3) * k, reach = l.radius * 1.8 + 1
  useFrame(({ clock }) => {
    if (!warm || !ref.current) return
    const t = clock.elapsedTime + l.x * 1.7 + l.y * 3.1 // déphasé par position : les flammes ne battent pas ensemble
    ref.current.intensity = base * (1 + 0.06 * Math.sin(t * 9) + 0.04 * Math.sin(t * 23.7))
  })
  // ombre : cube de 512², near 0,4 (le verre d'une lanterne autour de la lumière ne bouche pas tout), far = portée
  // hauteur de la flamme : TileDef.lightY (bougie, foyer, lustre), sinon 1,4 (torche posée, pion) ; x/y déjà décalés par lightSources (lightOff)
  return <pointLight ref={ref} position={[l.x + 0.5, l.h ?? 1.4, l.y + 0.5]} color={warm ? (tuiles ? '#ff9a4a' : '#ffb46b') : '#cfd8ff'} intensity={base} distance={reach} decay={warm && tuiles ? 1.3 : 1.1}
    castShadow={shadow} shadow-mapSize={[512, 512]} shadow-camera-near={0.4} shadow-camera-far={reach} shadow-radius={3} shadow-bias={-0.003} />
}
// shortcut: au plus 10 lumières et 2 ombres (halos lointains perdus, visibilité inchangée), relever si une grande taverne en manque et que le GPU suit
const MAX_LAMPS = 10 // au-delà, les plus loin des pions sont éteintes en 3D (coût par fragment proportionnel au nombre de lumières)
const LAMP_SHADOWS = 2 // ombres de lumières chaudes en tuiles (6 rendus de profondeur chacune par image)

// 1 case = 1 unité ; la case (x, y) a son centre en (x + .5, 0, y + .5) dans le groupe carte.
// ortho : même scène vue du dessus (vue 2D des cartes en tuiles) ; seuls la caméra et les contrôles changent.
export function Map3D({ state, assets, me, selected, select, tool, onCell, ortho = false }: MapProps) {
  const map = activeMap(state)
  const isMj = me.role === 'mj'
  const tokens = state.tokens.filter(t => t.mapId === map.id)
  const shown = tokens.filter(t => isMj || t.playerId || isVisible(map, tokens, t.x, t.y))
  const active = activeTokenId(state)
  const tuiles = map.mode === 'tuiles' // sol et objets du catalogue, l'image est ignorée
  const src = map.imageId && !tuiles ? assets[map.imageId] : undefined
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
    // masque peu défini (SHADE_K par case), toujours agrandi : sans mipmap, un mur vu de face ne l'échantillonne pas flou
    t.generateMipmaps = false
    t.minFilter = THREE.LinearFilter
    return t
  }, [map, state.tokens, isMj])
  useEffect(() => () => fog?.dispose(), [fog])
  // joueur : le masque passe dans les matériaux (shadePatch), objets hauts compris ; le MJ garde le plan semi-transparent
  const shadeIn = !!fog && !isMj
  useLayoutEffect(() => {
    SHADE.shadeMap.value = fog
    SHADE.shadeOn.value = shadeIn ? 1 : 0
    const m = 1 / SHADE_K // marge du masque, en cases
    SHADE.shadeBox.value.set(-map.cols / 2 - m, -map.rows / 2 - m, map.cols + 2 * m, map.rows + 2 * m)
  }, [fog, shadeIn, map.cols, map.rows])

  useLayoutEffect(() => { SHADE.shadeSat.value = tuiles ? 0.65 : 1 }, [tuiles])

  // lumières 3D : un joueur n'a que celles des cases visibles (une lanterne sous le brouillard n'éclaire pas la zone révélée voisine) ;
  // au plus MAX_LAMPS, celles dont le halo arrive le plus près des pions (distance − rayon : la cheminée passe avant une bougie plus proche).
  // N'éclaire que l'ambiance : la visibilité reste le masque.
  const near = (l: Light) => Math.min(Infinity, ...shown.map(t => Math.hypot(t.x - l.x, t.y - l.y))) - l.radius
  const lamps = map.vision === 'jour' ? [] : lightSources(map, tokens)
    .filter(l => isMj || isVisible(map, tokens, Math.round(l.x), Math.round(l.y)))
    .sort((a, b) => near(a) - near(b)).slice(0, MAX_LAMPS)
  const warmOf = (l: Light) => l.radius !== VISION[map.vision].radius // torche ou objet lumineux ; sinon vision propre d'un joueur (bleutée)
  const shadowed = new Set(tuiles ? lamps.filter(warmOf).slice(0, LAMP_SHADOWS) : [])

  const span = Math.max(map.cols, map.rows)
  const movable = tokens.find(t => t.id === selected && (isMj || t.playerId === me.id))
  // glisser un token : aperçu local, un seul moveToken au relâchement
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null)
  const [paint, setPaint] = useState<Set<number> | null>(null) // pinceau : cases déjà peintes pendant ce glisser
  const brushing = isMj && isBrush(tool)
  const placing = isMj && (tool.kind === 'object' || tool.kind === 'objectErase') // clic = pose / gomme : pas de rotation de caméra
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null) // case sous le pointeur (fantôme de pose)
  // objet que l'outil poserait sous le pointeur : la case pointée est au centre de l'empreinte
  const toPlace = (c: { x: number; y: number }): MapObject | null => {
    if (tool.kind !== 'object' || !TILE[tool.id]) return null
    const [w, d] = footprint(tool)
    return { x: c.x - Math.floor((w - 1) / 2), y: c.y - Math.floor((d - 1) / 2), id: tool.id, rot: tool.rot }
  }
  const ghost = isMj && hover ? toPlace(hover) : null
  // case visée par le glisser refusée par le moteur (joueur seulement) : anneau rouge sous le pion
  const blockedDrop = !!drag && !isMj && blockedCells(map).has(drag.y * map.cols + drag.x)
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
      <Canvas key={`${map.id}:${scene}:${ortho}`} shadows orthographic={ortho}
        camera={ortho ? { position: [0, 100, 0.001], zoom: 30, near: 0.1, far: 500 }
          : { position: scene ? [0, span * 0.4, map.rows / 2 + span * 0.6] : [0, span * 0.75, span * 0.7], fov: 45, far: 500 }}
        onPointerMissed={() => select(null)}>
        <color attach="background" args={['#05070b']} />
        {tuiles && <Ambiance env={ambient * 0.22} />}
        {/* tuiles : ambiante basse (l'environnement fait le remplissage), soleil chaud plus bas (~36°), ombres plus longues et douces (2048², radius 4) */}
        <ambientLight intensity={ambient * (tuiles ? 0.12 : 1.6)} />
        <directionalLight position={tuiles ? [span * 1.3, span, span * 0.5] : [span, span * 2, span]} color={tuiles ? '#ffe9d0' : '#ffffff'}
          intensity={ambient * (tuiles ? 2.2 : 1.4)} castShadow shadow-mapSize={tuiles ? [2048, 2048] : [1024, 1024]} shadow-bias={-0.0005}
          shadow-normalBias={tuiles ? 0.03 : 0} shadow-radius={tuiles ? 4 : 1}
          shadow-camera-left={-span} shadow-camera-right={span} shadow-camera-top={span} shadow-camera-bottom={-span} shadow-camera-far={span * 5} />
        {ortho
          // vue de dessus : pas de rotation, glisser le fond = déplacer, molette = zoom vers le pointeur (zoomSpeed 3 : ×1,17 par événement molette ≈ un cran de Map2D)
          // shortcut: OrbitControls de three-stdlib ignore deltaY (pavé tactile = beaucoup de petits événements, zoom plus rapide qu'en Map2D), zoom maison si quelqu'un s'en plaint
          ? <OrbitControls makeDefault enabled={!drag && !paint} enableRotate={false} screenSpacePanning zoomToCursor zoomSpeed={3} minZoom={4} maxZoom={200}
              mouseButtons={{ LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }} touches={{ ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN }} />
          : scene
          // scène : caméra tenue face au décor (azimut, inclinaison et distance bornés, pas de panoramique)
          ? <OrbitControls makeDefault enabled={!drag && !paint} enablePan={false} minAzimuthAngle={-Math.PI / 4} maxAzimuthAngle={Math.PI / 4}
              minPolarAngle={Math.PI / 5} maxPolarAngle={Math.PI / 2.15} minDistance={3} maxDistance={span * 1.6} />
          : <OrbitControls makeDefault enabled={!drag && !paint} enableRotate={!placing} maxPolarAngle={Math.PI / 2.2} minDistance={3} maxDistance={span * 2.5} />}
        {ortho && <FitOrtho cols={map.cols} rows={map.rows} />}
        <group position={[-map.cols / 2, 0, -map.rows / 2]}>
          {/* sol de base (reçoit tous les clics) ; en tuiles, sous l'eau du nature-kit (−0,05) et visible là où aucune tuile n'est peinte */}
          <mesh rotation-x={-Math.PI / 2} position={[map.cols / 2, tuiles ? -0.1 : 0, map.rows / 2]} receiveShadow
            onPointerDown={e => {
              if (!brushing) return
              e.stopPropagation()
              const seen = new Set<number>()
              setPaint(seen)
              brush(cellOf(e.ray), e.nativeEvent.shiftKey, seen)
            }}
            onPointerMove={e => {
              if (tool.kind !== 'object') return
              const c = cellOf(e.ray)
              if (c?.x !== hover?.x || c?.y !== hover?.y) setHover(c)
            }}
            onPointerOut={() => setHover(null)}
            onClick={e => {
              e.stopPropagation()
              const c = cellOf(e.ray)
              if (!c || brushing || e.delta >= 4) return // clic franc seulement, pas un glisser de caméra
              const o = isMj && toPlace(c)
              if (o) dispatch({ type: 'placeObject', ...o })
              else if (isMj && tool.kind === 'objectErase') dispatch({ type: 'removeObject', x: c.x, y: c.y })
              else if (isMj && (tool.kind === 'light' || tool.kind === 'monster')) onCell(c.x, c.y)
              else if (movable) dispatch({ type: 'moveToken', tokenId: movable.id, x: c.x, y: c.y })
            }}>
            <planeGeometry args={[map.cols, map.rows]} />
            <meshStandardMaterial map={scene ? null : texture} color={texture && !scene ? '#ffffff' : scene ? '#1a1f29' : '#263043'} roughness={1} onBeforeCompile={shadePatch} />
          </mesh>
          {/* shortcut: toile de scène non couverte par le masque d'obscurité (seul l'éclairage l'assombrit), à masquer si le mode scène sert dans le noir */}
          {scene && texture && (
            <mesh position={[map.cols / 2, (map.cols * 1.5) / aspect / 2 - 0.3, -0.05]} raycast={() => null}>
              <planeGeometry args={[map.cols * 1.5, (map.cols * 1.5) / aspect]} />
              <meshStandardMaterial map={texture} roughness={1} />
            </mesh>
          )}
          {tuiles && (
            <Tiles3D tiles={map.tiles ?? []} cols={map.cols} objects={shownObjects(map, tokens, isMj)} pawns={shown.map(t => (drag?.id === t.id ? drag : t))}
              ghost={ghost && { ...ghost, ok: objectFits(map, ghost) }} ortho={ortho} />
          )}
          {/* grille au-dessus des tuiles (plancher : 0,06), discrète en 3D */}
          <lineSegments geometry={grid} position-y={tuiles ? 0.07 : 0.01} raycast={() => null}>
            <lineBasicMaterial color="#ffffff" transparent opacity={scene ? 0.04 : tuiles ? (ortho ? 0.14 : 0.06) : 0.1} onBeforeCompile={shadePatch} />
          </lineSegments>
          <Props3D props={shownProps(map, tokens, isMj)} pawns={shown.map(t => (drag?.id === t.id ? drag : t))} />
          {fog && !shadeIn && (
            <mesh rotation-x={-Math.PI / 2} position={[map.cols / 2, tuiles ? 0.08 : 0.03, map.rows / 2]} raycast={() => null}>
              {/* plan agrandi de la marge du masque (1 échantillon = 1/SHADE_K case de chaque côté, opaque) : le bord de la carte ne fuit pas */}
              <planeGeometry args={[map.cols + 2 / SHADE_K, map.rows + 2 / SHADE_K]} />
              <meshBasicMaterial map={fog} transparent depthWrite={false} toneMapped={false} />
            </mesh>
          )}

          {lamps.map((l, i) => (
            <Lamp key={i} l={l} warm={warmOf(l)} k={tuiles ? (warmOf(l) ? 0.45 : 0.3) : 1} shadow={shadowed.has(l)} tuiles={tuiles} />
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
            // vue de dessus : étiquette sous le pion (comme en 2D), pas posée dessus
            const label = (y: number) => <Label name={look.name} ratio={look.ratio} bar={look.bar} color={t.id === active ? TURN_COLOR : '#e8edf4'} y={y + 0.45} z={ortho ? 0.75 : 0} />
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
                    <mesh rotation-x={-Math.PI / 2} position-y={0.1}>
                      <ringGeometry args={[0.46, 0.58, 40]} />
                      <meshBasicMaterial color={TURN_COLOR} />
                    </mesh>
                    <pointLight position-y={1.6} color={TURN_COLOR} intensity={6} distance={3.5} />
                  </>
                )}
                {drag?.id === t.id && blockedDrop && (
                  <mesh rotation-x={-Math.PI / 2} position-y={0.12}>
                    <ringGeometry args={[0.3, 0.62, 40]} />
                    <meshBasicMaterial color="#ff3b3b" transparent opacity={0.8} />
                  </mesh>
                )}
                {t.id === selected && (
                  <mesh rotation-x={-Math.PI / 2} position-y={0.11}>
                    <ringGeometry args={[0.62, 0.66, 40]} />
                    <meshBasicMaterial color="#ffffff" />
                  </mesh>
                )}
              </group>
            )
          })}
        </group>
      </Canvas>
      {/* tuiles : vignettage léger (voile CSS, pas de post-traitement), sous le HUD */}
      {tuiles && <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(ellipse at center, transparent 45%, rgba(5,7,11,.65) 100%)' }} />}
    </div>
  )
}
