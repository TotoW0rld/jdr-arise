import { useFrame } from '@react-three/fiber'
import { Component, useRef, type ReactNode, type RefObject } from 'react'
import * as THREE from 'three'
import type { MapProp, PropKind } from '../game/types'

// Décor 3D généré en code. Géométries et matériaux partagés par tous les éléments (créés une fois).
// Couleurs : les mêmes qu'en 2D (design.md « Décor de carte »).
const mat = (color: string, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness, flatShading: true })
const M = {
  trunk: mat('#5a3d26'), leaves: mat('#2f6b3a'), leaves2: mat('#3d8a4a'), rock: mat('#7a7f87'),
  stone: mat('#8a8478'), wood: mat('#8b5a2b', 0.8), wall: mat('#5c6270'), column: mat('#b9b4a8', 0.7),
  cut: mat('#a07850'), berry: mat('#b8433a'),
  water: new THREE.MeshStandardMaterial({ color: '#3f9bd6', roughness: 0.25, transparent: true, opacity: 0.5, depthWrite: false }),
}
const box = new THREE.BoxGeometry(1, 1, 1)
const rock = (() => {
  // dodécaèdre déformé : le décalage dépend de la position du sommet, les faces restent jointives
  const g = new THREE.DodecahedronGeometry(0.4, 0)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const k = 1 + 0.22 * Math.sin(p.getX(i) * 12.9 + p.getY(i) * 7.3 + p.getZ(i) * 4.1)
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k)
  }
  g.computeVertexNormals()
  return g
})()
const G = {
  trunk: new THREE.CylinderGeometry(0.08, 0.12, 0.7, 7), crown: new THREE.IcosahedronGeometry(0.42, 0),
  crown2: new THREE.IcosahedronGeometry(0.3, 0), column: new THREE.CylinderGeometry(0.26, 0.3, 1.7, 14),
  log: new THREE.CylinderGeometry(0.13, 0.13, 0.86, 8).rotateZ(Math.PI / 2), // couché selon x
  bush: new THREE.IcosahedronGeometry(0.22, 1),
  // dalle d'eau pleine case juste au-dessus du sol : les cases voisines se raccordent sans joint
  water: new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
}

