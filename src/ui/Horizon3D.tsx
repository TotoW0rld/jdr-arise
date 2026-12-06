import { useGLTF } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { TILE } from '../game/tiles'
import type { MapDef, Vision } from '../game/types'
import { noRay, shadePatch } from './Decor3D'
import { edgeWater, horizonGround, horizonTrees, skyFor } from './horizon'

// Ciel, brume et horizon des cartes en tuiles en 3D (logique pure et couleurs : horizon.ts). Tout est décoratif : aucune lumière
// ajoutée, aucun clic (raycast vide), aucune ombre (hors carte d'ombre), rien à recalculer par image sauf les distances de la brume.

const SKY_GEO = new THREE.SphereGeometry(1, 24, 12)
const SKY_VERT = `varying vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); // direction seule : le ciel suit la caméra, à l'infini
  gl_Position = p.xyww; // profondeur 1 : derrière tout objet, dessiné seulement là où rien d'autre ne l'est
}`
const SKY_FRAG = `uniform vec3 zenith, glow, fogC, sunDir, sunC, halo, moonDir;
uniform float haloPow, low, moon, stars;
varying vec3 vDir;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main() {
  vec3 d = normalize(vDir);
  float h = d.y, up = smoothstep(-0.004, 0.004, h);
  vec3 col = mix(fogC, glow, smoothstep(0.0, 0.08, h)); // sous l'horizon : la couleur de la brume
  col = mix(col, zenith, smoothstep(0.05, 0.75, h));
  float s = max(dot(d, sunDir), 0.0);
  col += halo * pow(s, haloPow) * mix(1.0, 1.0 - smoothstep(0.0, 0.5, h), low) * up;
  col += sunC * smoothstep(0.99955, 0.99972, s) * up;
  if (moon > 0.5) {
    float m = dot(d, moonDir);
    col += vec3(0.75, 0.78, 0.85) * smoothstep(0.99962, 0.99978, m) + vec3(0.02, 0.025, 0.04) * pow(max(m, 0.0), 150.0);
  }
  if (stars > 0.0 && h > 0.0) { // étoiles fixes : une cellule sur ~300 de la sphère, éclat tiré du même hachage
    vec3 p = d * 220.0, c = floor(p);
    float r = hash(c);
    if (r > 0.9965) col += vec3(0.9, 0.92, 1.0) * stars * (r - 0.9965) / 0.0035 * smoothstep(0.28, 0.05, length(p - c - 0.5)) * smoothstep(0.0, 0.25, h);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`
const MOON = new THREE.Vector3(-0.5, 0.45, -1).normalize() // au nord-ouest, face à la caméra de départ

/**
 * Ciel procédural (dôme à l'infini, un seul draw call, sans texture) : dégradé horizon → zénith selon `vision`, soleil dans la
 * direction `sun` de la directionnelle (couchant : même azimut, posé sur l'horizon), lune et étoiles la nuit. Statique.
 * `player` : couleurs de `skyFor` (joueur de nuit : sous l'horizon au noir du masque).
 */
export function Sky3D({ vision, player, sun }: { vision: Vision; player: boolean; sun: THREE.Vector3 }) {
  const mat = useMemo(() => {
    const k = skyFor(vision, player), c = (hex: string) => ({ value: new THREE.Color(hex) })
    return new THREE.ShaderMaterial({
      vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false,
      uniforms: {
        zenith: c(k.zenith), glow: c(k.glow), fogC: c(k.fog), halo: c(k.halo), sunC: c(k.sun ?? '#000000'),
        sunDir: { value: k.low ? new THREE.Vector3(sun.x, 0.02, sun.z).normalize() : sun }, moonDir: { value: MOON },
        haloPow: { value: k.haloPow }, low: { value: k.low ? 1 : 0 }, moon: { value: k.moon ? 1 : 0 }, stars: { value: k.stars },
      },
    })
  }, [vision, player, sun])
  useEffect(() => () => mat.dispose(), [mat])
  // dessiné après les opaques (renderOrder) : le test de profondeur ne garde que les pixels vides
  return <mesh geometry={SKY_GEO} material={mat} frustumCulled={false} renderOrder={1000} raycast={noRay} />
}

/**
 * Brume (`scene.fog`, linéaire) : couleur `skyFor(vision, player).fog` = ciel à l'horizon. Commence à la distance de la caméra au coin
 * de la carte le plus éloigné (la profondeur vue ne dépasse pas cette distance : toute la carte reste nette, cible près d'un bord et MJ
 * dézoomé compris), pleine `haze` cases plus loin (borné sous le plan lointain de la caméra, 500).
 */
