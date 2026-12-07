import { OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { CHARACTERS, presetOf } from '../game/characters'
import { activeMap, activeTokenId, tokenHp } from '../game/reducer'
import { TILE } from '../game/tiles'
import { VISION, type MapObject, type Token } from '../game/types'
import { lightSources, mapZones, seenTokens, zoneAt, zoneNeighbors, type Light } from '../game/vision'
import { dispatch } from '../net/session'
import { Guard, Props3D, SHADE, SHADOW, fadePlane, shadePatch, shadowDirty } from './Decor3D'
import { BIG_MAP } from './tiles2d'
import { SHADE_K, TURN_COLOR, alphaCanvas, brushAction, brushCells, isBrush, objectFits, shadeAlpha, shownObjects, shownProps, tokenLook, useRangeCells, visibleCells, type MapProps, type Stroke } from './map'
import { Tiles3D, footprint } from './Tiles3D'
import { Haze, Horizon3D, Sky3D } from './Horizon3D'
import { Figure, PathPreview, PawnMotion, RangePreview } from './Pawn3D'
import { heldItems, Motion } from './pawns'
import { budgetOf, moverOf, planPath, tokenAt } from './walk'
import { skyFor } from './horizon'

// Lumière hors de portée (`distance`) ou place vide du pool : three calcule quand même son BRDF (GGX) pour chaque fragment.
// On le saute quand sa contribution est nulle (`visible` = couleur atténuée ≠ 0) : même image, nuit ~8 BRDF de moins loin des lampes.
// Mesuré (MJ, grand village de nuit) : 45 → 60 i/s.
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replaceAll('RE_Direct( directLight,', 'if ( directLight.visible ) RE_Direct( directLight,')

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
    <sprite position={[0, y, 0]} scale={[2.8, 0.7, 1]} raycast={() => null}>
      <spriteMaterial map={texture} transparent depthTest={false} fog={false} />
    </sprite>
  )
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

/**
 * Place du pool de lumières 3D (pénombre, obscurité). Chaude (torche, objet lumineux) : orange, scintille ; `shadow` : ombre portée.
 * `l` null = place libre, intensité 0 : le nombre de pointLight ne change jamais (pas de recompilation des shaders).
 */
function Lamp({ l, warm, k, shadow, tuiles }: { l: Light | null; warm: boolean; k: number; shadow: boolean; tuiles: boolean }) {
  const ref = useRef<THREE.PointLight>(null)
  const base = l ? (4 + l.radius * 3) * k : 0, reach = l ? l.radius * 1.8 + 1 : 1
  useFrame(({ clock }) => {
    if (!warm || !l || !ref.current) return
    const t = clock.elapsedTime + l.x * 1.7 + l.y * 3.1 // déphasé par position : les flammes ne battent pas ensemble
    ref.current.intensity = base * (1 + 0.06 * Math.sin(t * 9) + 0.04 * Math.sin(t * 23.7))
  })
  // ombre : cube de 512², near 0,4 (le verre d'une lanterne autour de la lumière ne bouche pas tout), far = portée
  // hauteur de la flamme : TileDef.lightY (bougie, foyer, lustre), sinon 1,4 (torche posée, pion) ; x/y déjà décalés par lightSources (lightOff)
  return <pointLight ref={ref} position={l ? [l.x + 0.5, l.h ?? 1.4, l.y + 0.5] : [0, -5, 0]} color={warm ? (tuiles ? '#ff9a4a' : '#ffb46b') : '#cfd8ff'} intensity={base} distance={reach} decay={warm && tuiles ? 1.3 : 1.1}
    castShadow={shadow} shadow-mapSize={[512, 512]} shadow-camera-near={0.4} shadow-camera-far={reach} shadow-radius={3} shadow-bias={-0.003} />
}
// shortcut: au plus 8 lumières et 2 ombres (halos lointains perdus, visibilité inchangée), relever si une grande taverne en manque et que le GPU suit
const MAX_LAMPS = 8 // taille fixe du pool ; au-delà, les plus loin des pions sont éteintes en 3D (coût par fragment proportionnel au nombre de lumières)
const LAMP_SHADOWS = 2 // ombres de lumières chaudes en tuiles (6 rendus de profondeur chacune, à la demande)

