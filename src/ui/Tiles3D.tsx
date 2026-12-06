import { useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { TILE } from '../game/tiles'
import type { MapObject } from '../game/types'
import { Guard, forgetMaterial, hidesPawn, noRay, shadeAll, shaded, shadowDirty, useFade } from './Decor3D'
import { imageKey, instanceGroups } from './map'

// Rendu des cartes en tuiles (map.mode === 'tuiles'). Entrée = données seules ({tiles, objects}) : un générateur n'a rien d'autre à fournir.
// Contrat des modèles (docs/donnees.md) : 1 unité = 1 case, origine au centre de l'empreinte, base à y = 0, avant vers +z à rot 0.

// servi depuis public/ (pas un blob) : la texture externe Textures/colormap.png se résout par rapport à cette URL
const urlOf = (id: string) => import.meta.env.BASE_URL + TILE[id].file

/** Empreinte après rotation (rot impair : w et d échangés). */
export const footprint = (o: { id: string; rot: number }) => {
  const { w, d } = TILE[o.id]
  return o.rot % 2 ? [d, w] : [w, d]
}

// Repli (chargement ou modèle en erreur) : dalle ou bloc gris.
const GRAY = new THREE.MeshStandardMaterial({ color: '#6b7280', roughness: 1 })
const GRAY_TILE = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), GRAY)
const CUBE = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)