export function Haze({ vision, player, cols, rows }: { vision: Vision; player: boolean; cols: number; rows: number }) {
  const get = useThree(s => s.get)
  const look = skyFor(vision, player)
  useLayoutEffect(() => {
    const scene = get().scene
    scene.fog = new THREE.Fog('#000000', 100, 300) // un seul objet : changer de mode ne change que sa couleur
    return () => { scene.fog = null }
  }, [get])
  useLayoutEffect(() => { get().scene.fog?.color.set(look.fog) }, [get, look.fog])
  useFrame(({ scene, camera }) => { // quelques nombres par image (uniformes), pas de recompilation
    const fog = scene.fog as THREE.Fog | null, p = camera.position
    if (!fog) return
    // carte centrée sur l'origine : coin le plus éloigné = signe opposé à la caméra sur chaque axe
    fog.near = Math.min(450, Math.hypot(Math.abs(p.x) + cols / 2, p.y, Math.abs(p.z) + rows / 2))
    fog.far = Math.min(495, fog.near + look.haze)
  })
  return null
}

/** Distance (cases, au sol) sous laquelle un arbre d'horizon est écrasé : 24 cases ≈ 36 m, fondu sur 6 cases. */
const TREE_HIDE = 24
const url = (id: string) => import.meta.env.BASE_URL + TILE[id].file
const firstMaterial = (o: THREE.Object3D) => {
  let m: THREE.Material | undefined
  o.traverse(c => { if (!m && c instanceof THREE.Mesh) m = Array.isArray(c.material) ? c.material[0] : c.material })
  return m
}

/**
 * Éclairage fixe de l'horizon (sol, forêt) dans un `MeshBasicMaterial` : pas de lampes, pas d'environnement, pas d'ombre.
 * Par sommet : `light × (HORIZON_AMB + HORIZON_SUN × max(n · soleil, 0))`, `light` = l'ambiance de Map3D (jour 1, MJ de nuit 0,45…),
 * calé sur le rendu PBR des sols de la carte (soleil 2,2 `#ffe9d0` / π, ambiante 0,12 / π, environnement × 0,22) : un sol plat
 * à 36° de soleil reçoit ≈ 0,58 × couleur, comme avant. Désaturation de `shadePatch` (sans masque, `NO_SHADE`), brume comprise.
 * shortcut: ni halo de lampe ni reflet d'environnement hors carte (une lanterne au bord n'éclaire pas l'herbe d'horizon), si ça se voit et que le GPU suit
 */