/**
 * Ombres à la demande : cartes d'ombre (soleil, lampes) recalculées seulement pendant les images demandées par `shadowDirty`
 * (pions, objets, figurines, blocs montés, ombre glissante du soleil) au lieu de chaque image.
 */
function ShadowOnDemand() {
  const gl = useThree(s => s.gl)
  useLayoutEffect(() => {
    gl.shadowMap.autoUpdate = false
    shadowDirty()
    return () => { gl.shadowMap.autoUpdate = true }
  }, [gl])
  useFrame(() => {
    if (SHADOW.frames <= 0) return
    SHADOW.frames--
    gl.shadowMap.needsUpdate = true
  })
  return null
}

/** Texture du masque (`shadeAlpha`) : sRGB (+ toneMapped={false} côté plan : même teinte que le fond, comme en 2D). */
function shadeTexture(a: Uint8ClampedArray, cols: number, rows: number) {
  const t = new THREE.CanvasTexture(alphaCanvas(a, cols * SHADE_K + 2, rows * SHADE_K + 2))
  t.colorSpace = THREE.SRGBColorSpace
  // masque peu défini (SHADE_K par case), toujours agrandi : sans mipmap, un mur vu de face ne l'échantillonne pas flou
  t.generateMipmaps = false
  t.minFilter = THREE.LinearFilter
  return t
}

/** Durée (s) du fondu du masque quand une zone est débloquée (`map.unlocked` change). */
const UNLOCK_FADE = 0.8
/** Durée (s) du fondu quand le pion du joueur passe dans une autre zone (`onlyZone` change). */
const ZONE_FADE = 0.5
/**
 * Fondu au déblocage et au changement de zone : garde l'alpha affiché avant le changement de `unlocked` ou de `zone`
 * dans `SHADE.shadePrev` et fait monter `SHADE.shadeMix` de 0 à 1 (shadePatch et fadePlane mélangent les deux).
 * Un déplacement dans la zone reste instantané ; deux changements rapprochés repartent de ce qui est affiché (un seul fondu).
 * `onZone(zone)` : appelé à la fin du fondu (ou tout de suite sans fondu, et au montage) pour que Map3D démonte l'ancienne zone.
 */
function UnlockFade({ alpha, unlocked, zone, onZone, cols, rows }: {
  alpha: Uint8ClampedArray | null; unlocked: unknown; zone: number | undefined; onZone: (z: number | undefined) => void; cols: number; rows: number
}) {
  const st = useRef({ alpha, unlocked, zone, prev: null as Uint8ClampedArray | null, tex: null as THREE.Texture | null, mix: 1, dur: UNLOCK_FADE })
  useLayoutEffect(() => {
    const s = st.current, zoned = zone !== s.zone
    if ((unlocked !== s.unlocked || zoned) && alpha && s.alpha && alpha.length === s.alpha.length) {
      const was = s.alpha, prev = s.prev
      s.prev = prev ? was.map((v, i) => prev[i] + (v - prev[i]) * s.mix) : was // ce qui est à l'écran (fondu en cours compris)
      s.tex?.dispose()
      s.tex = shadeTexture(s.prev, cols, rows)
      s.mix = 0
      s.dur = zoned ? ZONE_FADE : UNLOCK_FADE
      SHADE.shadePrev.value = s.tex
      SHADE.shadeMix.value = 0
    } else if (zoned && !s.tex) onZone(zone) // pas de masque à fondre : bascule
    s.alpha = alpha
    s.unlocked = unlocked
    s.zone = zone
  }, [alpha, unlocked, zone, onZone, cols, rows])
  useFrame((_, dt) => {
    const s = st.current
    if (!s.tex) return
    s.mix = Math.min(1, s.mix + dt / s.dur)
    SHADE.shadeMix.value = s.mix
    if (s.mix < 1) return
    s.tex.dispose()
    s.tex = s.prev = null
    SHADE.shadePrev.value = null
    onZone(s.zone)
  })
  useEffect(() => {
    const s = st.current
    onZone(s.zone) // remonté (autre carte, mode scène) : pas de fondu en cours, la zone affichée est celle du pion
    return () => { s.tex?.dispose(); SHADE.shadePrev.value = null; SHADE.shadeMix.value = 1 }
  }, [onZone])
  return null
}