/** Un maillage du modèle de sol répété sur toutes ses cases (une instance par case). */
function FloorPart({ mesh, cells, cols }: { mesh: THREE.Mesh; cells: number[]; cols: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const mat = useMemo(() => shadeAll(mesh.material), [mesh]) // args stables : pas de nouvel InstancedMesh à chaque rendu
  useLayoutEffect(() => {
    const im = ref.current!, t = new THREE.Matrix4()
    cells.forEach((c, i) => im.setMatrixAt(i, t.makeTranslation((c % cols) + 0.5, 0, Math.floor(c / cols) + 0.5).multiply(mesh.matrixWorld)))
    im.instanceMatrix.needsUpdate = true
    im.computeBoundingSphere()
  }, [cells, cols, mesh])
  return <instancedMesh ref={ref} args={[mesh.geometry, mat, cells.length]} receiveShadow raycast={noRay} />
}

function Floor({ id, cells, cols }: { id: string; cells: number[]; cols: number }) {
  const { scene } = useGLTF(urlOf(id))
  const parts = useMemo(() => {
    scene.updateMatrixWorld(true)
    const out: THREE.Mesh[] = []
    scene.traverse(m => {
      if (!(m instanceof THREE.Mesh)) return
      out.push(m)
      // sols texturés (PBR) vus en biais : filtrage anisotrope, sinon flous dès quelques cases (three le borne au maximum du GPU)
      for (const t of Object.values(m.material as THREE.Material)) if (t instanceof THREE.Texture) t.anisotropy = 8
    })
    return out
  }, [scene])
  return <>{parts.map((m, i) => <FloorPart key={i} mesh={m} cells={cells} cols={cols} />)}</>
}

/**
 * Modèles d'objets en mémoire : compteur de références par URL (objets montés, fantôme, préchargement de Map3D).
 * À 0 pendant MODEL_TTL, le modèle est libéré : géométries (et fusions de `partsOf`), textures, matériaux et leurs variantes
 * masquée/estompée/fantôme, puis `useGLTF.clear`. Un retour le recharge (cache HTTP). Les sols ne passent pas par là (toujours montés).
 */
const MODEL_TTL = 30_000
const models = new Map<string, { refs: number; scene?: THREE.Object3D; timer?: ReturnType<typeof setTimeout> }>()
export function retainModel(url: string, scene?: THREE.Object3D) {
  let e = models.get(url)
  if (!e) models.set(url, (e = { refs: 0 }))
  clearTimeout(e.timer)
  e.refs++
  if (scene) e.scene = scene
}
export function releaseModel(url: string) {
  const e = models.get(url)
  if (!e || --e.refs > 0) return
  e.timer = setTimeout(() => { if (e.refs <= 0) freeModel(url) }, MODEL_TTL)
}
function freeModel(url: string) {
  const scene = models.get(url)?.scene
  models.delete(url)
  if (scene) {
    for (const k of sharedKeys.get(scene) ?? []) { const s = images.get(k); if (s && --s.refs <= 0) images.delete(k) }
    for (const p of partsCache.get(scene) ?? []) if (p.merged) p.geometry.dispose()
    partsCache.delete(scene)
    scene.traverse(m => {
      if (!(m instanceof THREE.Mesh)) return
      m.geometry.dispose()
      for (const x of [m.material].flat() as THREE.Material[]) {
        forgetMaterial(x)
        for (const c of ghosts) { c.get(x)?.dispose(); c.delete(x) }
        for (const t of Object.values(x)) if (t instanceof THREE.Texture) t.dispose() // texture GPU partagée : three ne la libère qu'au dernier utilisateur
        x.dispose()
      }
    })
  }
  useGLTF.clear(url)
}
/**
 * Images partagées entre modèles (ex. T_Trim_Metal_* dans 34 modèles médiévaux) : chaque .glb crée ses propres textures ;
 * `shareImages` leur donne la `Source` (image décodée) déjà connue pour la même URL (`imageKey`), comptée par modèle chargé.
 * three partage alors la texture GPU entre textures de même Source et mêmes réglages (`WebGLTextures`, clé = wrap, filtres,
 * anisotropie, flipY, colorSpace…) : des réglages différents gardent leur propre texture GPU, sans rien à faire ici ;
 * repeat/offset restent par texture (uniformes). Les objets Texture ne sont pas remplacés : matériaux masqués, estompés et
 * fantômes (clones de matériau, mêmes Texture) suivent. Fait au rendu, avant le premier envoi au GPU.
 * Textures sans entrée dans `parser.associations` (copie GLTFLoader pour `texCoord` > 0) : non partagées.
 */
const images = new Map<string, { source: THREE.Texture['source']; refs: number }>()
const sharedKeys = new WeakMap<THREE.Object3D, string[]>() // URLs d'images comptées par scène
type Parser = { json: Parameters<typeof imageKey>[0]; options: { path: string }; associations: Map<object, { textures?: number }> }
function shareImages({ scene, parser }: { scene: THREE.Object3D; parser: Parser }) {
  if (sharedKeys.has(scene)) return
  const keys = new Set<string>()
  scene.traverse(m => {
    if (!(m instanceof THREE.Mesh)) return
    for (const x of [m.material].flat() as THREE.Material[]) for (const t of Object.values(x)) {
      const i = t instanceof THREE.Texture ? parser.associations.get(t)?.textures : undefined
      const key = i === undefined ? null : imageKey(parser.json, parser.options.path, i)
      if (!key) continue
      let s = images.get(key)
      if (!s) images.set(key, (s = { source: t.source, refs: 0 }))
      if (!keys.has(key)) { keys.add(key); s.refs++ }
      t.source = s.source
    }
  })
  sharedKeys.set(scene, [...keys])
}
/** `useGLTF` d'un objet du catalogue, compté (voir `retainModel`), images partagées (`shareImages`). */
function useModel(id: string) {
  const url = urlOf(id), gltf = useGLTF(url), { scene } = gltf
  shareImages(gltf)
  useEffect(() => { retainModel(url, scene); return () => releaseModel(url) }, [url, scene])
  return scene
}

/**
 * Parties instanciables d'un modèle : les maillages de même matériau et mêmes attributs sont fusionnés en une géométrie
 * (transformation du maillage dans le modèle appliquée), les autres gardent leur géométrie et leur `matrixWorld`.
 * Grande maison médiévale : 119 maillages → 9 parties. En cache par scène (libéré avec le modèle).
 * Pas de maillage miroir (échelle négative) dans les packs (vérifié) : ses faces seraient retournées une fois fusionnées.
 */
type Part = { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[]; matrix: THREE.Matrix4; merged?: boolean }
const partsCache = new WeakMap<THREE.Object3D, Part[]>()
const IDENTITY = new THREE.Matrix4()
function partsOf(scene: THREE.Object3D): Part[] {
  const cached = partsCache.get(scene)
  if (cached) return cached
  scene.updateMatrixWorld(true)
  const alone: Part[] = [], buckets = new Map<string, THREE.Mesh[]>()
  scene.traverse(m => {
    if (!(m instanceof THREE.Mesh)) return
    const g = m.geometry as THREE.BufferGeometry, attrs = Object.entries(g.attributes)
    // matériaux multiples, attributs entrelacés ou morphs : pas de fusion
    if (Array.isArray(m.material) || attrs.some(([, a]) => !(a instanceof THREE.BufferAttribute)) || Object.keys(g.morphAttributes).length) {
      alone.push({ geometry: g, material: m.material, matrix: m.matrixWorld.clone() })
      return
    }
    const key = m.material.uuid + '|' + !!g.index + '|' + attrs.map(([n, a]) => `${n}:${a.itemSize}:${a.normalized}:${(a as THREE.BufferAttribute).array.constructor.name}`).sort().join()
    if (!buckets.has(key)) buckets.set(key, [])
    buckets.get(key)!.push(m)
  })
  const parts = [...alone]
  for (const list of buckets.values()) {
    const merged = list.length > 1 && mergeGeometries(list.map(m => m.geometry.clone().applyMatrix4(m.matrixWorld)))
    if (merged) parts.push({ geometry: merged, material: list[0].material, matrix: IDENTITY, merged: true })
    else parts.push(...list.map(m => ({ geometry: m.geometry, material: m.material, matrix: m.matrixWorld.clone() })))
  }
  partsCache.set(scene, parts)
  return parts
}

/** Matrice d'un objet placé : centre de l'empreinte tournée, quarts de tour dans le sens horaire vu de dessus (comme `Placed`). */
function placeMatrix(o: MapObject, out: THREE.Matrix4) {
  const [w, d] = footprint(o)
  return out.makeRotationY(-o.rot * Math.PI / 2).setPosition(o.x + w / 2, 0, o.y + d / 2)
}
const place = new THREE.Matrix4()

/** Une partie de modèle répétée sur tous les objets de `list` (un appel de dessin, ombre portée comprise). */
// shortcut: un InstancedMesh couvre tous les objets montés du modèle (sphère englobante large : pas d'élimination hors champ par objet ni de tri avant-arrière), découper par bloc si le GPU sature en sommets ou en surdessin
function Instances({ part, list }: { part: Part; list: MapObject[] }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const mat = useMemo(() => shadeAll(part.material), [part])
  const cap = 2 ** Math.ceil(Math.log2(list.length)) // capacité en puissance de 2 : un objet de plus ne recrée pas l'InstancedMesh
  useLayoutEffect(() => {
    const im = ref.current!
    list.forEach((o, i) => im.setMatrixAt(i, placeMatrix(o, place).multiply(part.matrix)))
    im.count = list.length
    im.instanceMatrix.needsUpdate = true
    im.computeBoundingSphere()
    shadowDirty()
  }, [list, part, cap])
  return <instancedMesh ref={ref} args={[part.geometry, mat, cap]} castShadow receiveShadow raycast={noRay} />
}

function ModelInstances({ id, list }: { id: string; list: MapObject[] }) {
  const scene = useModel(id)
  const parts = useMemo(() => partsOf(scene), [scene])
  return <>{parts.map((p, i) => <Instances key={i} part={p} list={list} />)}</>
}

// repli instancié d'un groupe : bloc gris à la taille de l'empreinte (avant rotation)
const grays = new Map<string, Part>()
const grayPart = (id: string) => {
  let p = grays.get(id)
  if (!p) grays.set(id, (p = { geometry: CUBE, material: GRAY, matrix: new THREE.Matrix4().makeScale(TILE[id].w * 0.9, Math.max(0.2, TILE[id].height), TILE[id].d * 0.9) }))
  return p
}

/**
 * Modèle cloné (géométries et matériaux partagés avec le cache useGLTF), pour un objet « spécial » (estompé, toit ouvert) ou le fantôme.
 * `material` : remplace chaque matériau (fantôme). `roofless` : cache les nœuds nommés `roof` du .glb (convention du pack médiéval, docs/donnees.md).
 */
function Model({ id, material, roofless = false }: { id: string; material?: (m: THREE.Material) => THREE.Material; roofless?: boolean }) {
  const scene = useModel(id)
  const obj = useMemo(() => {
    const c = scene.clone()
    c.traverse(m => {
      if (!(m instanceof THREE.Mesh)) return
      m.raycast = noRay // les clics vont au sol (case sous le pointeur)
      if (material) m.material = Array.isArray(m.material) ? m.material.map(material) : material(m.material)
      else { m.castShadow = m.receiveShadow = true; m.userData.base = m.material = shadeAll(m.material) }
    })
    return c
  }, [scene, material])
  // nom exact (GLTFLoader suffixe les doublons : roof_1) ; les toits Kenney (« roof-high-point ») restent affichés : maisons vides dedans
  useLayoutEffect(() => {
    obj.traverse(m => { if (/^roof(_\d+)?$/.test(m.name)) m.visible = !roofless })
    shadowDirty()
  }, [obj, roofless])
  return <primitive object={obj} />
}

/** Objet placé : centre de l'empreinte (x + w'/2, 0, y + d'/2), quarts de tour dans le sens horaire vu de dessus. */
function Placed({ o, children }: { o: MapObject; children: ReactNode }) {
  const def = TILE[o.id], [w, d] = footprint(o)
  return (
    <group position={[o.x + w / 2, 0, o.y + d / 2]} rotation-y={-o.rot * Math.PI / 2} userData={{ h: def.height, r: Math.max(w, d) }}>
      {children}
    </group>
  )
}

/** Bloc gris à la taille de l'empreinte (avant rotation : le groupe Placed tourne). */
const Block = ({ id }: { id: string }) => (
  <mesh geometry={CUBE} material={shaded(GRAY)} scale={[TILE[id].w * 0.9, Math.max(0.2, TILE[id].height), TILE[id].d * 0.9]} userData={{ base: shaded(GRAY) }} castShadow raycast={noRay} />
)

// fantôme de pose : semi-transparent, rouge si la pose est refusée (cache par matériau d'origine)
const ghosts = [new Map<THREE.Material, THREE.Material>(), new Map<THREE.Material, THREE.Material>()]
const ghostOf = (ok: boolean) => (m: THREE.Material) => {
  const cache = ghosts[ok ? 1 : 0]
  let g = cache.get(m)
  if (!g) {
    g = m.clone()
    Object.assign(g, { transparent: true, opacity: 0.55, depthWrite: false })
    if (!ok && 'color' in g) (g.color as THREE.Color).set('#ff3b3b')
    cache.set(m, g)
  }
  return g
}
const GHOST = [ghostOf(false), ghostOf(true)]

/** Côté (en cases) des blocs d'objets montés ou démontés d'un coup selon la distance à la cible de la caméra (objet rangé par sa case d'ancrage). */
const BLOCK = 16
// marge du rayon de montage : demi-diagonale d'un bloc (11,3) + débord des modèles hauts (pas de bloc qui apparaît à l'écran)
const BLOCK_MARGIN = BLOCK
const ray = new THREE.Raycaster(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3(), aim = new THREE.Vector3(), eye = new THREE.Vector3()
const CORNERS = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => new THREE.Vector2(x, y))
const keysOf = (s: string) => s.split(',').filter(Boolean).map(Number)

/**
 * Sol (instancié par id de tuile) + objets, chargés à la demande (seuls les modèles des objets montés ; cache useGLTF par URL, compté).
 * Objets : seuls les blocs de BLOCK cases proches de la cible de la caméra sont montés. Les objets ordinaires sont instanciés
 * (`instanceGroups` : un InstancedMesh par modèle et par partie fusionnée) ; les « spéciaux » (cachent un pion → estompés par
 * `useFade`, ou un pion dans l'empreinte → toit ouvert) sont des clones seuls. `preload` : ids à charger d'avance (zones voisines du joueur).
 */
export function Tiles3D({ tiles, cols, objects, pawns, ghost, preload = [] }: {
  tiles: string[]; cols: number; objects: MapObject[]; pawns: { x: number; y: number }[]
  ghost?: (MapObject & { ok: boolean }) | null
  preload?: string[]
}) {
  const floors = useMemo(() => {
    const by = new Map<string, number[]>()
    tiles.forEach((id, i) => { if (TILE[id]) { if (!by.has(id)) by.set(id, []); by.get(id)!.push(i) } })
    return [...by]
  }, [tiles])
  const root = useRef<THREE.Group>(null)
  useFade(root, pawns)
  const blocks = useMemo(() => {
    const by = new Map<string, { cx: number; cz: number; list: MapObject[] }>()
    for (const o of objects) {
      const bx = Math.floor(o.x / BLOCK), bz = Math.floor(o.y / BLOCK), k = `${bx},${bz}`
      if (!by.has(k)) by.set(k, { cx: (bx + 0.5) * BLOCK, cz: (bz + 0.5) * BLOCK, list: [] })
      by.get(k)!.list.push(o)
    }
    return by
  }, [objects])
  const [near, setNear] = useState<ReadonlySet<string>>(() => new Set()) // blocs montés
  const [hid, setHid] = useState('') // objets montés qui cachent un pion (clés y * cols + x)
  const nearRef = useRef(near), hidRef = useRef(hid)

  // monte les blocs proches de la cible des contrôles : rayon = sol vu par les coins de l'écran (+ marge) ;
  // vue rasante (un coin au-dessus de l'horizon) ou MJ dézoomé sur toute la carte = tout monté.
  // Puis : quels objets montés cachent un pion ? Un rendu React seulement si l'un des deux ensembles change.
  // shortcut: vue rasante = aucun tri (tout monté), borner le rayon (brume au loin) si une grande carte rame caméra basse
  useFrame(({ camera, controls }) => {
    const g = root.current, c = controls as unknown as { target: THREE.Vector3 } | null
    if (!g || !c) return
    let reach = 0
    for (const p of CORNERS) {
      ray.setFromCamera(p, camera)
      reach = Math.max(reach, ray.ray.intersectPlane(floor, hit) ? hit.distanceTo(c.target) : Infinity)
    }
    g.worldToLocal(aim.copy(c.target))
    const was = nearRef.current, next = new Set<string>()
    for (const [k, b] of blocks) {
      const dist = Math.hypot(b.cx - aim.x, b.cz - aim.z)
      // sortie un demi-bloc plus loin que l'entrée : un bloc au bord ne se monte et démonte pas à chaque image
      if (dist < reach + BLOCK_MARGIN || (was.has(k) && dist < reach + BLOCK_MARGIN + BLOCK / 2)) next.add(k)
    }
    if (next.size !== was.size || [...next].some(k => !was.has(k))) { nearRef.current = next; setNear(next) }
    g.worldToLocal(eye.copy(camera.position))
    const keys: number[] = []
    for (const k of next) for (const o of blocks.get(k)!.list) {
      const [w, d] = footprint(o)
      if (hidesPawn(eye, o.x + w / 2, o.y + d / 2, TILE[o.id].height, Math.max(w, d), pawns)) keys.push(o.y * cols + o.x)
    }
    const key = keys.join()
    if (key !== hidRef.current) { hidRef.current = key; setHid(key) }
  })

  const mounted = useMemo(() => [...near].flatMap(k => blocks.get(k)?.list ?? []), [near, blocks])
  // toit ouvert : un pion affiché dans l'empreinte (on voit l'intérieur)
  const openKey = mounted.filter(o => {
    const [w, d] = footprint(o)
    return pawns.some(p => p.x >= o.x && p.x < o.x + w && p.y >= o.y && p.y < o.y + d)
  }).map(o => o.y * cols + o.x).join()
  const { groups, special } = useMemo(() => instanceGroups(mounted, new Set([...keysOf(hid), ...keysOf(openKey)]), cols), [mounted, hid, openKey, cols])
  const open = new Set(keysOf(openKey))

  // préchargement (zones voisines du joueur) : gardé en mémoire tant qu'il est demandé
  const want = [...new Set(preload)].filter(id => TILE[id]).sort().join()
  useEffect(() => {
    const urls = want ? want.split(',').map(urlOf) : []
    for (const u of urls) { useGLTF.preload(u); retainModel(u) }
    return () => urls.forEach(releaseModel)
  }, [want])

  return (
    <>
      {floors.map(([id, cells]) => {
        const gray = <FloorPart mesh={GRAY_TILE} cells={cells} cols={cols} />
        return <Guard key={id} fallback={gray}><Suspense fallback={gray}><Floor id={id} cells={cells} cols={cols} /></Suspense></Guard>
      })}
      {groups.map(([id, list]) => {
        const gray = <Instances part={grayPart(id)} list={list} />
        return <Guard key={id} fallback={gray}><Suspense fallback={gray}><ModelInstances id={id} list={list} /></Suspense></Guard>
      })}
      <group ref={root}>
        {special.map(o => (
          <Placed key={`${o.x},${o.y},${o.id},${o.rot}`} o={o}>
            <Guard fallback={<Block id={o.id} />}><Suspense fallback={<Block id={o.id} />}><Model id={o.id} roofless={open.has(o.y * cols + o.x)} /></Suspense></Guard>
          </Placed>
        ))}
      </group>
      {ghost && TILE[ghost.id] && (
        <Placed o={ghost}>
          <Guard key={ghost.id} fallback={null}><Suspense fallback={null}><Model id={ghost.id} material={GHOST[+ghost.ok]} /></Suspense></Guard>
        </Placed>
      )}
    </>
  )
}
