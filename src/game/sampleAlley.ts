/**
 * Carte d'exemple en tuiles médiévales : « Allée du village » (28 × 18), faite à la main, sans aléatoire. 1 case = 1 m.
 * Rue pavée qui serpente d'ouest en est en s'élargissant en placette (puits, étals, banc), bordée de 9 maisons
 * (portes vers la rue), ruelle de terre au sud avec un chariot, jardin clos au nord, lanternes sur poteau et murales.
 */
export function sampleAlley(): { name: string; cols: number; rows: number; tiles: string[]; objects: { x: number; y: number; id: string; rot: number }[] } {
  const cols = 28, rows = 18
  const tiles: string[] = Array(cols * rows).fill('m-herbe')
  const fill = (x0: number, y0: number, x1: number, y1: number, id: string) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tiles[y * cols + x] = id
  }
  fill(0, 6, 27, 12, 'm-terre') // abords de la rue
  fill(11, 4, 14, 4, 'm-sol-brique') // sous le balcon
  fill(17, 12, 19, 17, 'm-terre') // ruelle sud
  // rue pavée : ouest (y 8–10), montée vers la placette (y 5–10), descente vers l'est (y 9–11)
  fill(0, 8, 7, 10, 'm-paves')
  fill(8, 7, 8, 10, 'm-paves')
  fill(9, 6, 10, 9, 'm-paves')
  fill(11, 5, 17, 10, 'm-paves')
  fill(18, 6, 18, 11, 'm-paves')
  fill(19, 9, 27, 11, 'm-paves')
  fill(12, 6, 15, 9, 'm-dalles') // dallage autour du puits
  fill(16, 0, 18, 3, 'm-terre') // jardin
  fill(16, 1, 17, 2, 'm-roche')

  // (x, y) = coin haut-gauche de l'empreinte. Maisons : porte au sud à rot 0 (rangée nord), au nord à rot 2 (rangée sud).
  // Accrochés : dos au nord à rot 0 (façade d'une maison du nord), au sud à rot 2 (façade d'une maison du sud).
  const objects = [
    // rangée nord
    { x: 0, y: 2, id: 'm-maison-colombage', rot: 0 },
    { x: 5, y: 3, id: 'm-maison-pierre', rot: 0 },
    { x: 11, y: 0, id: 'm-maison-etage', rot: 0 },
    { x: 19, y: 4, id: 'm-maison-longue', rot: 0 },
    { x: 25, y: 5, id: 'm-masure', rot: 0 },
    // rangée sud
    { x: 1, y: 12, id: 'm-grande-maison', rot: 2 },
    { x: 8, y: 11, id: 'm-maison-pierre', rot: 2 },
    { x: 13, y: 12, id: 'm-maison-colombage', rot: 2 },
    { x: 20, y: 13, id: 'm-maison-longue', rot: 2 },
    // placette
    { x: 13, y: 7, id: 'm-puits', rot: 0 },
    { x: 11, y: 5, id: 'm-etal', rot: 0 },
    { x: 13, y: 5, id: 'm-cagette-pommes', rot: 0 }, { x: 14, y: 5, id: 'm-cagette-carottes', rot: 0 },
    { x: 15, y: 10, id: 'm-etal-charrette', rot: 2 },
    { x: 11, y: 10, id: 'm-banc', rot: 2 },
    { x: 16, y: 5, id: 'm-tonneau-pommes', rot: 0 }, { x: 17, y: 5, id: 'm-sac', rot: 0 },
    // forge devant la maison de pierre du sud
    { x: 7, y: 11, id: 'm-enclume', rot: 2 }, { x: 12, y: 11, id: 'm-ratelier', rot: 2 }, { x: 6, y: 11, id: 'm-meule', rot: 2 },
    // lanternes
    { x: 4, y: 7, id: 'm-lanterne-poteau', rot: 0 }, { x: 10, y: 4, id: 'm-lanterne-poteau', rot: 0 },
    { x: 9, y: 10, id: 'm-lanterne-poteau', rot: 2 }, { x: 16, y: 11, id: 'm-lanterne-poteau', rot: 2 },
    { x: 21, y: 8, id: 'm-lanterne-poteau', rot: 0 }, { x: 26, y: 12, id: 'm-lanterne-poteau', rot: 2 },
    { x: 6, y: 6, id: 'm-lanterne-murale', rot: 0 }, { x: 3, y: 11, id: 'm-lanterne-murale', rot: 2 },
    { x: 23, y: 8, id: 'm-lanterne-murale', rot: 0 }, { x: 22, y: 12, id: 'm-lanterne-murale', rot: 2 },
    // tonneaux, caisses, jarres devant les portes
    { x: 0, y: 7, id: 'm-tonneau', rot: 0 }, { x: 1, y: 7, id: 'm-tonneau-pommes', rot: 0 }, { x: 3, y: 7, id: 'm-caisse', rot: 1 },
    { x: 9, y: 5, id: 'm-caisses', rot: 0 }, { x: 10, y: 5, id: 'm-caisse', rot: 0 },
    { x: 25, y: 8, id: 'm-jarre', rot: 0 }, { x: 27, y: 8, id: 'm-vase', rot: 0 },
    { x: 19, y: 8, id: 'm-tonneau', rot: 0 }, { x: 20, y: 8, id: 'm-caisse', rot: 0 },
    { x: 26, y: 13, id: 'm-sac', rot: 0 }, { x: 27, y: 13, id: 'm-caisses', rot: 0 },
    // ruelle sud : chariot, caisses
    { x: 18, y: 12, id: 'm-chariot', rot: 0 },
    { x: 17, y: 12, id: 'm-caisse', rot: 0 }, { x: 17, y: 13, id: 'm-tonneau', rot: 0 }, { x: 17, y: 16, id: 'm-seau', rot: 0 },
    // jardin clos au nord (clôture le long de la placette)
    { x: 15, y: 4, id: 'm-cloture', rot: 0 }, { x: 17, y: 4, id: 'm-cloture', rot: 0 },
    { x: 18, y: 0, id: 'm-cloture', rot: 3 }, { x: 18, y: 2, id: 'm-cloture', rot: 3 },
    { x: 15, y: 0, id: 'm-seau', rot: 0 }, { x: 16, y: 3, id: 'm-cagette-carottes', rot: 1 },
    // fond de la carte
    { x: 0, y: 0, id: 'm-cloture', rot: 0 }, { x: 2, y: 0, id: 'm-cloture', rot: 0 }, { x: 5, y: 0, id: 'm-cloture', rot: 0 }, { x: 7, y: 0, id: 'm-cloture', rot: 0 },
    { x: 24, y: 0, id: 'm-tonneau', rot: 0 }, { x: 25, y: 0, id: 'm-caisses', rot: 0 },
    { x: 7, y: 17, id: 'm-cloture', rot: 2 }, { x: 9, y: 17, id: 'm-cloture', rot: 2 }, { x: 11, y: 17, id: 'm-cloture', rot: 2 },
  ]
  return { name: 'Allée du village', cols, rows, tiles, objects }
}