const FOLLOW_OFFSET = new THREE.Vector3(0, 18, 17) // 3D : décalage initial de la caméra (≈ 22 cases de champ, fov 45°)
type Controls = { target: THREE.Vector3; update: () => void }
const step = new THREE.Vector3()

/**
 * Grande carte, côté joueur : la cible des contrôles suit `at` (barycentre des pions du groupe, coordonnées monde), en douceur,
 * et pendant une marche le barycentre affiché (`m.at`, `PawnMotion`) ;
 * la caméra garde son décalage (le joueur tourne et zoome librement, un déplacement de pion recentre). Cadrage initial proche.
 */
function Follow({ x, z, m, cols, rows }: { x: number; z: number; m: Motion; cols: number; rows: number }) {
  const camera = useThree(s => s.camera)
  const controls = useThree(s => s.controls) as unknown as Controls | null
  const goal = useRef<THREE.Vector3 | null>(null)
  const placed = useRef(false)
  useEffect(() => {
    if (!controls) return
    const p = new THREE.Vector3(x, 0, z)
    if (placed.current) { goal.current = p; return }
    placed.current = true
    camera.position.copy(p).add(FOLLOW_OFFSET)
    controls.target.copy(p)
    controls.update()
  }, [x, z, controls]) // pas au redimensionnement ni au zoom
  useFrame((_, dt) => {
    if (m.partyMoving && controls) goal.current = (goal.current ?? new THREE.Vector3()).set(m.at.x - cols / 2, 0, m.at.z - rows / 2) // suit la marche affichée
    const g = goal.current
    if (!g || !controls) return
    step.copy(g).sub(controls.target).multiplyScalar(Math.min(1, dt * 4))
    controls.target.add(step)
    camera.position.add(step)
    controls.update()
    if (controls.target.distanceToSquared(g) < 1e-4) goal.current = null
  })
  return null
}

/** Grande carte : demi-côté (en cases) de la caméra d'ombre du soleil, centrée sur la cible des contrôles. */
const SUN_HALF = 20
/** Pas (en cases, arrondi à un nombre entier de texels) dont avance l'ombre glissante : elle n'est recalculée qu'à chaque pas. */
const SUN_STEP = 4
const SUN_TUILES = new THREE.Vector3(1.3, 1, 0.5).normalize(), SUN_IMAGE = new THREE.Vector3(1, 2, 1).normalize() // directions du soleil (cf. sunAt)
const ORIGIN = new THREE.Vector3(), sunRot = new THREE.Matrix4(), sunInv = new THREE.Matrix4(), sunP = new THREE.Vector3()
/**
 * Ombre du soleil sur une grande carte : cadrée sur 2 × SUN_HALF cases autour de la cible des contrôles et déplacée avec elle,
 * par pas de SUN_STEP cases (un nombre entier de texels : pas de scintillement des bords d'ombre) dans le repère de la lumière ;
 * chaque pas redemande les ombres (`shadowDirty`), une caméra immobile n'en recalcule aucune. `dir` : direction du soleil (normée).
 * shortcut: hors de ce carré, pas d'ombre du soleil (MJ dézoomé, horizon en vue rasante), cascades d'ombre si ça se voit
 */
function SunFollow({ sun, dir, dist, res }: { sun: RefObject<THREE.DirectionalLight | null>; dir: THREE.Vector3; dist: number; res: number }) {
  const controls = useThree(s => s.controls) as unknown as Controls | null
  useFrame(() => {
    const l = sun.current
    if (!l || !controls) return
    const texel = (2 * SUN_HALF) / res, step = texel * Math.round(SUN_STEP / texel)
    sunRot.lookAt(dir, ORIGIN, l.up) // même orientation que la caméra d'ombre (position → cible)
    sunP.copy(controls.target).applyMatrix4(sunInv.copy(sunRot).transpose())
    sunP.set(Math.round(sunP.x / step) * step, Math.round(sunP.y / step) * step, Math.round(sunP.z / step) * step).applyMatrix4(sunRot) // z aussi : sinon la lumière bouge à chaque image
    if (l.target.position.distanceToSquared(sunP) < 1e-6) return
    shadowDirty() // l'ombre glissante a avancé d'un pas
    l.position.copy(sunP).addScaledVector(dir, dist)
    l.target.position.copy(sunP)
    l.target.updateMatrixWorld()
  })
  return null
}