type V3 = [number, number, number]
type Piece = { g: THREE.BufferGeometry; m: THREE.Material; p: V3; s?: V3; r?: number }
const MODELS: Record<PropKind, { h: number; pieces: Piece[] }> = {
  arbre: { h: 1.7, pieces: [
    { g: G.trunk, m: M.trunk, p: [0, 0.35, 0] }, { g: G.crown, m: M.leaves, p: [0, 1.0, 0] },
    { g: G.crown2, m: M.leaves2, p: [0.08, 1.38, -0.05] },
  ] },
  rocher: { h: 0.6, pieces: [{ g: rock, m: M.rock, p: [0, 0.24, 0], s: [1.05, 0.7, 0.95] }] },
  muret: { h: 0.5, pieces: [
    { g: box, m: M.stone, p: [-0.32, 0.15, 0], s: [0.32, 0.3, 0.3] }, { g: box, m: M.stone, p: [0.01, 0.18, 0.02], s: [0.32, 0.36, 0.32] },
    { g: box, m: M.stone, p: [0.33, 0.13, -0.02], s: [0.3, 0.26, 0.28] }, { g: box, m: M.stone, p: [-0.14, 0.42, 0], s: [0.3, 0.16, 0.26], r: 0.1 },
  ] },
  caisses: { h: 0.8, pieces: [
    { g: box, m: M.wood, p: [-0.15, 0.225, 0.12], s: [0.45, 0.45, 0.45] }, { g: box, m: M.wood, p: [0.2, 0.19, -0.14], s: [0.38, 0.38, 0.38], r: 0.35 },
    { g: box, m: M.wood, p: [-0.12, 0.61, 0.1], s: [0.32, 0.32, 0.32], r: 0.5 },
  ] },
  mur: { h: 1.8, pieces: [{ g: box, m: M.wall, p: [0, 0.9, 0], s: [1, 1.8, 1] }] },
  colonne: { h: 2, pieces: [
    { g: box, m: M.column, p: [0, 0.06, 0], s: [0.72, 0.12, 0.72] }, { g: G.column, m: M.column, p: [0, 0.97, 0] },
    { g: box, m: M.column, p: [0, 1.89, 0], s: [0.68, 0.14, 0.68] },
  ] },
  eau: { h: 0, pieces: [{ g: G.water, m: M.water, p: [0, 0.015, 0] }] }, // h = 0 : jamais estompée, pas d'ombre
  tronc: { h: 0.45, pieces: [
    { g: G.log, m: M.trunk, p: [0, 0.13, 0] }, { g: G.log, m: M.trunk, p: [0.05, 0.13, 0.27], s: [0.8, 0.85, 0.85], r: 0.25 },
    { g: G.log, m: M.cut, p: [0.02, 0.35, 0.13], s: [0.7, 0.8, 0.8], r: -0.15 },
  ] },
  buisson: { h: 0.5, pieces: [
    { g: G.bush, m: M.leaves, p: [0, 0.18, 0], s: [1.5, 0.9, 1.5] }, { g: G.bush, m: M.berry, p: [-0.15, 0.26, 0.1], s: [0.9, 0.75, 0.9] },
    { g: G.bush, m: M.berry, p: [0.17, 0.24, -0.08], s: [0.8, 0.7, 0.8] }, { g: G.bush, m: M.berry, p: [0.02, 0.34, -0.15], s: [0.7, 0.6, 0.7] },
  ] },
}

/**
 * Masque d'obscurité du joueur dans les matériaux (sol, décor, objets en tuiles) : chaque fragment prend la couleur
 * du masque `shadeCanvas` à sa position monde (x, z), comme le plan posé au sol, mais sur toute la hauteur (toits compris).
 * Uniforms partagés par tous les matériaux patchés, réglés par Map3D : `shadeBox` = coin monde (x, z) et taille du masque.
 */
