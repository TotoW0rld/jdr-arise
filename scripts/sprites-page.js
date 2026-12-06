// Page de rendu de scripts/sprites.mjs (servie par un vite temporaire, ouverte par Chrome headless) : chaque entrée de TILES
// est rendue par three en caméra orthographique strictement de dessus, SPRITE_PX px par case, toits gardés, puis renvoyée au script.
// Déterministe : même ordre, même lumière, rendu logiciel (swiftshader), aucun aléa.
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { TILES } from '../src/game/tiles.ts'
import { SPRITE_PAD, SPRITE_PX } from '../src/ui/tiles2d.ts'

const SS = 2 // suréchantillonnage (rendu ×2 puis réduit) : bords nets sans crénelage
const QUALITY = 0.86 // WebP
const GROUND = '#2b2721' // fond d'un sol qui ne couvre pas toute sa case (sprite de sol opaque)
// Étalonnage terne commun avec la 3D (shadePatch de Decor3D.tsx) : saturation 0,65 vers un gris chaud (1,06 ; 1 ; 0,88)
const SAT = 0.65, WARM = [1.06, 1, 0.88]

const post = (path, body) => fetch(path, { method: 'POST', body: JSON.stringify(body) })
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true })
renderer.toneMapping = THREE.ACESFilmicToneMapping
const scene = new THREE.Scene()
// environnement neutre : sans lui un matériau PBR métallique (défaut glTF) rend noir (comme Ambiance en 3D)
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture
scene.environmentIntensity = 0.3
scene.add(new THREE.AmbientLight('#ffffff', 0.3))
const sun = new THREE.DirectionalLight('#ffe9d0', 1.7)
sun.position.set(-1, 1.7, -1) // du nord-ouest (−x = ouest, −z = nord) : relief lisible, toits orientés
scene.add(sun)

const loader = new GLTFLoader()
const out = document.createElement('canvas'), c2 = out.getContext('2d', { willReadFrequently: true })

// Murs vus de dessus : deux faces verticales sans dessus = deux traits. On bouche les trous courts (≤ GAP case) entre deux
// pixels opaques, ligne puis colonne, avec la couleur des bords assombrie : le mur se lit comme un trait plein.
const GAP = 0.35
// shortcut: trous bouchés par simple distance entre pixels opaques (un vrai interstice étroit d'un mur serait bouché aussi), passer à un capot géométrique si un modèle s'en trouve abîmé
const closes = def => def.kind === 'objet' && (def.cover === 'total' || /porte|arche/.test(def.id))
function closeGaps(img) {
  const { width: w, height: h, data: p } = img, max = Math.round(GAP * SPRITE_PX)
  const run = (n, at) => { // at(i) = index pixel du i-ème point de la ligne
    let last = -1
    for (let i = 0; i < n; i++) {
      if (p[at(i) + 3] < 128) continue
      if (last >= 0 && i - last > 1 && i - last - 1 <= max) {
        const a = at(last), b = at(i)
        for (let k = last + 1; k < i; k++) {
          const t = (k - last) / (i - last), q = at(k)
          for (let j = 0; j < 3; j++) p[q + j] = 0.8 * (p[a + j] * (1 - t) + p[b + j] * t)
          p[q + 3] = 255
        }
      }
      last = i
    }
  }
  for (let y = 0; y < h; y++) run(w, x => (y * w + x) * 4)
  for (let x = 0; x < w; x++) run(h, y => (y * w + x) * 4)
}

function grade(img) {
  const p = img.data
  for (let k = 0; k < p.length; k += 4) {
    const l = 0.299 * p[k] + 0.587 * p[k + 1] + 0.114 * p[k + 2]
    for (let j = 0; j < 3; j++) p[k + j] = l * WARM[j] * (1 - SAT) + p[k + j] * SAT
  }
}

for (const def of TILES) {
  try {
    const { scene: model } = await loader.loadAsync(import.meta.env.BASE_URL + def.file)
    const sol = def.kind === 'sol', pad = sol ? 0 : def.pad ?? SPRITE_PAD
    const W = def.w + 2 * pad, D = def.d + 2 * pad
    // vue de dessus, nord (−z) en haut de l'image, est (+x) à droite : même repère que la grille 2D
    const cam = new THREE.OrthographicCamera(-W / 2, W / 2, D / 2, -D / 2, 0.1, 100)
    cam.position.set(0, 50, 0); cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0)
    const box = new THREE.Box3().setFromObject(model)
    // débord du modèle hors de l'empreinte (en cases), pour vérifier que la marge (SPRITE_PAD ou def.pad) suffit
    const over = Math.max(-box.min.x - def.w / 2, box.max.x - def.w / 2, -box.min.z - def.d / 2, box.max.z - def.d / 2)
    scene.add(model)
    renderer.setClearColor(GROUND, sol ? 1 : 0)
    renderer.setSize(W * SPRITE_PX * SS, D * SPRITE_PX * SS, false)
    renderer.render(scene, cam)
    scene.remove(model)
    model.traverse(m => { if (m.isMesh) m.geometry.dispose() })
    out.width = W * SPRITE_PX; out.height = D * SPRITE_PX
    c2.imageSmoothingQuality = 'high'
    c2.drawImage(renderer.domElement, 0, 0, out.width, out.height)
    const img = c2.getImageData(0, 0, out.width, out.height)
    if (closes(def)) closeGaps(img)
    grade(img)
    c2.putImageData(img, 0, 0)
    await post('/__sprite', { id: def.id, data: out.toDataURL('image/webp', QUALITY), over: Math.round(over * 100) / 100 })
  } catch (e) {
    await post('/__sprite', { id: def.id, error: String(e) })
  }
}
await post('/__done', {})
