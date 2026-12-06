import { TILE } from './tiles'
import type { MapZone } from './types'

/**
 * Carte d'exemple en tuiles médiévales : « Village de l'étage 1 (grand) » (80 × 80), faite à la main. 1 case = 1 m.
 * Village au bord d'un lac (à l'est). Place du marché au centre (puits, étals, lanternes), quatre rues qui en partent :
 * nord pavée (ruelles et maisons), est pavée (taverne du Lac, puis ponton dans le lac), ouest en terre (artisans et forge,
 * puis forêt), sud en terre (faubourg, verger, ferme). Deux traverses : rue au nord (y 16–17), chemin des champs au sud (y 62–63).
 * Forêt à l'ouest (arbres et sous-bois tirés par un PRNG à graine fixe : déterministe), champs labourés au sud-ouest.
 * Végétation Quaternius à taille réelle ; habillage des bords (herbe, fleurs, éboulis) : un objet par case, non bloquant.
 * 10 zones d'exploration qui couvrent toute la carte, toutes reliées à la place par les chemins.
 */
export function sampleBigVillage(): { name: string; cols: number; rows: number; tiles: string[]; objects: { x: number; y: number; id: string; rot: number }[]; explore: true; zones: MapZone[] } {
  const cols = 80, rows = 80
  const tiles: string[] = Array(cols * rows).fill('m-herbe')
  const fill = (x0: number, y0: number, x1: number, y1: number, id: string) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) tiles[y * cols + x] = id
  }
  // lac à l'est : rive « terre à l'ouest » sur le bord gauche, rives nord et sud, coins extérieurs (rectangle : pas de coin intérieur)
  fill(65, 9, 79, 69, 'n-eau')
  fill(64, 9, 64, 69, 'n-rive-o'); fill(65, 8, 79, 8, 'n-rive-n'); fill(65, 70, 79, 70, 'n-rive-s')
  fill(64, 8, 64, 8, 'n-rive-no'); fill(64, 70, 64, 70, 'n-rive-so')
  fill(64, 39, 73, 40, 'm-planches') // ponton (sol de planches : franchissable)
  // rues
  fill(33, 33, 47, 47, 'm-paves'); fill(35, 35, 45, 45, 'm-dalles') // place du marché
  fill(39, 0, 41, 32, 'm-paves') // rue nord
  fill(48, 39, 63, 41, 'm-paves') // rue est, jusqu'au ponton
  fill(0, 39, 32, 41, 'm-terre') // rue ouest
  fill(39, 48, 41, 79, 'm-terre') // rue sud
  fill(0, 16, 25, 17, 'm-terre'); fill(26, 16, 63, 17, 'm-paves') // traverse nord (sentier en forêt)
  fill(0, 62, 63, 63, 'm-terre') // chemin des champs
  fill(42, 7, 61, 7, 'm-terre') // sentier du clos des pêcheurs
  fill(7, 18, 7, 24, 'm-terre') // sentier du camp des bûcherons
  // taverne : dallage sous les murs, plancher, dalles derrière le comptoir, parvis pavé
  fill(48, 28, 59, 37, 'm-sol-pierre'); fill(49, 29, 58, 36, 'm-plancher'); fill(49, 29, 54, 30, 'm-dalles'); fill(48, 38, 59, 38, 'm-paves')
  fill(24, 35, 27, 38, 'm-sol-pierre') // cour de la forge
  // champs : sillons de terre, une rangée d'herbe sur trois
  for (const [y0, y1] of [[53, 60], [66, 77]]) for (let y = y0; y <= y1; y++) if ((y - y0) % 3 !== 2) fill(2, y, 29, y, 'm-terre')

  // (x, y) = coin haut-gauche de l'empreinte. Maisons : porte au sud à rot 0, à l'ouest à rot 1, au nord à rot 2, à l'est à rot 3.
  // Murs : face extérieure vers +z à rot 0 (rot 2 au nord, 1 à l'ouest, 3 à l'est). Accrochés : dos au nord à rot 0.
  const objects: { x: number; y: number; id: string; rot: number }[] = [
    // place du marché : puits (la case (40, 40) reste libre : les pions y apparaissent), étals aux quatre coins, lanternes
    { x: 39, y: 37, id: 'm-puits', rot: 0 },
    { x: 35, y: 35, id: 'm-etal', rot: 0 }, { x: 44, y: 35, id: 'm-etal', rot: 0 },
    { x: 35, y: 45, id: 'm-etal', rot: 2 }, { x: 44, y: 45, id: 'm-etal', rot: 2 },
    { x: 46, y: 43, id: 'm-etal-charrette', rot: 1 },
    { x: 37, y: 35, id: 'm-cagette-pommes', rot: 0 }, { x: 43, y: 35, id: 'm-cagette-carottes', rot: 0 },
    { x: 37, y: 45, id: 'm-tonneau-pommes', rot: 0 }, { x: 43, y: 45, id: 'm-sac', rot: 0 }, { x: 34, y: 44, id: 'm-caisses', rot: 0 },
    { x: 36, y: 42, id: 'm-banc', rot: 0 }, { x: 42, y: 42, id: 'm-banc', rot: 0 },
    { x: 34, y: 34, id: 'm-lanterne-poteau', rot: 0 }, { x: 46, y: 34, id: 'm-lanterne-poteau', rot: 0 },
    { x: 34, y: 46, id: 'm-lanterne-poteau', rot: 2 }, { x: 46, y: 46, id: 'm-lanterne-poteau', rot: 2 },

    // taverne du Lac (12 × 10, x 48–59, y 28–37) : angles, murs, porte au sud en x = 53, cheminée sur le mur est
    { x: 48, y: 28, id: 'm-angle', rot: 0 }, { x: 59, y: 28, id: 'm-angle', rot: 1 },
    { x: 59, y: 37, id: 'm-angle', rot: 2 }, { x: 48, y: 37, id: 'm-angle', rot: 3 },
    { x: 49, y: 28, id: 'm-mur-pierre', rot: 2 }, { x: 51, y: 28, id: 'm-mur-pierre-fenetre', rot: 2 }, { x: 53, y: 28, id: 'm-mur-pierre', rot: 2 },
    { x: 55, y: 28, id: 'm-mur-pierre-fenetre', rot: 2 }, { x: 57, y: 28, id: 'm-mur-pierre', rot: 2 },
    { x: 49, y: 37, id: 'm-mur-pierre', rot: 0 }, { x: 51, y: 37, id: 'm-mur-pierre-fenetre', rot: 0 }, { x: 53, y: 37, id: 'm-porte', rot: 0 },
    { x: 54, y: 37, id: 'm-mur-pierre-1', rot: 0 }, { x: 55, y: 37, id: 'm-mur-pierre-fenetre', rot: 0 }, { x: 57, y: 37, id: 'm-mur-pierre', rot: 0 },
    { x: 48, y: 29, id: 'm-mur-pierre', rot: 1 }, { x: 48, y: 31, id: 'm-mur-pierre-fenetre', rot: 1 },
    { x: 48, y: 33, id: 'm-mur-pierre', rot: 1 }, { x: 48, y: 35, id: 'm-mur-pierre-fenetre', rot: 1 },
    { x: 59, y: 29, id: 'm-mur-pierre', rot: 3 }, { x: 58, y: 31, id: 'm-cheminee', rot: 1 },
    { x: 59, y: 34, id: 'm-mur-pierre-fenetre', rot: 3 }, { x: 59, y: 36, id: 'm-mur-pierre-1', rot: 3 },
    // comptoir (passage du tavernier en x = 53), étagères et tonneaux contre le mur nord
    { x: 49, y: 29, id: 'm-etagere-bouteilles', rot: 0 }, { x: 51, y: 29, id: 'm-etagere-bouteilles', rot: 0 }, { x: 53, y: 29, id: 'm-tonneaux-support', rot: 0 },
    { x: 55, y: 29, id: 'm-tonneau', rot: 0 }, { x: 56, y: 29, id: 'm-tonneau-pommes', rot: 0 }, { x: 57, y: 29, id: 'm-caisses', rot: 0 }, { x: 58, y: 29, id: 'm-coffre', rot: 0 },
    { x: 49, y: 31, id: 'm-comptoir', rot: 0 }, { x: 51, y: 31, id: 'm-comptoir', rot: 0 },
    { x: 49, y: 32, id: 'm-tabouret', rot: 0 }, { x: 51, y: 32, id: 'm-tabouret', rot: 0 },
    // coin du feu, deux tables garnies, lustre
    { x: 56, y: 31, id: 'm-tapis', rot: 0 }, { x: 55, y: 32, id: 'm-chaise', rot: 3 },
    { x: 50, y: 34, id: 'm-table-garnie', rot: 0 },
    { x: 50, y: 33, id: 'm-chaise', rot: 0 }, { x: 51, y: 33, id: 'm-chaise', rot: 0 }, { x: 50, y: 35, id: 'm-chaise', rot: 2 }, { x: 51, y: 35, id: 'm-chaise', rot: 2 },
    { x: 55, y: 35, id: 'm-table-garnie', rot: 0 },
    { x: 55, y: 34, id: 'm-chaise', rot: 0 }, { x: 56, y: 34, id: 'm-chaise', rot: 0 }, { x: 57, y: 35, id: 'm-chaise', rot: 1 },
    { x: 53, y: 33, id: 'm-lustre', rot: 0 }, { x: 50, y: 36, id: 'm-banniere', rot: 2 },
    { x: 58, y: 36, id: 'm-tonneau', rot: 0 }, { x: 57, y: 36, id: 'm-caisse', rot: 0 },
    // parvis : lanternes de part et d'autre de la porte, tonneaux
    { x: 52, y: 38, id: 'm-lanterne-murale', rot: 0 }, { x: 54, y: 38, id: 'm-lanterne-murale', rot: 0 },
    { x: 49, y: 38, id: 'm-tonneau', rot: 0 }, { x: 58, y: 38, id: 'm-caisses', rot: 0 },

    // rue nord : maisons ouest (porte à l'est, x ≤ 38) et est (porte à l'ouest, x ≥ 42)
    { x: 36, y: 3, id: 'm-masure', rot: 3 }, { x: 35, y: 9, id: 'm-maison-etage', rot: 3 },
    { x: 35, y: 19, id: 'm-maison-colombage', rot: 3 }, { x: 36, y: 24, id: 'm-maison-pierre', rot: 3 },
    { x: 42, y: 2, id: 'm-maison-pierre', rot: 1 }, { x: 42, y: 8, id: 'm-grande-maison', rot: 1 },
    { x: 42, y: 19, id: 'm-maison-longue', rot: 1 }, { x: 42, y: 26, id: 'm-masure', rot: 1 },
    { x: 38, y: 7, id: 'm-lanterne-poteau', rot: 0 }, { x: 42, y: 15, id: 'm-lanterne-poteau', rot: 0 },
    { x: 38, y: 18, id: 'm-lanterne-poteau', rot: 0 }, { x: 42, y: 30, id: 'm-lanterne-poteau', rot: 0 },
    { x: 38, y: 29, id: 'm-tonneau', rot: 0 }, { x: 38, y: 30, id: 'm-caisse', rot: 0 }, { x: 42, y: 6, id: 'm-jarre', rot: 0 },
    // traverse nord : maisons au nord (porte au sud) et au sud (porte au nord)
    { x: 27, y: 13, id: 'm-maison-pierre', rot: 0 }, { x: 31, y: 12, id: 'm-maison-colombage', rot: 0 },
    { x: 27, y: 18, id: 'm-maison-colombage', rot: 2 }, { x: 31, y: 18, id: 'm-masure', rot: 2 },
    { x: 26, y: 15, id: 'm-lanterne-poteau', rot: 0 }, { x: 35, y: 15, id: 'm-lanterne-poteau', rot: 0 },
    { x: 46, y: 15, id: 'm-lanterne-poteau', rot: 0 }, { x: 57, y: 15, id: 'm-lanterne-poteau', rot: 0 },
    { x: 34, y: 18, id: 'm-tonneau', rot: 0 }, { x: 30, y: 22, id: 'm-seau', rot: 0 },
    // fond des ruelles : grande maison au nord-ouest, longère au sud, jardinets
    { x: 28, y: 3, id: 'm-grande-maison', rot: 0 }, { x: 28, y: 26, id: 'm-maison-longue', rot: 0 },
    { x: 27, y: 9, id: 'n-fleurs', rot: 0 }, { x: 29, y: 9, id: 'n-fleurs', rot: 0 }, { x: 33, y: 9, id: 'n-arbre', rot: 0 },
    { x: 27, y: 24, id: 'n-chene', rot: 0 }, { x: 34, y: 30, id: 'n-fleurs', rot: 0 }, { x: 27, y: 31, id: 'n-arbre-automne', rot: 0 },
    // clos des pêcheurs (nord-est)
    { x: 48, y: 13, id: 'm-maison-pierre', rot: 0 }, { x: 53, y: 12, id: 'm-maison-etage', rot: 0 }, { x: 58, y: 13, id: 'm-masure', rot: 0 },
    { x: 47, y: 18, id: 'm-maison-colombage', rot: 2 }, { x: 52, y: 18, id: 'm-maison-longue', rot: 2 }, { x: 59, y: 18, id: 'm-masure', rot: 2 },
    { x: 49, y: 3, id: 'm-maison-colombage', rot: 0 }, { x: 55, y: 2, id: 'm-grande-maison', rot: 0 },
    { x: 49, y: 9, id: 'm-tonneau', rot: 0 }, { x: 50, y: 9, id: 'm-caisses', rot: 0 }, { x: 60, y: 9, id: 'n-bois', rot: 0 },
    { x: 57, y: 10, id: 'm-cagette-pommes', rot: 1 }, { x: 45, y: 25, id: 'n-chene', rot: 0 }, { x: 56, y: 24, id: 'n-arbre', rot: 0 },

    // rive nord : cabane de pêcheur, barque tirée sur la berge
    { x: 70, y: 2, id: 'm-masure', rot: 0 }, { x: 65, y: 5, id: 'n-barque', rot: 0 },
    { x: 73, y: 5, id: 'm-tonneau', rot: 0 }, { x: 69, y: 5, id: 'm-lanterne-poteau', rot: 0 },
    { x: 64, y: 1, id: 'n-pin', rot: 0 }, { x: 67, y: 2, id: 'n-sapin', rot: 0 }, { x: 76, y: 2, id: 'n-pin', rot: 0 }, { x: 78, y: 5, id: 'n-sapin', rot: 0 },
    { x: 62, y: 23, id: 'n-chene', rot: 0 }, { x: 62, y: 11, id: 'n-arbre', rot: 0 },

    // rue est et ponton
    { x: 49, y: 42, id: 'm-maison-colombage', rot: 2 }, { x: 55, y: 42, id: 'm-maison-pierre', rot: 2 },
    { x: 53, y: 42, id: 'm-lanterne-poteau', rot: 2 }, { x: 62, y: 38, id: 'm-lanterne-poteau', rot: 0 }, { x: 73, y: 39, id: 'm-lanterne-poteau', rot: 0 },
    { x: 66, y: 40, id: 'm-seau', rot: 0 }, { x: 69, y: 39, id: 'm-sac', rot: 0 }, { x: 67, y: 39, id: 'm-caisse', rot: 0 },
    { x: 70, y: 41, id: 'n-barque', rot: 0 }, { x: 66, y: 37, id: 'n-barque', rot: 0 },
    { x: 62, y: 43, id: 'm-tonneau', rot: 0 }, { x: 63, y: 43, id: 'm-caisses', rot: 0 },
    // lac : nénuphars, rochers, buissons de berge (en guise de roseaux)
    { x: 67, y: 45, id: 'n-nenuphar', rot: 0 }, { x: 69, y: 44, id: 'n-nenuphar', rot: 0 }, { x: 75, y: 34, id: 'n-nenuphar', rot: 0 },
    { x: 77, y: 36, id: 'n-nenuphar', rot: 0 }, { x: 66, y: 52, id: 'n-nenuphar', rot: 0 }, { x: 70, y: 58, id: 'n-nenuphar', rot: 0 },
    { x: 73, y: 63, id: 'n-nenuphar', rot: 0 }, { x: 67, y: 25, id: 'n-nenuphar', rot: 0 }, { x: 72, y: 14, id: 'n-nenuphar', rot: 0 },
    { x: 76, y: 28, id: 'n-nenuphar', rot: 0 }, { x: 68, y: 66, id: 'n-nenuphar', rot: 0 }, { x: 78, y: 50, id: 'n-nenuphar', rot: 0 },
    { x: 76, y: 55, id: 'n-rocher-haut', rot: 0 }, { x: 68, y: 61, id: 'n-rocher-haut', rot: 1 }, { x: 74, y: 20, id: 'n-rocher-haut', rot: 2 }, { x: 77, y: 12, id: 'n-rocher', rot: 0 },
    { x: 63, y: 13, id: 'n-buisson', rot: 0 }, { x: 63, y: 21, id: 'n-buisson', rot: 0 }, { x: 63, y: 29, id: 'n-buisson', rot: 0 },
    { x: 63, y: 34, id: 'n-buisson', rot: 0 }, { x: 63, y: 47, id: 'n-buisson', rot: 0 }, { x: 63, y: 53, id: 'n-buisson', rot: 0 },
    { x: 63, y: 58, id: 'n-buisson', rot: 0 }, { x: 63, y: 67, id: 'n-buisson', rot: 0 }, { x: 62, y: 50, id: 'n-rocher', rot: 1 },
    // rive sud : grève, feu de camp, barque échouée, quelques arbres
    { x: 66, y: 75, id: 'n-barque', rot: 1 }, { x: 70, y: 74, id: 'n-feu', rot: 0 }, { x: 71, y: 75, id: 'n-tronc', rot: 0 },
    { x: 66, y: 73, id: 'n-chene', rot: 0 }, { x: 74, y: 77, id: 'n-chene', rot: 0 }, { x: 77, y: 73, id: 'n-arbre', rot: 0 },
    { x: 63, y: 77, id: 'n-pin', rot: 0 }, { x: 78, y: 78, id: 'n-sapin', rot: 0 }, { x: 73, y: 72, id: 'n-rocher', rot: 0 }, { x: 68, y: 78, id: 'n-rocher-haut', rot: 3 },

    // rue ouest : quartier des artisans, forge (maison de pierre et sa cour : enclume, meule, râtelier)
    { x: 14, y: 35, id: 'm-maison-colombage', rot: 0 }, { x: 20, y: 36, id: 'm-maison-pierre', rot: 0 }, { x: 28, y: 36, id: 'm-masure', rot: 0 },
    { x: 16, y: 42, id: 'm-grande-maison', rot: 2 }, { x: 24, y: 42, id: 'm-maison-etage', rot: 2 }, { x: 29, y: 42, id: 'm-masure', rot: 2 },
    { x: 24, y: 37, id: 'm-enclume', rot: 0 }, { x: 25, y: 37, id: 'm-meule', rot: 0 }, { x: 26, y: 35, id: 'm-ratelier', rot: 0 },
    { x: 24, y: 35, id: 'n-bois', rot: 0 }, { x: 27, y: 37, id: 'm-mannequin', rot: 0 }, { x: 25, y: 35, id: 'm-chaudron', rot: 0 },
    { x: 18, y: 38, id: 'm-lanterne-poteau', rot: 0 }, { x: 22, y: 42, id: 'm-lanterne-poteau', rot: 2 }, { x: 21, y: 39, id: 'm-lanterne-murale', rot: 0 },
    { x: 19, y: 35, id: 'm-caisses', rot: 0 }, { x: 31, y: 38, id: 'm-tonneau', rot: 0 }, { x: 28, y: 46, id: 'n-bois', rot: 1 },
    { x: 22, y: 48, id: 'n-chene', rot: 0 }, { x: 27, y: 49, id: 'n-arbre', rot: 0 },

    // camp des bûcherons, en forêt
    { x: 5, y: 24, id: 'n-tente', rot: 0 }, { x: 7, y: 26, id: 'n-feu', rot: 0 }, { x: 9, y: 25, id: 'n-bois', rot: 0 },
    { x: 8, y: 28, id: 'n-tronc', rot: 1 }, { x: 5, y: 27, id: 'n-souche', rot: 0 }, { x: 10, y: 23, id: 'n-souche', rot: 0 },

    // rue sud : faubourg
    { x: 35, y: 50, id: 'm-maison-colombage', rot: 3 }, { x: 36, y: 55, id: 'm-maison-pierre', rot: 3 },
    { x: 42, y: 50, id: 'm-maison-longue', rot: 1 }, { x: 42, y: 57, id: 'm-masure', rot: 1 },
    { x: 35, y: 66, id: 'm-maison-etage', rot: 3 }, { x: 36, y: 72, id: 'm-masure', rot: 3 },
    { x: 38, y: 48, id: 'm-lanterne-poteau', rot: 0 }, { x: 42, y: 61, id: 'm-lanterne-poteau', rot: 0 },
    { x: 38, y: 64, id: 'm-lanterne-poteau', rot: 0 }, { x: 42, y: 75, id: 'm-lanterne-poteau', rot: 0 },
    // ferme : grande maison (porte vers la rue), chariot, enclos
    { x: 42, y: 66, id: 'm-grande-maison', rot: 1 }, { x: 48, y: 66, id: 'm-chariot', rot: 0 },
    { x: 47, y: 72, id: 'm-tonneau', rot: 0 }, { x: 48, y: 72, id: 'm-sac', rot: 0 }, { x: 49, y: 72, id: 'm-cagette-carottes', rot: 0 },
    { x: 50, y: 65, id: 'm-cloture', rot: 0 }, { x: 52, y: 65, id: 'm-cloture', rot: 0 }, { x: 54, y: 65, id: 'm-cloture', rot: 0 }, { x: 56, y: 65, id: 'm-cloture', rot: 0 },
    { x: 50, y: 74, id: 'm-cloture', rot: 2 }, { x: 52, y: 74, id: 'm-cloture', rot: 2 }, { x: 54, y: 74, id: 'm-cloture', rot: 2 }, { x: 56, y: 74, id: 'm-cloture', rot: 2 },
    { x: 58, y: 66, id: 'm-cloture', rot: 3 }, { x: 58, y: 68, id: 'm-cloture', rot: 3 }, { x: 58, y: 70, id: 'm-cloture', rot: 3 }, { x: 58, y: 72, id: 'm-cloture', rot: 3 },
    { x: 54, y: 69, id: 'm-seau', rot: 0 }, { x: 56, y: 71, id: 'n-bois', rot: 0 },
  ]

  // verger du faubourg : un petit feuillu toutes les 4 cases (houppiers de 4 m)
  for (let y = 49; y <= 58; y += 4) for (let x = 50; x <= 59; x += 4) objects.push({ x, y, id: 'm-feuillu-3', rot: (x + y) % 4 })

  // champs : clôtures au nord, au sud et à l'ouest (l'est reste ouvert vers le faubourg), chariot entre les deux, épouvantails
  for (let x = 2; x <= 28; x += 2) objects.push({ x, y: 52, id: 'm-cloture', rot: 0 }, { x, y: 78, id: 'm-cloture', rot: 2 })
  for (const y of [53, 55, 57, 59, 66, 68, 70, 72, 74, 76]) objects.push({ x: 1, y, id: 'm-cloture', rot: 1 })
  objects.push(
    { x: 22, y: 64, id: 'm-chariot', rot: 1 }, { x: 21, y: 64, id: 'm-tonneau', rot: 0 },
    { x: 26, y: 64, id: 'm-cagette-pommes', rot: 0 }, { x: 27, y: 64, id: 'm-cagette-carottes', rot: 0 }, { x: 26, y: 65, id: 'm-sac', rot: 0 }, { x: 27, y: 65, id: 'm-sac', rot: 1 },
    { x: 15, y: 56, id: 'm-mannequin', rot: 0 }, { x: 12, y: 71, id: 'm-mannequin', rot: 0 }, // épouvantails
    { x: 30, y: 52, id: 'n-chene', rot: 0 }, { x: 31, y: 79, id: 'n-arbre', rot: 0 }, { x: 0, y: 64, id: 'n-chene', rot: 0 },
  )
  // cultures sur les sillons (non bloquantes, une case = un objet) : parcelles de 14 × 2 cases (bande de 2 sillons, moitié ouest
  // puis est), blé majoritaire ; b blé, c choux, v vigne, h chaume, l labour nu. Variante et rotation tirées de la position (pas
  // du PRNG : le reste de la carte ne bouge pas). Vigne à rot 0 ou 2 : rangs le long des sillons.
  const CROP: Record<string, string[]> = { b: ['m-ble-1', 'm-ble-2', 'm-ble-3'], c: ['m-choux-1', 'm-choux-2'], v: ['m-vigne-1', 'm-vigne-2', 'm-vigne-3'], h: ['m-chaume-1', 'm-chaume-2'], l: [] }
  const PLOTS = ['bb', 'cb', 'bh', 'vb', 'vb', 'bc', 'bl']
  const used = new Set(objects.map(o => `${o.x},${o.y}`)) // épouvantails
  ;[53, 56, 59, 66, 69, 72, 75].forEach((y0, i) => {
    for (let y = y0; y <= y0 + 1; y++) for (let x = 2; x <= 29; x++) {
      const kind = PLOTS[i][x < 16 ? 0 : 1], ids = CROP[kind], h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 0
      if (ids.length && !used.has(`${x},${y}`)) objects.push({ x, y, id: ids[h % ids.length], rot: kind === 'v' ? 2 * ((h >> 4) & 1) : (h >> 4) & 3 })
    }
  })

  // Végétation réaliste (Quaternius, 1 case = 1 m) : les arbres et rochers Kenney posés à la main ci-dessus sont remplacés, variante
  // choisie par la position (déterministe). Arbres lourds (tordus 9–10 k triangles, mort 6 k) : quelques exemplaires choisis à la main.
  const HEAVY: Record<string, string> = { '27,24': 'm-arbre-tordu-1', '66,73': 'm-arbre-tordu-2', '62,23': 'm-arbre-tordu-1', '0,64': 'm-arbre-mort' }
  const LEAFY = ['m-feuillu-1', 'm-feuillu-2', 'm-feuillu-3'], PINES = ['m-pin-1', 'm-pin-2', 'm-pin-3']
  const SWAP: Record<string, (x: number, y: number) => string> = {
    'n-arbre': (x, y) => LEAFY[(x + y) % 3], 'n-chene': (x, y) => LEAFY[(x * 7 + y) % 3], 'n-arbre-automne': () => 'm-feuillu-3',
    'n-pin': (x, y) => PINES[(x + y) % 3], 'n-sapin': (x, y) => PINES[(x + 2 * y) % 2],
    'n-buisson': () => 'm-buisson', 'n-rocher': () => 'm-rocher-4', 'n-rocher-haut': (x, y) => (x + y) % 2 ? 'm-rocher-4' : 'm-rocher-2',
    'n-fleurs': (x, y) => (x + y) % 2 ? 'm-massif-fleurs-1' : 'm-massif-fleurs-2', 'n-champignons': () => 'm-champignons',
  }
  for (const o of objects) o.id = HEAVY[`${o.x},${o.y}`] ?? SWAP[o.id]?.(o.x, o.y) ?? o.id

  const taken = new Set<number>(), solid = new Set<number>(), built = new Set<number>() // built : murs, maisons, clôtures (pas la végétation)
  const VEG = /^m-(feuillu|pin|arbre|rocher|buisson)/
  const cellsOf = (o: { x: number; y: number; id: string; rot: number }) => {
    const def = TILE[o.id], [w, d] = o.rot % 2 ? [def.d, def.w] : [def.w, def.d], out: number[] = []
    for (let y = o.y; y < o.y + d; y++) for (let x = o.x; x < o.x + w; x++) out.push(y * cols + x)
    return out
  }
  const put = (o: { x: number; y: number; id: string; rot: number }) => {
    objects.push(o)
    for (const c of cellsOf(o)) { taken.add(c); if (TILE[o.id].solid) solid.add(c) }
  }
  for (const o of objects) for (const c of cellsOf(o)) { taken.add(c); if (TILE[o.id].solid) solid.add(c); if (TILE[o.id].solid && !VEG.test(o.id)) built.add(c) }
  let seed = 0x5eed
  const rand = () => { // mulberry32, graine fixe : la carte est la même à chaque chargement
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const pick = <T,>(a: T[]) => a[Math.floor(rand() * a.length)]
  const tile = (x: number, y: number) => (x < 0 || y < 0 || x >= cols || y >= rows ? '' : tiles[y * cols + x])
  // aucun objet plein dans un carré de rayon r (Chebyshev) : un objet plein posé ainsi ne ferme jamais une case (pas de case isolée)
  const clear = (x: number, y: number, r: number) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const nx = x + dx, ny = y + dy
      if (nx >= 0 && ny >= 0 && nx < cols && ny < rows && solid.has(ny * cols + nx)) return false
    }
    return true
  }
  const nearPath = (x: number, y: number) => [-1, 0, 1].some(dy => [-1, 0, 1].some(dx => { const t = tile(x + dx, y + dy); return t !== '' && t !== 'm-herbe' }))

  // forêt à l'ouest : un arbre tous les 3 m au plus (houppiers de 4 à 6 m qui se touchent), plus dense vers le bord, clairière autour du camp
  const forest = (x: number, y: number) => (x < 26 && y < 32) || (x < 14 && y < 52)
  for (let y = 0; y < 52; y++) for (let x = 0; x < 26; x++) {
    const i = y * cols + x
    if (!forest(x, y) || tiles[i] !== 'm-herbe' || taken.has(i) || Math.hypot(x - 7, y - 25) < 4 || nearPath(x, y)) continue
    const r = rand(), p = x < 6 ? 0.5 : x < 14 ? 0.35 : 0.2
    if (r < p && clear(x, y, 1) && ![-2, 2].some(d => [-2, -1, 0, 1, 2].some(e => solid.has((y + e) * cols + x + d) || solid.has((y + d) * cols + x + e))))
      put({ x, y, id: x < 10 ? pick([...PINES, ...PINES, ...LEAFY]) : pick([...LEAFY, ...LEAFY, ...PINES]), rot: Math.floor(rand() * 4) })
    else if (r < p + 0.12) put({ x, y, id: pick(['m-fougeres', 'm-fougeres', 'm-buisson', 'm-herbes-hautes', 'm-bord-herbe-1', 'm-champignons', 'm-eboulis-1', 'm-buisson-fleuri']), rot: Math.floor(rand() * 4) })
  }
  // deux vieux arbres et un arbre mort en forêt (lourds : comptés à la main), petits rochers de sous-bois
  for (const [x, y, id] of [[3, 8, 'm-arbre-tordu-2'], [18, 4, 'm-arbre-mort'], [4, 44, 'm-arbre-tordu-1']] as const) {
    const i = y * cols + x
    if (!taken.has(i) && clear(x, y, 1)) put({ x, y, id, rot: 0 })
  }
  for (let k = 0; k < 14; k++) {
    const x = Math.floor(rand() * 26), y = Math.floor(rand() * 52), i = y * cols + x
    if (forest(x, y) && tiles[i] === 'm-herbe' && !taken.has(i) && !nearPath(x, y) && clear(x, y, 1)) put({ x, y, id: 'm-rocher-4', rot: Math.floor(rand() * 4) })
  }

  // habillage des bords (non bloquant, une case = un objet) : pied des murs et clôtures, bords des chemins, rive du lac, lisière
  const fields = (x: number, y: number) => x >= 1 && x <= 29 && y >= 53 && y <= 77
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const i = y * cols + x
    if (tiles[i] !== 'm-herbe' || taken.has(i)) continue
    const n8 = [-1, 0, 1].flatMap(dy => [-1, 0, 1].map(dx => [x + dx, y + dy])).filter(([nx, ny]) => tile(nx, ny) !== '')
    const shore = n8.some(([nx, ny]) => tile(nx, ny).startsWith('n-rive') || tile(nx, ny) === 'n-eau')
    const wall = n8.some(([nx, ny]) => built.has(ny * cols + nx))
    const path = !fields(x, y) && nearPath(x, y)
    const edge = forest(x, y) && !forest(x + 2, y) // lisière : dernière bande de la forêt
    const r = rand()
    let id = ''
    if (shore && r < 0.4) id = pick(['m-herbes-hautes', 'm-herbes-hautes', 'm-bord-herbe-2', 'm-eboulis-2'])
    else if (wall && r < 0.4) id = pick(['m-bord-herbe-1', 'm-bord-herbe-2', 'm-bord-herbe-3', 'm-herbes-hautes', 'm-massif-fleurs-1'])
    else if (path && r < 0.25) id = pick(['m-bord-herbe-1', 'm-bord-herbe-2', 'm-bord-herbe-3', 'm-bord-herbe-1', 'm-massif-fleurs-2', 'm-eboulis-1'])
    else if (edge && r < 0.5) id = pick(['m-fougeres', 'm-herbes-hautes', 'm-buisson', 'm-bord-herbe-3'])
    else if (!forest(x, y) && !fields(x, y) && r < 0.03) id = pick(['m-bord-herbe-1', 'm-massif-fleurs-1', 'm-touffe-haute', 'm-caillou-1'])
    if (id) put({ x, y, id, rot: Math.floor(rand() * 4) })
  }

  // zones d'exploration : elles couvrent toute la carte, sans chevauchement
  const zones: MapZone[] = [
    { id: 'place', name: 'Place du marché', rects: [[32, 32, 16, 16]] },
    { id: 'taverne', name: 'Taverne du Lac', rects: [[48, 26, 14, 22]] },
    { id: 'nord', name: 'Ruelles nord', rects: [[26, 0, 22, 32]] },
    { id: 'clos', name: 'Clos des pêcheurs', rects: [[48, 0, 14, 26]] },
    { id: 'artisans', name: 'Quartier des artisans', rects: [[14, 32, 18, 20]] },
    { id: 'foret', name: 'Lisière de la forêt', rects: [[0, 0, 26, 32], [0, 32, 14, 20]] },
    { id: 'champs', name: 'Champs du sud', rects: [[0, 52, 32, 28]] },
    { id: 'faubourg', name: 'Faubourg sud', rects: [[32, 48, 30, 32]] },
    { id: 'rive', name: 'Rive du lac', rects: [[62, 0, 18, 32], [62, 48, 18, 32]] },
    { id: 'ponton', name: 'Ponton', rects: [[62, 32, 18, 16]] },
  ]
  return { name: "Village de l'étage 1 (grand)", cols, rows, tiles, objects, explore: true, zones }
}
