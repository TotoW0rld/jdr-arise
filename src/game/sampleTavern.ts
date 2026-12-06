/**
 * Carte d'exemple en tuiles médiévales : « Taverne » (20 × 16), faite à la main, sans aléatoire. 1 case = 1 m.
 * Murs de pierre sur le pourtour (fenêtres au nord), porte d'entrée au sud, porte de la réserve au nord-est du comptoir,
 * comptoir avec étagères à bouteilles et tonneaux derrière, grande cheminée à l'ouest avec tapis, 5 tables garnies,
 * une table à bancs, 3 lustres, torches, escalier vers l'étage au sud-est, coin de stockage au sud-ouest.
 */
export function sampleTavern(): { name: string; cols: number; rows: number; tiles: string[]; objects: { x: number; y: number; id: string; rot: number }[] } {
  const cols = 20, rows = 16
  const tiles: string[] = Array(cols * rows).fill('m-sol-pierre') // sous les murs
  const fill = (x0: number, y0: number, x1: number, y1: number, id: string) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tiles[y * cols + x] = id
  }
  fill(1, 1, 18, 14, 'm-plancher')
  fill(13, 1, 18, 3, 'm-dalles') // derrière le comptoir
  fill(1, 5, 1, 9, 'm-sol-pierre') // devant le foyer
  fill(8, 13, 10, 14, 'm-planches') // entrée usée

  // (x, y) = coin haut-gauche de l'empreinte. Murs : face extérieure vers +z à rot 0, donc rot 2 au nord, 1 à l'ouest, 3 à l'est.
  // Accrochés (torche, lanterne) : dos au nord à rot 0, donc rot 3 contre le mur ouest, 1 contre le mur est, 2 contre le mur sud.
  const objects: { x: number; y: number; id: string; rot: number }[] = [
    // angles
    { x: 0, y: 0, id: 'm-angle', rot: 0 }, { x: 19, y: 0, id: 'm-angle', rot: 1 },
    { x: 19, y: 15, id: 'm-angle', rot: 2 }, { x: 0, y: 15, id: 'm-angle', rot: 3 },
    // mur nord : fenêtres en alternance, porte de la réserve en x = 11
    { x: 1, y: 0, id: 'm-mur-pierre', rot: 2 }, { x: 3, y: 0, id: 'm-mur-pierre-fenetre', rot: 2 },
    { x: 5, y: 0, id: 'm-mur-pierre', rot: 2 }, { x: 7, y: 0, id: 'm-mur-pierre-fenetre', rot: 2 },
    { x: 9, y: 0, id: 'm-mur-pierre', rot: 2 }, { x: 11, y: 0, id: 'm-porte-fermee', rot: 2 }, { x: 12, y: 0, id: 'm-mur-pierre-1', rot: 2 },
    { x: 13, y: 0, id: 'm-mur-pierre', rot: 2 }, { x: 15, y: 0, id: 'm-mur-pierre-fenetre', rot: 2 }, { x: 17, y: 0, id: 'm-mur-pierre', rot: 2 },
    // mur sud : porte d'entrée en x = 9
    { x: 1, y: 15, id: 'm-mur-pierre', rot: 0 }, { x: 3, y: 15, id: 'm-mur-pierre-fenetre', rot: 0 },
    { x: 5, y: 15, id: 'm-mur-pierre', rot: 0 }, { x: 7, y: 15, id: 'm-mur-pierre', rot: 0 },
    { x: 9, y: 15, id: 'm-porte', rot: 0 },
    { x: 10, y: 15, id: 'm-mur-pierre', rot: 0 }, { x: 12, y: 15, id: 'm-mur-pierre-fenetre', rot: 0 },
    { x: 14, y: 15, id: 'm-mur-pierre', rot: 0 }, { x: 16, y: 15, id: 'm-mur-pierre-fenetre', rot: 0 }, { x: 18, y: 15, id: 'm-mur-pierre-1', rot: 0 },
    // mur ouest, coupé par la cheminée (foyer tourné vers l'est)
    { x: 0, y: 1, id: 'm-mur-pierre', rot: 1 }, { x: 0, y: 3, id: 'm-mur-pierre-fenetre', rot: 1 }, { x: 0, y: 5, id: 'm-mur-pierre-1', rot: 1 },
    { x: 0, y: 6, id: 'm-cheminee', rot: 3 },
    { x: 0, y: 9, id: 'm-mur-pierre', rot: 1 }, { x: 0, y: 11, id: 'm-mur-pierre-fenetre', rot: 1 }, { x: 0, y: 13, id: 'm-mur-pierre', rot: 1 },
    // mur est
    { x: 19, y: 1, id: 'm-mur-pierre', rot: 3 }, { x: 19, y: 3, id: 'm-mur-pierre', rot: 3 }, { x: 19, y: 5, id: 'm-mur-pierre-fenetre', rot: 3 },
    { x: 19, y: 7, id: 'm-mur-pierre', rot: 3 }, { x: 19, y: 9, id: 'm-mur-pierre-fenetre', rot: 3 }, { x: 19, y: 11, id: 'm-mur-pierre', rot: 3 },
    { x: 19, y: 13, id: 'm-mur-pierre', rot: 3 },

    // comptoir en L (passage du tavernier en x = 12, y = 1), étagères, tonneaux
    { x: 13, y: 4, id: 'm-comptoir', rot: 0 }, { x: 15, y: 4, id: 'm-comptoir', rot: 0 }, { x: 17, y: 4, id: 'm-comptoir', rot: 0 },
    { x: 12, y: 2, id: 'm-comptoir', rot: 1 },
    { x: 13, y: 1, id: 'm-etagere-bouteilles', rot: 0 }, { x: 15, y: 1, id: 'm-etagere-bouteilles', rot: 0 }, { x: 17, y: 1, id: 'm-tonneaux-support', rot: 0 },
    { x: 18, y: 2, id: 'm-tonneau', rot: 0 }, { x: 18, y: 3, id: 'm-tonneau-pommes', rot: 0 },
    { x: 13, y: 5, id: 'm-tabouret', rot: 0 }, { x: 15, y: 5, id: 'm-tabouret', rot: 0 }, { x: 17, y: 5, id: 'm-tabouret', rot: 0 },
    // coin du feu
    { x: 2, y: 6, id: 'm-tapis', rot: 0 },
    { x: 4, y: 6, id: 'm-chaise', rot: 1 }, { x: 4, y: 8, id: 'm-chaise', rot: 1 },
    { x: 1, y: 9, id: 'm-seau', rot: 0 }, { x: 1, y: 5, id: 'm-chaudron', rot: 0 },
    // tables garnies et chaises (chaise : assise vers +z à rot 0)
    { x: 6, y: 2, id: 'm-table-garnie', rot: 0 },
    { x: 6, y: 1, id: 'm-chaise', rot: 0 }, { x: 7, y: 1, id: 'm-chaise', rot: 0 }, { x: 6, y: 3, id: 'm-chaise', rot: 2 }, { x: 7, y: 3, id: 'm-chaise', rot: 2 },
    { x: 10, y: 7, id: 'm-table-garnie', rot: 0 },
    { x: 10, y: 6, id: 'm-chaise', rot: 0 }, { x: 11, y: 6, id: 'm-chaise', rot: 0 }, { x: 10, y: 8, id: 'm-chaise', rot: 2 }, { x: 11, y: 8, id: 'm-chaise', rot: 2 },
    { x: 9, y: 7, id: 'm-chaise', rot: 3 }, { x: 12, y: 7, id: 'm-chaise', rot: 1 },
    { x: 6, y: 11, id: 'm-table-garnie', rot: 0 },
    { x: 6, y: 10, id: 'm-chaise', rot: 0 }, { x: 7, y: 10, id: 'm-chaise', rot: 0 }, { x: 6, y: 12, id: 'm-chaise', rot: 2 }, { x: 7, y: 12, id: 'm-chaise', rot: 2 },
    { x: 14, y: 9, id: 'm-table-garnie', rot: 0 },
    { x: 14, y: 8, id: 'm-chaise', rot: 0 }, { x: 15, y: 8, id: 'm-chaise', rot: 0 }, { x: 14, y: 10, id: 'm-chaise', rot: 2 }, { x: 15, y: 10, id: 'm-chaise', rot: 2 },
    { x: 14, y: 12, id: 'm-table-garnie', rot: 0 },
    { x: 14, y: 13, id: 'm-chaise', rot: 2 }, { x: 15, y: 13, id: 'm-chaise', rot: 2 }, { x: 13, y: 12, id: 'm-chaise', rot: 3 }, { x: 16, y: 12, id: 'm-chaise', rot: 1 },
    // table d'hôtes à bancs
    { x: 10, y: 11, id: 'm-table', rot: 0 }, { x: 9, y: 10, id: 'm-banc', rot: 0 }, { x: 9, y: 12, id: 'm-banc', rot: 0 },
    // lumières
    { x: 8, y: 5, id: 'm-lustre', rot: 0 }, { x: 12, y: 10, id: 'm-lustre', rot: 0 }, { x: 4, y: 10, id: 'm-lustre', rot: 0 },
    { x: 1, y: 1, id: 'm-chandelier', rot: 0 }, { x: 16, y: 14, id: 'm-chandelier', rot: 0 },
    { x: 1, y: 3, id: 'm-torche', rot: 3 }, { x: 1, y: 12, id: 'm-torche', rot: 3 }, { x: 18, y: 7, id: 'm-torche', rot: 1 },
    { x: 8, y: 14, id: 'm-lanterne-murale', rot: 2 }, { x: 10, y: 14, id: 'm-lanterne-murale', rot: 2 },
    { x: 4, y: 1, id: 'm-banniere', rot: 0 },
    // réserve devant la porte nord, stockage au sud-ouest, escalier vers l'étage au sud-est
    { x: 9, y: 1, id: 'm-caisses', rot: 0 }, { x: 10, y: 1, id: 'm-caisse', rot: 1 }, { x: 11, y: 2, id: 'm-sac', rot: 0 },
    { x: 1, y: 14, id: 'm-caisses', rot: 0 }, { x: 2, y: 14, id: 'm-tonneau', rot: 0 }, { x: 1, y: 13, id: 'm-tonneau', rot: 0 },
    { x: 3, y: 14, id: 'm-cagette-pommes', rot: 0 }, { x: 2, y: 13, id: 'm-sac', rot: 1 },
    { x: 17, y: 9, id: 'm-escalier', rot: 0 },
    { x: 18, y: 14, id: 'm-coffre', rot: 3 },
  ]
  return { name: 'Taverne', cols, rows, tiles, objects }
}
