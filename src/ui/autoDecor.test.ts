import { describe, expect, it } from 'vitest'
import { detectDecor, gridFromName, type Pixels } from './autoDecor'

// Image synthétique : 4 px par case, une couleur unie par case (lettre → couleur).
const COLORS: Record<string, [number, number, number]> = {
  h: [190, 200, 90], // herbe jaune-vert
  c: [230, 215, 170], // chemin beige
  e: [130, 200, 230], // eau bleu clair
  r: [150, 155, 160], // rocher gris
  f: [40, 80, 70], // canopée vert foncé
  b: [110, 75, 50], // bois brun
  x: [210, 70, 70], // buisson rouge
}
function image(rows: string[], px = 4): Pixels {
  const cols = rows[0].length, width = cols * px, height = rows.length * px
  const data = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    data.set([...COLORS[rows[Math.floor(y / px)][Math.floor(x / px)]], 255], (y * width + x) * 4)
  }
  return { data, width, height }
}
const detect = (rows: string[]) => detectDecor(image(rows), rows[0].length, rows.length)
const kinds = (rows: string[]) => detect(rows).map(p => `${p.kind}@${p.x},${p.y}`).sort()

describe('détection du décor', () => {
  it('herbe et chemin → rien', () => {
    expect(detect(['hhcc', 'hccc', 'chhh'])).toEqual([])
  })
  it('eau et rochers groupés détectés', () => {
    expect(kinds(['hhhh', 'heeh', 'hhhh'])).toEqual(['eau@1,1', 'eau@2,1'])
    expect(kinds(['hhhh', 'hrrh', 'hhhh'])).toEqual(['rocher@1,1', 'rocher@2,1'])
  })
  it('case d\'eau ou de rocher isolée filtrée', () => {
    expect(detect(['hhh', 'heh', 'hhh'])).toEqual([])
    expect(detect(['hhh', 'hrh', 'hhh'])).toEqual([])
  })
  it('trou de sol dans un ruisseau → eau', () => {
    expect(kinds(['hhhhh', 'eehee', 'hhhhh'])).toEqual(['eau@0,1', 'eau@1,1', 'eau@2,1', 'eau@3,1', 'eau@4,1'])
  })
  it('bloc 3×3 de canopée → un grand arbre size 3 sur la case centrale', () => {
    expect(detect(['fffh', 'fffh', 'fffh'])).toEqual([{ x: 1, y: 1, kind: 'arbre', size: 3 }])
    expect(detect(['ffhh', 'fhhh', 'hhhh'])).toEqual([]) // 3 cases sur 9 : pas majoritaire
    expect(detect(['hhhh', 'hfhh', 'hhhf'])).toEqual([]) // 2 cases isolées
  })
  it('bloc au bord : ancrage décalé vers l\'intérieur, le bloc 3×3 ne dépasse jamais de la grille', () => {
    expect(detect(['hhhff', 'hhhff', 'hhhff', 'hhhhh'])).toEqual([{ x: 3, y: 1, kind: 'arbre', size: 3 }]) // bloc tronqué → colonnes 2–4
    expect(detect(['hhhf', 'hhhf'])).toEqual([{ x: 2, y: 0, kind: 'arbre' }]) // grille de 2 lignes : taille réduite à 1
  })
  it('bloc 2×2 de bois → un tronc', () => {
    expect(detect(['bbh', 'bbh']).map(p => p.kind)).toEqual(['tronc'])
    expect(detect(['bhh', 'hhh'])).toEqual([]) // 1 case sur 4
  })
  it('bois → tronc, rouge → buisson, sauf rouge contre l\'eau (pont)', () => {
    expect(kinds(['bbh', 'bxh'])).toEqual(['buisson@1,1', 'tronc@0,0'])
    expect(kinds(['eexee'])).toEqual(['eau@0,0', 'eau@1,0', 'eau@3,0', 'eau@4,0'])
  })
  it('rien hors grille, un élément par case', () => {
    const rows = ['ffeerrbx', 'ffeerrbx', 'hccchhff', 'xbrreeff', 'fhhhhhhf']
    const props = detect(rows)
    for (const p of props) expect(p.x >= 0 && p.y >= 0 && p.x < 8 && p.y < 5).toBe(true)
    expect(new Set(props.map(p => `${p.x},${p.y}`)).size).toBe(props.length)
  })
})

describe('gridFromName', () => {
  it('lit la grille dans le nom du fichier', () => {
    expect(gridFromName('timber_brook_44x32.jpg')).toEqual({ cols: 44, rows: 32 })
    expect(gridFromName('Arène 44×32 nuit.png')).toEqual({ cols: 44, rows: 32 })
    expect(gridFromName('village 30 X 20')).toEqual({ cols: 30, rows: 20 })
  })
  it('null si absente ou hors 4–80', () => {
    expect(gridFromName('timber_brook_day.jpg')).toBeNull()
    expect(gridFromName('carte_1920x1080.jpg')).toBeNull()
    expect(gridFromName('3x3.png')).toBeNull()
  })
})