const HORIZON_AMB = 0.17, HORIZON_SUN = new THREE.Color('#ffe9d0').multiplyScalar(0.7)
function horizonMaterial(key: string, o: THREE.MeshBasicMaterialParameters, sun: THREE.Vector3, light: number, extra?: (s: THREE.WebGLProgramParametersWithUniforms) => void) {
  const m = new THREE.MeshBasicMaterial(o)
  m.defines = { ...m.defines, NO_SHADE: '' }
  m.customProgramCacheKey = () => 'horizon-' + key // `extra` change le shader : un programme par usage
  m.onBeforeCompile = s => {
    shadePatch(s)
    Object.assign(s.uniforms, { hSunDir: { value: sun }, hSun: { value: HORIZON_SUN }, hAmb: { value: HORIZON_AMB }, hLight: { value: light } })
    s.vertexShader = 'uniform vec3 hSunDir;\nuniform vec3 hSun;\nuniform float hAmb;\nuniform float hLight;\nvarying vec3 vHLight;\n'
      + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vec3 hN = normal;
  #ifdef USE_INSTANCING
    hN = mat3(instanceMatrix) * hN;
  #endif
  vHLight = hLight * (hAmb + hSun * max(dot(normalize(mat3(modelMatrix) * hN), hSunDir), 0.0));`)
    s.fragmentShader = 'varying vec3 vHLight;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= vHLight;')
    extra?.(s)
  }
  return m
}

/**
 * Arbre lointain unitaire (1 de haut, 1 de large) : tronc + deux cônes, couleurs par sommet (lissées, éclairage par sommet) ; ~38 triangles.
 * shortcut: silhouettes de sapins low-poly (pas d'imposteur rendu depuis les arbres Quaternius), à remplacer si la vue à la première personne les montre de près
 */
function treeGeometry() {
  const paint = (g: THREE.BufferGeometry, hex: string) => {
    const c = new THREE.Color(hex), n = g.attributes.position.count
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => c.toArray()[i % 3]), 3))
    return g
  }
  return mergeGeometries([
    paint(new THREE.CylinderGeometry(0.04, 0.06, 0.3, 5, 1, true).translate(0, 0.15, 0), '#4a3a2a'),
    paint(new THREE.ConeGeometry(0.5, 0.62, 7, 1, true).translate(0, 0.5, 0), '#33422e'),
    paint(new THREE.ConeGeometry(0.36, 0.5, 7, 1, true).translate(0, 0.75, 0), '#3b4a33'),
  ])!
}

/**
 * Sol décoratif au-delà de la carte (repère du groupe carte) : herbe (texture de `m-herbe`, partagée) prolongée en collines
 * basses, eau (teinte non éclairée de `n-eau`) là où le bord de la carte est de l'eau, forêt lointaine instanciée.
 * 2 draw calls, ~15–18 k triangles de sol + ~17 k d'arbres. Non éclairé (`horizonMaterial`), ni ombre, ni clic, ni masque.
 * shortcut: herbe médiévale (`m-herbe`) autour de toute carte, même un village Kenney ; prendre le sol le plus fréquent du bord si ça jure
 * shortcut: l'horizon ne reçoit pas d'ombre (l'ombre d'un arbre au bord s'arrête au bord), à activer si ça se voit et que la mesure le permet
 */
export function Horizon3D({ map, sun, light }: { map: MapDef; sun: THREE.Vector3; light: number }) {
  const { cols, rows } = map
  const edge = useMemo(() => edgeWater({ cols, rows, tiles: map.tiles }), [map.tiles, cols, rows]) // chaîne : peindre l'intérieur ne reconstruit rien
  const [grass, water] = useGLTF([url('m-herbe'), url('n-eau')])
  const ground = useMemo(() => {
    const d = horizonGround(edge, cols, rows), g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3))
    g.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2))
    g.setAttribute('wet', new THREE.BufferAttribute(d.wet, 1))
    g.setIndex(new THREE.BufferAttribute(d.index, 1))
    g.computeVertexNormals()
    return g
  }, [edge, cols, rows])
  useEffect(() => () => ground.dispose(), [ground])
  // matériaux recréés si l'ambiance change (changement de mode seulement ; même programme en cache)
  const groundMat = useMemo(() => {
    const src = firstMaterial(grass.scene) as THREE.MeshStandardMaterial | undefined
    const waterColor = (firstMaterial(water.scene) as THREE.MeshBasicMaterial | undefined)?.color.clone() ?? new THREE.Color(0.046, 0.095, 0.12)
    // même image que le sol de la carte (Source partagée), filtrage anisotrope ×2 seulement : moins de lectures sur une grande surface rasante
    const map = src?.map?.clone() ?? null
    if (map) map.anisotropy = 2
    return horizonMaterial('sol', { map, color: map ? '#ffffff' : '#5d6b3c' }, sun, light, s => {
      s.uniforms.waterColor = { value: waterColor }
      s.vertexShader = 'attribute float wet;\nvarying float vWet;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vWet = wet;')
      // eau non éclairée comme `n-eau` (KHR_materials_unlit) : même teinte à toute heure
      s.fragmentShader = 'uniform vec3 waterColor;\nvarying float vWet;\n' + s.fragmentShader.replace('#include <opaque_fragment>',
        'outgoingLight = mix(outgoingLight, waterColor, smoothstep(0.45, 0.55, vWet));\n  #include <opaque_fragment>')
    })
  }, [grass, water, sun, light])
  useEffect(() => () => { groundMat.map?.dispose(); groundMat.dispose() }, [groundMat])

  const trees = useMemo(() => {
    const t = horizonTrees(edge, cols, rows), n = t.length / 5
    // arbre à moins de TREE_HIDE cases (au sol) de la caméra : écrasé vers sa base (plus d'arbre plein écran caméra basse)
    const mat = horizonMaterial('arbre', { vertexColors: true }, sun, light, s => {
      s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
  vec3 hBase = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  transformed *= smoothstep(${TREE_HIDE - 6}.0, ${TREE_HIDE}.0, distance(hBase.xz, cameraPosition.xz));`)
    })
    const im = new THREE.InstancedMesh(treeGeometry(), mat, n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color()
    for (let i = 0; i < n; i++) {
      const [x, y, z, h, w] = t.subarray(i * 5, i * 5 + 5)
      im.setMatrixAt(i, m.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, i * 2.4), new THREE.Vector3(w, h, w)))
      im.setColorAt(i, c.setRGB(0.85 + 0.3 * ((i * 0.618) % 1), 0.9 + 0.15 * ((i * 0.382) % 1), 0.85)) // sapins sombres → olive
    }
    im.computeBoundingSphere()
    im.raycast = noRay
    return im
  }, [edge, cols, rows, sun, light])
  useEffect(() => () => { trees.geometry.dispose(); (trees.material as THREE.Material).dispose(); trees.dispose() }, [trees])

  return (
    <>
      <mesh geometry={ground} material={groundMat} raycast={noRay} />
      <primitive object={trees} />
    </>
  )
}
