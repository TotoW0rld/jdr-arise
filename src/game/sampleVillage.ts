/**
 * Carte d'exemple en tuiles : « Village de l'étage 1 » (24 × 18), faite à la main, sans aléatoire.
 * Herbe, chemins de terre en croix, place pavée avec fontaine, 6 maisons, étals, lac au sud avec ponton et barque.
 */
export function sampleVillage(): { name: string; cols: number; rows: number; tiles: string[]; objects: { x: number; y: number; id: string; rot: number }[] } {
  const cols = 24, rows = 18
  const tiles: string[] = Array(cols * rows).fill('n-herbe')
  const fill = (x0: number, y0: number, x1: number, y1: number, id: string) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tiles[y * cols + x] = id
  }
  fill(11, 0, 12, 13, 'n-terre') // chemin nord-sud, du bord nord au lac
  fill(0, 7, 23, 8, 'n-terre') // chemin est-ouest
  fill(9, 5, 14, 10, 'v-paves') // place centrale
  fill(0, 14, 23, 14, 'n-rive-n') // rive du lac
  fill(0, 15, 23, 17, 'n-eau')

  // (x, y) = coin haut-gauche de l'empreinte ; rot 0 = porte au sud
  const objects = [
    { x: 11, y: 7, id: 'v-fontaine', rot: 0 },
    // maisons : rangée nord porte au sud, rangée sud porte au nord (vers le chemin)
    { x: 3, y: 2, id: 'v-grande-maison', rot: 0 },
    { x: 16, y: 2, id: 'v-maison-pierre', rot: 0 },
    { x: 19, y: 3, id: 'v-maison-bois', rot: 0 },
    { x: 3, y: 10, id: 'v-maison-longue', rot: 2 },
    { x: 16, y: 10, id: 'v-maison-pierre', rot: 2 },
    { x: 19, y: 10, id: 'v-maison-bois', rot: 2 },
    // place
    { x: 9, y: 5, id: 'v-etal-rouge', rot: 0 },
    { x: 14, y: 5, id: 'v-etal-vert', rot: 0 },
    { x: 9, y: 10, id: 'v-etal-vert', rot: 2 },
    { x: 14, y: 10, id: 'v-etal-rouge', rot: 2 },
    { x: 10, y: 7, id: 'v-banc', rot: 1 },
    { x: 13, y: 8, id: 'v-banc', rot: 1 },
    { x: 8, y: 6, id: 'v-lanterne', rot: 0 },
    { x: 15, y: 6, id: 'v-lanterne', rot: 0 },
    { x: 8, y: 9, id: 'v-lanterne', rot: 0 },
    { x: 15, y: 9, id: 'v-lanterne', rot: 0 },
    // réserves (jarres et bûches : le pack n'a ni tonneau ni caisse)
    { x: 6, y: 4, id: 'n-jarre', rot: 0 },
    { x: 6, y: 3, id: 'n-jarre', rot: 0 },
    { x: 18, y: 4, id: 'n-jarre', rot: 0 },
    { x: 21, y: 12, id: 'n-jarre', rot: 0 },
    { x: 2, y: 4, id: 'n-bois', rot: 0 },
    { x: 22, y: 11, id: 'n-bois', rot: 1 },
    { x: 7, y: 10, id: 'v-charrette', rot: 0 },
    // clôture du jardin nord-est
    { x: 16, y: 5, id: 'v-cloture', rot: 0 },
    { x: 17, y: 5, id: 'v-cloture', rot: 0 },
    { x: 18, y: 5, id: 'v-portail', rot: 0 },
    { x: 19, y: 5, id: 'v-cloture', rot: 0 },
    { x: 20, y: 5, id: 'v-cloture', rot: 0 },
    // arbres en lisière
    { x: 0, y: 0, id: 'v-arbre-haut', rot: 0 },
    { x: 2, y: 0, id: 'v-arbre', rot: 0 },
    { x: 5, y: 0, id: 'n-chene', rot: 0 },
    { x: 7, y: 1, id: 'v-arbre-tordu', rot: 0 },
    { x: 15, y: 0, id: 'v-arbre', rot: 0 },
    { x: 18, y: 0, id: 'v-arbre-haut', rot: 0 },
    { x: 21, y: 0, id: 'n-chene', rot: 0 },
    { x: 23, y: 1, id: 'v-arbre', rot: 0 },
    { x: 0, y: 3, id: 'v-arbre-tordu', rot: 0 },
    { x: 0, y: 11, id: 'n-chene', rot: 0 },
    { x: 23, y: 5, id: 'v-arbre-haut', rot: 0 },
    { x: 23, y: 9, id: 'v-arbre', rot: 0 },
    { x: 1, y: 12, id: 'v-arbre', rot: 0 },
    { x: 7, y: 3, id: 'n-buisson', rot: 0 },
    { x: 14, y: 13, id: 'n-buisson', rot: 0 },
    { x: 2, y: 13, id: 'n-buisson', rot: 0 },
    // bord du lac
    { x: 4, y: 13, id: 'n-rocher', rot: 1 },
    { x: 8, y: 12, id: 'n-fleurs', rot: 0 },
    { x: 20, y: 13, id: 'n-fleurs', rot: 0 },
    { x: 11, y: 14, id: 'n-pont', rot: 1 },
    { x: 11, y: 15, id: 'n-pont', rot: 1 },
    { x: 13, y: 15, id: 'n-barque', rot: 0 },
    { x: 5, y: 16, id: 'n-nenuphar', rot: 0 },
    { x: 8, y: 15, id: 'n-nenuphar', rot: 0 },
    { x: 18, y: 16, id: 'n-nenuphar', rot: 0 },
  ]
  return { name: "Village de l'étage 1", cols, rows, tiles, objects }
}