// 1 case = 1 unité ; la case (x, y) a son centre en (x + .5, 0, y + .5) dans le groupe carte.
export function Map3D({ state, assets, me, selected, select, tool, onCell, moveMode = 'marche', rangePreview }: MapProps) {
  const map = activeMap(state)
  const isMj = me.role === 'mj'
  const tokens = state.tokens.filter(t => t.mapId === map.id)
  // joueur sur une carte à zones : il ne voit que la zone de son pion (le reste est caché comme une zone verrouillée)
  const mine = isMj ? undefined : tokens.find(t => t.playerId === me.id)
  const zone = mine && mapZones(map).length ? zoneAt(map, mine.x, mine.y) : -1
  const onlyZone = zone >= 0 ? zone : undefined
  const inZone = (x: number, y: number) => onlyZone === undefined || zoneAt(map, x, y) === onlyZone
  const vis = useMemo(() => visibleCells(map, state.tokens, onlyZone), [map, state.tokens, onlyZone]) // une passe par changement d'état, pas un isVisible par objet
  // fondu de zone : la zone quittée garde ses objets et son décor montés (le masque les efface) jusqu'à la fin du fondu (UnlockFade → setFromZone)
  // shortcut: aller-retour A → B → A pendant le fondu : B disparaît d'un coup (une seule zone quittée gardée), à garder une liste si ça se voit
  const [fromZone, setFromZone] = useState(onlyZone)
  const decorVis = useMemo(() => {
    if (fromZone === onlyZone) return vis
    const was = visibleCells(map, state.tokens, fromZone)
    return vis.map((v, i) => v | was[i])
  }, [vis, fromZone, onlyZone, map, state.tokens])
  const canSee = (x: number, y: number) => isMj || !!vis[y * map.cols + x]
  const seeDecor = (x: number, y: number) => isMj || !!decorVis[y * map.cols + x] // décor et lumières (pions : `canSee`, non patchés, ils basculent)
  const shown = tokens.filter(t => (t.playerId ? inZone(t.x, t.y) : canSee(t.x, t.y)))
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
  const alpha = useMemo(() => shadeAlpha(map, state.tokens, isMj, onlyZone), [map, state.tokens, isMj, onlyZone])
  const fog = useMemo(() => alpha && shadeTexture(alpha, map.cols, map.rows), [alpha, map.cols, map.rows])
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
    .filter(l => seeDecor(Math.min(map.cols - 1, Math.max(0, Math.round(l.x))), Math.min(map.rows - 1, Math.max(0, Math.round(l.y)))))
    .sort((a, b) => near(a) - near(b))
  const warmOf = (l: Light) => l.radius !== VISION[map.vision].radius // torche ou objet lumineux ; sinon vision propre d'un joueur (bleutée)
  const span = Math.max(map.cols, map.rows)
  const big = span > BIG_MAP
  // pool fixe : les LAMP_SHADOWS premières places projettent une ombre (chaudes les plus proches, ou vides), les autres non
  // shortcut: pas d'ombre de lampe sur une grande carte (cubes recalculés à chaque pas de l'ombre glissante du soleil, tous les objets instanciés dedans), à rendre si les lampes ont leur propre déclencheur d'ombre
  const shadowSlots = tuiles && !big ? LAMP_SHADOWS : 0
  const shadowed = lamps.filter(warmOf).slice(0, shadowSlots)
  const pool = [...shadowed, ...Array(shadowSlots - shadowed.length).fill(null), ...lamps.filter(l => !shadowed.includes(l))].slice(0, MAX_LAMPS)
  const follow = big && !isMj && !scene // le MJ garde la vue de toute la carte
  const party = shown.filter(t => t.playerId)
  // barycentre des pions du groupe en coordonnées monde (centre de la carte sans pion)
  const partyAt = (k: 'x' | 'y', n: number) => (party.length ? party.reduce((a, t) => a + t[k] + 0.5, 0) / party.length - n / 2 : 0)
  const sunAt = tuiles ? [span * 1.3, span, span * 0.5] as const : [span, span * 2, span] as const
  const sunRes = tuiles ? 2048 : 1024
  const sun = useRef<THREE.DirectionalLight>(null)
  // clic-chemin (moveAlong) : pion déplacé, PM s'il est limité (combat) ; aperçu au survol dans PathPreview
  const mover = moverOf(tokens, me, selected, tool)
  const budget = mover && budgetOf(state, mover, isMj)
  // pions vus (MJ : tous) : seuls contournés par l'aperçu et le chemin envoyé, comme la validation de l'hôte (un pion caché n'est pas trahi) ;
  // cliquer la case d'un pion vu et affiché le sélectionne
  // aperçu de portée (survol d'une compétence) : recalculé seulement si le pion bouge ou la portée change
  const rt = rangePreview ? shown.find(t => t.id === rangePreview.tokenId) : undefined
  const rangeAt = useRangeCells(map.cols, map.rows, rt?.x, rt?.y, rt && rangePreview?.range)
  const ranged = rt && rangeAt && { cells: rangeAt, color: tokenLook(state, rt).color }
  const seen = seenTokens(map, state.tokens, me.id, isMj) // quelques pions : pas de mémo (le compilateur React le refuse ici)
  // shortcut: pion vu (isVisible) mais d'une autre zone que celle affichée en 3D : contourné et sans aperçu sur sa case, ce qui l'indique, à filtrer comme `shown` si la 2D cache aussi les autres zones
  const pickable = seen.filter(t => shown.includes(t))
  // clic sur une case : pion vu → sélection ; sinon outil du MJ ou clic-chemin (envoyé seulement si l'hôte l'accepterait : chemin possible, PM suffisants)
  const clickCell = (c: { x: number; y: number }) => {
    const o = isMj && toPlace(c)
    const t = !o && !(isMj && tool.kind !== 'move') && tokenAt(pickable, map.id, c)
    if (o) dispatch({ type: 'placeObject', ...o })
    else if (isMj && tool.kind === 'objectErase') dispatch({ type: 'removeObject', x: c.x, y: c.y })
    else if (isMj && (tool.kind === 'light' || tool.kind === 'monster')) onCell(c.x, c.y)
    else if (t) select(t.id)
    else if (mover) {
      const p = planPath(map, seen, mover, c, moveMode, isMj, budget)
      if (p?.ok && p.path) dispatch({ type: 'moveAlong', tokenId: mover.id, path: p.path, mode: moveMode })
    }
  }
  // glisser un token : aperçu local, un seul moveToken au relâchement
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null)
  const [paint, setPaint] = useState<Stroke | null>(null) // pinceau : cases déjà peintes et dernière case pendant ce glisser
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
  // pion du tour actif affiché : la lumière du tour suit sa position affichée (PawnMotion)
  const turn = shown.find(t => t.id === active)
  // position affichée des pions : marcheurs synchronisés par Token.walk (walk.ts), un seul useFrame (PawnMotion)
  const [m] = useState(() => new Motion())
  const dead = new Set(tokens.filter(t => tokenHp(state, t)[0] <= 0).map(t => t.id)) // mort = état (Death01 figée), animations de combat : `state.log`
  // objets 3D portés : joueurs à personnage prédéfini seulement (squelette commun) ; monstres sans inventaire
  const heldOf = (t: Token) => (t.playerId && presetOf(state.players[t.playerId]?.model) ? heldItems(state.players[t.playerId]?.character) : [])
  const armed = new Set(tokens.filter(t => heldOf(t).some(h => h.kind === 'arme')).map(t => t.id))
  useLayoutEffect(() => m.sync(tokens, drag, turn?.id, party.map(t => t.id), dead, armed, state.log))
  const brush = (c: { x: number; y: number } | null, big: boolean, stroke: Stroke) => {
    const a = brushAction(tool, brushCells(map, c, big, stroke))
    if (a) dispatch(a)
  }
  // fin du glisser (pion ou pinceau) au relâchement n'importe où, hors du canvas compris (sinon le pinceau reste actif sans bouton)
  useEffect(() => {
    if (!drag && !paint) return
    const up = () => {
      setPaint(null)
      if (!drag) return
      const t = tokens.find(k => k.id === drag.id)
      setDrag(null)
      if (t && (drag.x !== t.x || drag.y !== t.y)) dispatch({ type: 'moveToken', tokenId: t.id, x: drag.x, y: drag.y })
    }
    window.addEventListener('pointerup', up)
    return () => window.removeEventListener('pointerup', up)
  })
  const ground = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), [])
  const objects = useMemo(() => (tuiles ? shownObjects(map, decorVis, isMj) : []), [tuiles, map, decorVis, isMj])
  // modèles à garder prêts : toute la zone du pion (objets encore dans le noir compris) et les zones débloquées voisines
  const preload = useMemo(() => {
    if (onlyZone === undefined || !tuiles) return []
    const zones = mapZones(map)
    const keep = new Set([onlyZone, ...zoneNeighbors(map, onlyZone).filter(k => map.unlocked?.[zones[k].id] === true)])
    return (map.objects ?? []).filter(o => keep.has(zoneAt(map, o.x, o.y))).map(o => o.id)
  }, [map, onlyZone, tuiles])
  // ombres : à recalculer quand la carte, un pion ou la zone affichée change
  useLayoutEffect(shadowDirty, [map, state.tokens, drag, onlyZone, fromZone])
  const cellOf = (ray: THREE.Ray) => {
    const p = ray.intersectPlane(ground, new THREE.Vector3())
    if (!p) return null
    const x = Math.floor(p.x + map.cols / 2), y = Math.floor(p.z + map.rows / 2)
    return x < 0 || y < 0 || x >= map.cols || y >= map.rows ? null : { x, y }
  }

  return (
    <div className="absolute inset-0" aria-label={`Carte ${map.name}, vue 3D`}>
      {/* grande carte : résolution plafonnée à 1 pixel CSS (le remplissage coûte le plus, lumières et PBR) */}
      <Canvas key={`${map.id}:${scene}`} shadows dpr={big ? 1 : [1, 2]}
        camera={{ position: scene ? [0, span * 0.4, map.rows / 2 + span * 0.6] : [0, span * 0.75, span * 0.7], fov: 45, far: 500 }}
        onPointerMissed={() => select(null)}>
        <color attach="background" args={[tuiles ? skyFor(map.vision, !isMj).fog : '#05070b']} />
        <ShadowOnDemand />
        {/* tuiles : ciel (fond, n'éclaire rien) et brume qui commence au coin de carte le plus éloigné de la caméra (carte entière nette) */}
        {tuiles && <Sky3D vision={map.vision} player={!isMj} sun={SUN_TUILES} />}
        {tuiles && <Haze vision={map.vision} player={!isMj} cols={map.cols} rows={map.rows} />}
        {tuiles && <Ambiance env={ambient * 0.22} />}
        {/* tuiles : ambiante basse (l'environnement fait le remplissage), soleil chaud plus bas (~36°), ombres plus longues et douces (2048², radius 4) */}
        <ambientLight intensity={ambient * (tuiles ? 0.12 : 1.6)} />
        {/* grande carte : ombre cadrée sur 2 × SUN_HALF cases autour de la cible (SunFollow place la lumière) au lieu de toute la carte */}
        <directionalLight ref={sun} position={big ? undefined : sunAt} color={tuiles ? '#ffe9d0' : '#ffffff'}
          intensity={ambient * (tuiles ? 2.2 : 1.4)} castShadow shadow-mapSize={[sunRes, sunRes]} shadow-bias={-0.0005}
          shadow-normalBias={tuiles ? 0.03 : 0} shadow-radius={tuiles ? 4 : 1}
          shadow-camera-left={big ? -SUN_HALF : -span} shadow-camera-right={big ? SUN_HALF : span} shadow-camera-top={big ? SUN_HALF : span}
          shadow-camera-bottom={big ? -SUN_HALF : -span} shadow-camera-far={span * 5} />
        {big && <SunFollow sun={sun} dir={tuiles ? SUN_TUILES : SUN_IMAGE} dist={span * 1.5} res={sunRes} />}
        <UnlockFade alpha={alpha} unlocked={map.unlocked} zone={onlyZone} onZone={setFromZone} cols={map.cols} rows={map.rows} />
        {scene
          // scène : caméra tenue face au décor (azimut, inclinaison et distance bornés, pas de panoramique)
          ? <OrbitControls makeDefault enabled={!drag && !paint} enablePan={false} minAzimuthAngle={-Math.PI / 4} maxAzimuthAngle={Math.PI / 4}
              minPolarAngle={Math.PI / 5} maxPolarAngle={Math.PI / 2.15} minDistance={3} maxDistance={span * 1.6} />
          : <OrbitControls makeDefault enabled={!drag && !paint} enableRotate={!placing} maxPolarAngle={Math.PI / 2.2} minDistance={3} maxDistance={span * 2.5} />}
        {import.meta.env.DEV && <DevCam />}
        <PawnMotion m={m} />
        {follow && <Follow x={partyAt('x', map.cols)} z={partyAt('y', map.rows)} m={m} cols={map.cols} rows={map.rows} />}
        <group position={[-map.cols / 2, 0, -map.rows / 2]}>
          {/* sol de base (reçoit tous les clics) ; en tuiles, sous l'eau du nature-kit (−0,05) et visible là où aucune tuile n'est peinte */}
          <mesh rotation-x={-Math.PI / 2} position={[map.cols / 2, tuiles ? -0.1 : 0, map.rows / 2]} receiveShadow
            onPointerDown={e => {
              if (!brushing) return
              e.stopPropagation()
              const stroke: Stroke = { seen: new Set() }
              setPaint(stroke)
              brush(cellOf(e.ray), e.nativeEvent.shiftKey, stroke)
            }}
            onPointerMove={e => {
              if (mover && !drag) m.aim(cellOf(e.ray))
              if (tool.kind !== 'object') return
              const c = cellOf(e.ray)
              if (c?.x !== hover?.x || c?.y !== hover?.y) setHover(c)
            }}
            onPointerOut={() => { setHover(null); m.aim(null) }}
            onClick={e => {
              e.stopPropagation()
              const c = cellOf(e.ray)
              if (!c || brushing || e.delta >= 4) return // clic franc seulement, pas un glisser de caméra
              clickCell(c)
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
          {/* horizon décoratif autour de la carte : MJ toujours, joueur de jour seulement (de nuit, tout hors lumière est noir) */}
          {/* shortcut: joueur de jour avec zones/brouillard : l'horizon (et l'eau du bord) se voit au-delà des zones cachées, à masquer si ça gâche la découverte */}
          {tuiles && (isMj || map.vision === 'jour') && <Guard fallback={null}><Suspense fallback={null}><Horizon3D map={map} sun={SUN_TUILES} light={ambient} /></Suspense></Guard>}
          {tuiles && (
            <Tiles3D tiles={map.tiles ?? []} cols={map.cols} objects={objects} pawns={shown.map(t => (drag?.id === t.id ? drag : t))}
              ghost={ghost && { ...ghost, ok: objectFits(map, ghost) }} preload={preload} />
          )}
          {/* grille au-dessus des tuiles (plancher : 0,06), discrète en 3D */}
          <lineSegments geometry={grid} position-y={tuiles ? 0.07 : 0.01} raycast={() => null}>
            <lineBasicMaterial color="#ffffff" transparent opacity={scene ? 0.04 : tuiles ? 0.06 : 0.1} onBeforeCompile={shadePatch} />
          </lineSegments>
          <Props3D props={shownProps(map, decorVis, isMj)} pawns={shown.map(t => (drag?.id === t.id ? drag : t))} />
          {fog && !shadeIn && (
            <mesh rotation-x={-Math.PI / 2} position={[map.cols / 2, tuiles ? 0.08 : 0.03, map.rows / 2]} raycast={() => null}>
              {/* plan agrandi de la marge du masque (1 échantillon = 1/SHADE_K case de chaque côté, opaque) : le bord de la carte ne fuit pas */}
              <planeGeometry args={[map.cols + 2 / SHADE_K, map.rows + 2 / SHADE_K]} />
              <meshBasicMaterial map={fog} transparent depthWrite={false} toneMapped={false} fog={false} onBeforeCompile={fadePlane} />
            </mesh>
          )}

          {map.vision !== 'jour' && Array.from({ length: MAX_LAMPS }, (_, i) => {
            const l = pool[i] ?? null, warm = !!l && warmOf(l)
            return <Lamp key={i} l={l} warm={warm} k={tuiles ? (warm ? 0.45 : 0.3) : 1} shadow={i < shadowSlots} tuiles={tuiles} />
          })}
          {map.lights.filter(l => seeDecor(l.x, l.y)).map((l, i) => (
            <mesh key={i} position={[l.x + 0.5, 0.35, l.y + 0.5]}>
              <coneGeometry args={[0.14, 0.7, 6]} />
              <meshBasicMaterial color="#ffb46b" />
            </mesh>
          ))}

          {(drag || paint) && (
            // plan géant invisible pendant le glisser (pion ou pinceau) : reçoit les mouvements même quand le pointeur quitte l'objet (relâchement : window)
            <mesh rotation-x={-Math.PI / 2} position={[map.cols / 2, 0.05, map.rows / 2]}
              onPointerMove={e => {
                const c = cellOf(e.ray)
                if (paint) brush(c, e.nativeEvent.shiftKey, paint)
                else if (drag && c && (c.x !== drag.x || c.y !== drag.y)) setDrag({ id: drag.id, ...c })
              }}>
              <planeGeometry args={[1000, 1000]} />
              <meshBasicMaterial transparent opacity={0} depthWrite={false} />
            </mesh>
          )}
          {/* lumière du tour actif : toujours montée (intensité 0 sans pion actif affiché) : nombre de lumières constant, pas de recompilation des shaders */}
          <pointLight ref={m.light} position={turn ? [turn.x + 0.5, 1.6, turn.y + 0.5] : [0, -5, 0]} color={TURN_COLOR} intensity={turn ? 6 : 0} distance={3.5} />
          {ranged && <RangePreview cells={ranged.cells} cols={map.cols} color={ranged.color} y={tuiles ? 0.095 : 0.035} />}
          {mover && !drag && <PathPreview m={m} map={map} tokens={seen} mover={mover} isMj={isMj} mode={moveMode} budget={budget} y={tuiles ? 0.1 : 0.04} />}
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
            const preset = presetOf(model)
            const url = preset ? import.meta.env.BASE_URL + CHARACTERS[preset].file : model && assets[model]
            return (
              // position et orientation affichées réécrites à chaque image par PawnMotion (marche, glisser) ; React ne repose
              // la position que quand elle change (arrivée d'un trajet, glisser) et PawnMotion repasse avant l'image suivante
              <group key={t.id} ref={g => m.pawn(t.id, g)} position={[at.x + 0.5, 0, at.y + 0.5]} onClick={e => { e.stopPropagation(); if (pickable.includes(t)) select(t.id); else if (e.delta < 4) clickCell(t) }}
                onPointerDown={e => {
                  // glisser = téléportation, MJ seulement ; un joueur clique une case (chemin)
                  if (!isMj || tool.kind !== 'move') return
                  e.stopPropagation()
                  setDrag({ id: t.id, x: t.x, y: t.y })
                }}>
                {url
                  ? <Guard key={url} fallback={pawn}><Suspense fallback={pawn}><Figure url={url} preset={preset} dead={look.dead} label={label} id={t.id} rigs={m.rigs} held={heldOf(t)} /></Suspense></Guard>
                  : pawn}
                {t.id === active && (
                  <mesh rotation-x={-Math.PI / 2} position-y={0.1}>
                    <ringGeometry args={[0.46, 0.58, 40]} />
                    <meshBasicMaterial color={TURN_COLOR} />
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
      {/* tuiles, nuit seulement : vignettage léger (voile CSS, pas de post-traitement), sous le HUD ; de jour il assombrissait le ciel */}
      {tuiles && map.vision !== 'jour' && <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(ellipse at center, transparent 45%, rgba(5,7,11,.65) 100%)' }} />}
    </div>
  )
}

/** Démo (dev seulement, éliminée du build) : caméra et contrôles exposés pour cadrer une vidéo depuis la console. */
function DevCam() {
  const { camera, controls, gl } = useThree()
  useEffect(() => { Object.assign(window, { __cam: { camera, controls, gl, canvas: gl.domElement } }) }, [camera, controls, gl])
  return null
}