// `shadeSat` : saturation du décor (1 = inchangé ; < 1 en tuiles : teinte terne et légèrement chaude, pions et étiquettes non patchés restent vifs)
// `shadePrev` / `shadeMix` : fondu au déblocage d'une zone (alpha = mix(ancien masque, masque, shadeMix), voir UnlockFade dans Map3D)
// define `NO_SHADE` (horizon, Horizon3D.tsx) : désaturation seule, pas de masque (hors carte, la texture étirée ferait des traînées)
// Brume (`scene.fog`) : appliquée par three APRÈS ce mélange (fog_fragment suit colorspace_fragment) : le caché lointain se fond dans la brume
export const SHADE = {
  shadeMap: { value: null as THREE.Texture | null }, shadeBox: { value: new THREE.Vector4() }, shadeOn: { value: 0 }, shadeSat: { value: 1 },
  shadePrev: { value: null as THREE.Texture | null }, shadeMix: { value: 1 },
}
export function shadePatch(s: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }) {
  Object.assign(s.uniforms, SHADE)
  s.vertexShader = 'varying vec2 vShadeXZ;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
    vec4 shadeP = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      shadeP = instanceMatrix * shadeP;
    #endif
    vShadeXZ = (modelMatrix * shadeP).xz;`)
  // après la conversion de couleur : même mélange que le plan transparent du masque
  s.fragmentShader = 'uniform sampler2D shadeMap;\nuniform sampler2D shadePrev;\nuniform float shadeMix;\nuniform vec4 shadeBox;\nuniform float shadeOn;\nuniform float shadeSat;\nvarying vec2 vShadeXZ;\n'
    + s.fragmentShader.replace('#include <colorspace_fragment>', `#include <colorspace_fragment>
    gl_FragColor.rgb = mix(vec3(dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114))) * vec3(1.06, 1.0, 0.88), gl_FragColor.rgb, shadeSat);
    #ifndef NO_SHADE
    if (shadeOn > 0.5) {
      vec2 shadeUv = (vShadeXZ - shadeBox.xy) / shadeBox.zw;
      vec2 shadeT = vec2(shadeUv.x, 1.0 - shadeUv.y);
      vec4 shadeC = texture2D(shadeMap, shadeT);
      float shadeA = mix(texture2D(shadePrev, shadeT).a, shadeC.a, shadeMix);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(shadeC.rgb, 1.0)).rgb, shadeA);
    }
    #endif`)
}
/** Plan du masque (MJ, `meshBasicMaterial map`) : même fondu au déblocage que `shadePatch`. */
export function fadePlane(s: { uniforms: Record<string, THREE.IUniform>; fragmentShader: string }) {
  Object.assign(s.uniforms, { shadePrev: SHADE.shadePrev, shadeMix: SHADE.shadeMix })
  s.fragmentShader = 'uniform sampler2D shadePrev;\nuniform float shadeMix;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
    diffuseColor.a = mix(texture2D(shadePrev, vMapUv).a, diffuseColor.a, shadeMix);`)
}
// clone patché de chaque matériau (le cache useGLTF et le fantôme gardent les originaux)
const shadedMats = new Map<THREE.Material, THREE.Material>()
export const shaded = (m: THREE.Material) => {
  let s = shadedMats.get(m)
  if (!s) { s = m.clone(); s.onBeforeCompile = shadePatch; shadedMats.set(m, s) }
  return s
}

// Variante semi-transparente de chaque matériau, pour un élément qui cache un pion.
const faded = new Map<THREE.Material, THREE.Material>()
const fadedOf = (m: THREE.Material) => {
  let f = faded.get(m)
  if (!f) {
    f = m.clone()
    Object.assign(f, { transparent: true, opacity: 0.28, depthWrite: false, onBeforeCompile: m.onBeforeCompile }) // clone() ne copie pas le patch
    faded.set(m, f)
  }
  return f
}
type Mat = THREE.Material | THREE.Material[]
const fadeAll = (m: Mat) => (Array.isArray(m) ? m.map(fadedOf) : fadedOf(m))
export const shadeAll = (m: Mat) => (Array.isArray(m) ? m.map(shaded) : shaded(m))
export const noRay = () => null
const cam = new THREE.Vector3(), center = new THREE.Vector3(), q = new THREE.Vector3(), d = new THREE.Vector3()

/** Le point q0 d'un élément de rayon `r` (en cases) est-il entre la caméra et le pion p (à moins de 0,6 × r case du rayon) ? */
function hides(c: THREE.Vector3, q0: THREE.Vector3, px: number, pz: number, r: number) {
  d.set(px - c.x, 0.6 - c.y, pz - c.z)
  const t = q.copy(q0).sub(c).dot(d) / d.lengthSq()
  return t > 0 && t < 1 && q.copy(c).addScaledVector(d, t).distanceTo(q0) < 0.6 * r
}
/**
 * L'élément posé en (x, z) (repère du groupe carte), de hauteur `h` et rayon `r` (en cases), cache-t-il un pion à la caméra `c`
 * (même repère) ? Trois points sur sa hauteur : le haut d'un mur cache aussi un pion. h = 0 (eau, sol) : jamais.
 */
export const hidesPawn = (c: THREE.Vector3, x: number, z: number, h: number, r: number, pawns: { x: number; y: number }[]) =>
  !!h && pawns.some(p => [0.2, 0.5, 0.85].some(k => hides(c, center.set(x, h * k, z), p.x + 0.5, p.y + 0.5, r)))

/**
 * Estompe les enfants de `root` placés entre la caméra et un pion (décor `Props3D`, objets spéciaux de `Tiles3D`).
 * Chaque enfant porte `userData {h, r}` (hauteur et rayon en cases, h = 0 : jamais estompé) ; chaque mesh `userData.base` (son matériau normal).
 */
export function useFade(root: RefObject<THREE.Group | null>, pawns: { x: number; y: number }[]) {
  useFrame(({ camera }) => {
    const g = root.current
    if (!g) return
    g.worldToLocal(cam.copy(camera.position))
    for (const o of g.children) {
      const hide = hidesPawn(cam, o.position.x, o.position.z, o.userData.h, o.userData.r, pawns)
      if (o.userData.faded === hide) continue
      o.userData.faded = hide
      o.traverse(m => { if (m instanceof THREE.Mesh && m.userData.base) m.material = hide ? fadeAll(m.userData.base) : m.userData.base })
    }
  })
}

/**
 * Ombres à la demande : Map3D coupe `shadowMap.autoUpdate` et ne recalcule les cartes d'ombre (soleil, lampes) que
 * pendant les images demandées ici. À appeler quand un objet qui projette une ombre apparaît, disparaît ou bouge.
 */
export const SHADOW = { frames: 0 }
export const shadowDirty = () => { SHADOW.frames = Math.max(SHADOW.frames, 2) } // 2 : le changement peut arriver après le useFrame de l'image en cours

/** Oublie (et libère) les variantes masquée et estompée d'un matériau de modèle déchargé (voir `useModel`, Tiles3D). */
export function forgetMaterial(m: THREE.Material) {
  const s = shadedMats.get(m)
  for (const k of [m, s]) {
    const f = k && faded.get(k)
    if (f) { f.dispose(); faded.delete(k!) }
  }
  s?.dispose()
  shadedMats.delete(m)
}

// Modèle .glb : erreur de chargement → on affiche le repli, jamais de plantage de la carte.
export class Guard extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

/**
 * Décor de la carte (coordonnées du groupe carte : case (x, y) centrée en (x + .5, 0, y + .5)).
 * À chaque image, un élément placé entre la caméra et un pion devient semi-transparent.
 * shortcut: un mesh par pièce (pas d'InstancedMesh), passer à l'instancing si une carte dépasse quelques centaines d'éléments.
 */
export function Props3D({ props, pawns }: { props: MapProp[]; pawns: { x: number; y: number }[] }) {
  const root = useRef<THREE.Group>(null)
  const murets = new Set(props.filter(p => p.kind === 'muret').map(p => `${p.x},${p.y}`))
  useFade(root, pawns)
  return (
    <group ref={root}>
      {props.map(p => {
        const model = MODELS[p.kind]
        // orientation : aléatoire stable pour les éléments ronds ; un muret suit ses voisins
        const turn = p.kind === 'muret' ? (murets.has(`${p.x},${p.y - 1}`) || murets.has(`${p.x},${p.y + 1}`) ? Math.PI / 2 : 0)
          : p.kind === 'mur' || p.kind === 'colonne' || p.kind === 'eau' ? 0 : ((p.x * 73 + p.y * 151) % 360) * Math.PI / 180
        return (
          // size : modèle à l'échelle d'un bloc, centré sur la case d'ancrage (ex. arbre 3×3 ancré sur la case centrale)
          <group key={`${p.x},${p.y}`} position={[p.x + 0.5, 0, p.y + 0.5]} rotation-y={turn} scale={p.size ?? 1} userData={{ h: model.h * (p.size ?? 1), r: p.size ?? 1 }}>
            {model.pieces.map((k, i) => (
              <mesh key={i} geometry={k.g} material={shaded(k.m)} userData={{ base: shaded(k.m) }} position={k.p} scale={k.s ?? 1} rotation-y={k.r ?? 0}
                castShadow={model.h > 0} receiveShadow raycast={noRay} />
            ))}
          </group>
        )
      })}
    </group>
  )
}
