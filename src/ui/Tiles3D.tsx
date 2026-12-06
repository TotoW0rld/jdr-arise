import { useGLTF } from '@react-three/drei'
import { Suspense, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import * as THREE from 'three'
import { TILE } from '../game/tiles'
import type { MapObject } from '../game/types'
import { Guard, noRay, shadeAll, shaded, useFade } from './Decor3D'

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
 * Modèle cloné (géométries et matériaux partagés avec le cache useGLTF). `material` : remplace chaque matériau (fantôme).
 * `roofless` : cache les nœuds nommés `roof` du .glb (convention du pack médiéval, docs/donnees.md) pour voir dedans.
 */
function Model({ id, material, roofless = false }: { id: string; material?: (m: THREE.Material) => THREE.Material; roofless?: boolean }) {
  const { scene } = useGLTF(urlOf(id))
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
  useLayoutEffect(() => obj.traverse(m => { if (/^roof(_\d+)?$/.test(m.name)) m.visible = !roofless }), [obj, roofless])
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

/**
 * Sol (instancié par id de tuile) + objets, chargés à la demande (seuls les ids présents ; cache useGLTF par URL).
 * Les objets passent par `useFade` (estompés quand ils cachent un pion), comme le décor Props3D.
 * shortcut: objets non instanciés (un clone par objet, pour l'estompage individuel), instancier si une carte dépasse quelques centaines d'objets.
 */
export function Tiles3D({ tiles, cols, objects, pawns, ghost, ortho = false }: {
  tiles: string[]; cols: number; objects: MapObject[]; pawns: { x: number; y: number }[]
  ghost?: (MapObject & { ok: boolean }) | null
  ortho?: boolean // vue de dessus : toits toujours cachés
}) {
  const floors = useMemo(() => {
    const by = new Map<string, number[]>()
    tiles.forEach((id, i) => { if (TILE[id]) { if (!by.has(id)) by.set(id, []); by.get(id)!.push(i) } })
    return [...by]
  }, [tiles])
  const root = useRef<THREE.Group>(null)
  useFade(root, pawns)
  return (
    <>
      {floors.map(([id, cells]) => {
        const gray = <FloorPart mesh={GRAY_TILE} cells={cells} cols={cols} />
        return <Guard key={id} fallback={gray}><Suspense fallback={gray}><Floor id={id} cells={cells} cols={cols} /></Suspense></Guard>
      })}
      <group ref={root}>
        {objects.map(o => {
          // toit caché en vue de dessus, ou en 3D quand un pion affiché est dans l'empreinte (on voit l'intérieur)
          const [w, d] = footprint(o)
          const open = ortho || pawns.some(p => p.x >= o.x && p.x < o.x + w && p.y >= o.y && p.y < o.y + d)
          return (
            <Placed key={`${o.x},${o.y},${o.id},${o.rot}`} o={o}>
              <Guard fallback={<Block id={o.id} />}><Suspense fallback={<Block id={o.id} />}><Model id={o.id} roofless={open} /></Suspense></Guard>
            </Placed>
          )
        })}
      </group>
      {ghost && TILE[ghost.id] && (
        <Placed o={ghost}>
          <Guard key={ghost.id} fallback={null}><Suspense fallback={null}><Model id={ghost.id} material={GHOST[+ghost.ok]} roofless={ortho} /></Suspense></Guard>
        </Placed>
      )}
    </>
  )
}
