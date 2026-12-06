/**
 * Catalogue des tuiles et objets 3D des cartes « en tuiles » (modèles Kenney CC0 servis depuis public/kenney/).
 * Données pures : le moteur s'en sert pour valider les ids, l'UI pour charger et afficher les modèles.
 */
export type TileCat = 'village' | 'nature' | 'chateau' | 'donjon'

export interface TileDef {
  id: string // court et stable (sauvegardes) : ex. 'v-maison1'
  file: string // chemin relatif à public/, ex. 'kenney/fantasy-town-kit/house.glb'
  cat: TileCat
  label: string // libellé FR
  kind: 'sol' | 'objet' // sol = une case peinte au pinceau ; objet = posé avec une rotation
  w: number; d: number // empreinte en cases (largeur x, profondeur y) avant rotation ; 1 pour un sol
  height: number // hauteur approximative en cases (estompage, ombres)
  cover: 'aucun' | 'partiel' | 'total'
  rot: boolean // rotation par quarts de tour utile
  scale?: number; y?: number // correction d'échelle / de hauteur si le modèle ne tient pas pile dans ses cases
  light?: number // rayon de lumière en cases (lanterne, feu) : source de lumière comme une torche (vision.ts lightSources)
  // Blocage des pions (reducer.ts blockedCells) : objet plein, sol d'eau, objet qui rend l'eau franchissable
  solid?: true; water?: true; bridge?: true
}

// Modèles générés par scripts/kenney.mjs (voir docs/donnees.md) : 1 case = 1 unité, origine au centre de l'empreinte,
// posés sur y = 0, avant (porte, face d'un mur, bas d'un escalier) vers +z = sud à rot 0. Murs et clôtures : centrés dans leur case, le long de x.
export const TILES: TileDef[] = [
  // --- village (fantasy-town-kit) ---
  { id: 'v-paves', file: 'kenney/fantasy-town-kit/road.glb', cat: 'village', label: 'Pavés', kind: 'sol', w: 1, d: 1, height: 0, cover: 'aucun', rot: false },
  { id: 'v-planches', file: 'kenney/fantasy-town-kit/planks.glb', cat: 'village', label: 'Plancher', kind: 'sol', w: 1, d: 1, height: 0.1, cover: 'aucun', rot: false },
  { id: 'v-mur', file: 'kenney/fantasy-town-kit/wall.glb', cat: 'village', label: 'Mur de pierre', kind: 'objet', w: 1, d: 1, height: 1, cover: 'total', rot: true, solid: true },
  { id: 'v-mur-porte', file: 'kenney/fantasy-town-kit/wall-door.glb', cat: 'village', label: 'Mur de pierre avec porte', kind: 'objet', w: 1, d: 1, height: 1, cover: 'total', rot: true, solid: true },
  { id: 'v-mur-fenetre', file: 'kenney/fantasy-town-kit/wall-window-shutters.glb', cat: 'village', label: 'Mur de pierre avec fenêtre', kind: 'objet', w: 1, d: 1, height: 1, cover: 'total', rot: true, solid: true },
  { id: 'v-mur-bois', file: 'kenney/fantasy-town-kit/wall-wood.glb', cat: 'village', label: 'Mur à colombages', kind: 'objet', w: 1, d: 1, height: 1, cover: 'total', rot: true, solid: true },
  { id: 'v-mur-bois-porte', file: 'kenney/fantasy-town-kit/wall-wood-door.glb', cat: 'village', label: 'Mur à colombages avec porte', kind: 'objet', w: 1, d: 1, height: 1, cover: 'total', rot: true, solid: true },
  { id: 'v-mur-bois-fenetre', file: 'kenney/fantasy-town-kit/wall-wood-window-shutters.glb', cat: 'village', label: 'Mur à colombages avec fenêtre', kind: 'objet', w: 1, d: 1, height: 1, cover: 'total', rot: true, solid: true },
  { id: 'v-maison-pierre', file: 'kenney/fantasy-town-kit/maison-pierre.glb', cat: 'village', label: 'Maison de pierre', kind: 'objet', w: 2, d: 2, height: 2.2, cover: 'total', rot: true, solid: true },
  { id: 'v-maison-bois', file: 'kenney/fantasy-town-kit/maison-bois.glb', cat: 'village', label: 'Maison à étage', kind: 'objet', w: 2, d: 2, height: 3, cover: 'total', rot: true, solid: true },
  { id: 'v-maison-longue', file: 'kenney/fantasy-town-kit/maison-longue.glb', cat: 'village', label: 'Longère', kind: 'objet', w: 3, d: 2, height: 2.4, cover: 'total', rot: true, solid: true },
  { id: 'v-grande-maison', file: 'kenney/fantasy-town-kit/grande-maison.glb', cat: 'village', label: 'Grande maison', kind: 'objet', w: 3, d: 3, height: 3.8, cover: 'total', rot: true, solid: true },
  { id: 'v-fontaine', file: 'kenney/fantasy-town-kit/fountain-round-detail.glb', cat: 'village', label: 'Fontaine', kind: 'objet', w: 2, d: 2, height: 0.5, cover: 'partiel', rot: false, solid: true },
  { id: 'v-etal-rouge', file: 'kenney/fantasy-town-kit/stall-red.glb', cat: 'village', label: 'Étal (rouge)', kind: 'objet', w: 1, d: 1, height: 1.2, cover: 'partiel', rot: true, solid: true },
  { id: 'v-etal-vert', file: 'kenney/fantasy-town-kit/stall-green.glb', cat: 'village', label: 'Étal (vert)', kind: 'objet', w: 1, d: 1, height: 1.2, cover: 'partiel', rot: true, solid: true },
  { id: 'v-charrette', file: 'kenney/fantasy-town-kit/cart.glb', cat: 'village', label: 'Charrette', kind: 'objet', w: 1, d: 2, height: 0.5, cover: 'partiel', rot: true, solid: true },
  { id: 'v-lanterne', file: 'kenney/fantasy-town-kit/lantern.glb', cat: 'village', label: 'Lanterne', kind: 'objet', w: 1, d: 1, height: 1.6, cover: 'aucun', rot: false, light: 4, solid: true },
  { id: 'v-banc', file: 'kenney/fantasy-town-kit/stall-bench.glb', cat: 'village', label: 'Banc', kind: 'objet', w: 1, d: 1, height: 0.2, cover: 'aucun', rot: true },
  { id: 'v-arbre', file: 'kenney/fantasy-town-kit/tree.glb', cat: 'village', label: 'Sapin', kind: 'objet', w: 1, d: 1, height: 2.4, cover: 'partiel', rot: false, solid: true },
  { id: 'v-arbre-haut', file: 'kenney/fantasy-town-kit/tree-high.glb', cat: 'village', label: 'Grand sapin', kind: 'objet', w: 1, d: 1, height: 3, cover: 'partiel', rot: false, solid: true },
  { id: 'v-arbre-tordu', file: 'kenney/fantasy-town-kit/tree-crooked.glb', cat: 'village', label: 'Sapin tordu', kind: 'objet', w: 1, d: 1, height: 2.4, cover: 'partiel', rot: false, solid: true },
  { id: 'v-cloture', file: 'kenney/fantasy-town-kit/fence.glb', cat: 'village', label: 'Clôture', kind: 'objet', w: 1, d: 1, height: 0.4, cover: 'partiel', rot: true, solid: true },
  { id: 'v-portail', file: 'kenney/fantasy-town-kit/fence-gate.glb', cat: 'village', label: 'Portail de clôture', kind: 'objet', w: 1, d: 1, height: 0.4, cover: 'partiel', rot: true, solid: true },
  { id: 'v-haie', file: 'kenney/fantasy-town-kit/hedge-large.glb', cat: 'village', label: 'Haie', kind: 'objet', w: 1, d: 1, height: 0.6, cover: 'partiel', rot: true, solid: true },
  { id: 'v-escalier', file: 'kenney/fantasy-town-kit/stairs-wide-stone.glb', cat: 'village', label: 'Escalier de pierre', kind: 'objet', w: 1, d: 1, height: 1, cover: 'aucun', rot: true },
  // --- nature (nature-kit) ---
  { id: 'n-herbe', file: 'kenney/nature-kit/ground_grass.glb', cat: 'nature', label: 'Herbe', kind: 'sol', w: 1, d: 1, height: 0, cover: 'aucun', rot: false },
  { id: 'n-terre', file: 'kenney/nature-kit/ground_pathOpen.glb', cat: 'nature', label: 'Chemin de terre', kind: 'sol', w: 1, d: 1, height: 0, cover: 'aucun', rot: false },
  { id: 'n-eau', file: 'kenney/nature-kit/ground_riverOpen.glb', cat: 'nature', label: 'Eau', kind: 'sol', w: 1, d: 1, height: 0, cover: 'aucun', rot: false, water: true },
  { id: 'n-rive-n', file: 'kenney/nature-kit/rive-n.glb', cat: 'nature', label: 'Rive (terre au nord)', kind: 'sol', w: 1, d: 1, height: 0, cover: 'aucun', rot: false },
  { id: 'n-rive-e', file: 'kenney/nature-kit/rive-e.glb', cat: 'nature', label: 'Rive (terre à l\'est)', kind: 'sol', w: 1, d: 1, height: 0, cover: 'aucun', rot: false },
  { id: 'n-rive-s', file: 'kenney/nature-kit/rive-s.glb', cat: 'nature', label: 'Rive (terre au sud)', kind: 'sol', w: 1, d: 1, height: 0, cover: 'aucun', rot: false },
  { id: 'n-rive-o', file: 'kenney/nature-kit/rive-o.glb', cat: 'nature', label: 'Rive (terre à l\'ouest)', kind: 'sol', w: 1, d: 1, height: 0, cover: 'aucun', rot: false },
  { id: 'n-rive-no', file: 'kenney/nature-kit/rive-no.glb', cat: 'nature', label: 'Rive, coin (terre nord-ouest)', kind: 'sol', w: 1, d: 1, height: 0, cover: 'aucun', rot: false },
  { id: 'n-rive-ne', file: 'kenney/nature-kit/rive-ne.glb', cat: 'nature', label: 'Rive, coin (terre nord-est)', kind: 'sol', w: 1, d: 1, height: 0, cover: 'aucun', rot: false },
  { id: 'n-rive-se', file: 'kenney/nature-kit/rive-se.glb', cat: 'nature', label: 'Rive, coin (terre sud-est)', kind: 'sol', w: 1, d: 1, height: 0, cover: 'aucun', rot: false },
  { id: 'n-rive-so', file: 'kenney/nature-kit/rive-so.glb', cat: 'nature', label: 'Rive, coin (terre sud-ouest)', kind: 'sol', w: 1, d: 1, height: 0, cover: 'aucun', rot: false },
  { id: 'n-pin', file: 'kenney/nature-kit/tree_pineTallA.glb', cat: 'nature', label: 'Pin', kind: 'objet', w: 1, d: 1, height: 2.3, cover: 'partiel', rot: false, solid: true },
  { id: 'n-sapin', file: 'kenney/nature-kit/tree_pineRoundA.glb', cat: 'nature', label: 'Sapin touffu', kind: 'objet', w: 1, d: 1, height: 2, cover: 'partiel', rot: false, solid: true },
  { id: 'n-chene', file: 'kenney/nature-kit/tree_oak.glb', cat: 'nature', label: 'Chêne', kind: 'objet', w: 1, d: 1, height: 1.8, cover: 'partiel', rot: false, solid: true },
  { id: 'n-arbre', file: 'kenney/nature-kit/tree_default.glb', cat: 'nature', label: 'Arbre', kind: 'objet', w: 1, d: 1, height: 2.4, cover: 'partiel', rot: false, solid: true },
  { id: 'n-arbre-automne', file: 'kenney/nature-kit/tree_default_fall.glb', cat: 'nature', label: 'Arbre d\'automne', kind: 'objet', w: 1, d: 1, height: 2.4, cover: 'partiel', rot: false, solid: true },
  { id: 'n-rocher', file: 'kenney/nature-kit/rock_largeA.glb', cat: 'nature', label: 'Rocher plat', kind: 'objet', w: 1, d: 1, height: 0.3, cover: 'partiel', rot: true },
  { id: 'n-rocher-haut', file: 'kenney/nature-kit/rock_tallA.glb', cat: 'nature', label: 'Grand rocher', kind: 'objet', w: 1, d: 1, height: 1, cover: 'total', rot: true, solid: true },
  { id: 'n-buisson', file: 'kenney/nature-kit/plant_bushDetailed.glb', cat: 'nature', label: 'Buisson', kind: 'objet', w: 1, d: 1, height: 0.5, cover: 'partiel', rot: false },
  { id: 'n-souche', file: 'kenney/nature-kit/stump_round.glb', cat: 'nature', label: 'Souche', kind: 'objet', w: 1, d: 1, height: 0.3, cover: 'aucun', rot: false },
  { id: 'n-tronc', file: 'kenney/nature-kit/log_large.glb', cat: 'nature', label: 'Tronc couché', kind: 'objet', w: 1, d: 1, height: 0.4, cover: 'partiel', rot: true, solid: true },
  { id: 'n-bois', file: 'kenney/nature-kit/log_stack.glb', cat: 'nature', label: 'Tas de bûches', kind: 'objet', w: 1, d: 1, height: 0.5, cover: 'partiel', rot: true, solid: true },
  { id: 'n-feu', file: 'kenney/nature-kit/campfire_stones.glb', cat: 'nature', label: 'Feu de camp', kind: 'objet', w: 1, d: 1, height: 0.1, cover: 'aucun', rot: false, light: 5 },
  { id: 'n-jarre', file: 'kenney/nature-kit/pot_large.glb', cat: 'nature', label: 'Jarre', kind: 'objet', w: 1, d: 1, height: 0.3, cover: 'aucun', rot: false },
  { id: 'n-tente', file: 'kenney/nature-kit/tent_detailedOpen.glb', cat: 'nature', label: 'Tente', kind: 'objet', w: 2, d: 1, height: 0.8, cover: 'total', rot: true, solid: true },
  { id: 'n-pont', file: 'kenney/nature-kit/bridge_wood.glb', cat: 'nature', label: 'Pont de bois', kind: 'objet', w: 1, d: 1, height: 0.4, cover: 'aucun', rot: true, bridge: true },
  { id: 'n-cloture', file: 'kenney/nature-kit/fence_simple.glb', cat: 'nature', label: 'Barrière', kind: 'objet', w: 1, d: 1, height: 0.4, cover: 'partiel', rot: true, solid: true },
  { id: 'n-colonne', file: 'kenney/nature-kit/statue_column.glb', cat: 'nature', label: 'Colonne antique', kind: 'objet', w: 1, d: 1, height: 1.5, cover: 'partiel', rot: false, solid: true },
  { id: 'n-champignons', file: 'kenney/nature-kit/mushroom_redGroup.glb', cat: 'nature', label: 'Champignons', kind: 'objet', w: 1, d: 1, height: 0.4, cover: 'aucun', rot: false },
  { id: 'n-fleurs', file: 'kenney/nature-kit/flower_redA.glb', cat: 'nature', label: 'Fleurs', kind: 'objet', w: 1, d: 1, height: 0.4, cover: 'aucun', rot: false },
  { id: 'n-nenuphar', file: 'kenney/nature-kit/lily_large.glb', cat: 'nature', label: 'Nénuphar', kind: 'objet', w: 1, d: 1, height: 0.1, cover: 'aucun', rot: false },
  { id: 'n-barque', file: 'kenney/nature-kit/canoe.glb', cat: 'nature', label: 'Barque', kind: 'objet', w: 2, d: 1, height: 0.3, cover: 'aucun', rot: true, solid: true },
  // --- château (castle-kit) ---
  { id: 'c-sol', file: 'kenney/castle-kit/ground.glb', cat: 'chateau', label: 'Sol de cour', kind: 'sol', w: 1, d: 1, height: 0, cover: 'aucun', rot: false },
  { id: 'c-rempart', file: 'kenney/castle-kit/wall.glb', cat: 'chateau', label: 'Rempart', kind: 'objet', w: 1, d: 1, height: 1.3, cover: 'total', rot: true, solid: true },
  { id: 'c-rempart-angle', file: 'kenney/castle-kit/wall-corner.glb', cat: 'chateau', label: 'Angle de rempart', kind: 'objet', w: 1, d: 1, height: 1.3, cover: 'total', rot: true, solid: true },
  { id: 'c-tour', file: 'kenney/castle-kit/tour.glb', cat: 'chateau', label: 'Tour de garde', kind: 'objet', w: 1, d: 1, height: 3.4, cover: 'total', rot: true, solid: true },
  { id: 'c-rochers', file: 'kenney/castle-kit/rocks-large.glb', cat: 'chateau', label: 'Éboulis', kind: 'objet', w: 1, d: 1, height: 0.5, cover: 'partiel', rot: true, solid: true },
  { id: 'c-banniere', file: 'kenney/castle-kit/flag-banner-long.glb', cat: 'chateau', label: 'Bannière', kind: 'objet', w: 1, d: 1, height: 2.2, cover: 'aucun', rot: true, solid: true },
  // --- donjon (modular-dungeon-kit, 4 unités par case dans le pack) ---
  { id: 'd-dalle', file: 'kenney/modular-dungeon-kit/template-floor.glb', cat: 'donjon', label: 'Dalle', kind: 'sol', w: 1, d: 1, height: 0, cover: 'aucun', rot: false },
  { id: 'd-dalle-deco', file: 'kenney/modular-dungeon-kit/template-floor-detail.glb', cat: 'donjon', label: 'Dalle fissurée', kind: 'sol', w: 1, d: 1, height: 0, cover: 'aucun', rot: false },
  { id: 'd-mur', file: 'kenney/modular-dungeon-kit/template-wall.glb', cat: 'donjon', label: 'Mur de donjon', kind: 'objet', w: 1, d: 1, height: 1, cover: 'total', rot: true, solid: true },
  { id: 'd-mur-deco', file: 'kenney/modular-dungeon-kit/template-wall-detail-a.glb', cat: 'donjon', label: 'Mur de donjon orné', kind: 'objet', w: 1, d: 1, height: 1, cover: 'total', rot: true, solid: true },
  { id: 'd-colonne', file: 'kenney/modular-dungeon-kit/template-detail.glb', cat: 'donjon', label: 'Colonne', kind: 'objet', w: 1, d: 1, height: 1, cover: 'partiel', rot: false, solid: true },
  { id: 'd-porte', file: 'kenney/modular-dungeon-kit/gate-door.glb', cat: 'donjon', label: 'Porte', kind: 'objet', w: 1, d: 1, height: 1.1, cover: 'total', rot: true, solid: true },
  { id: 'd-grille', file: 'kenney/modular-dungeon-kit/gate-metal-bars.glb', cat: 'donjon', label: 'Herse', kind: 'objet', w: 1, d: 1, height: 1.1, cover: 'partiel', rot: true, solid: true },
  { id: 'd-arche', file: 'kenney/modular-dungeon-kit/gate.glb', cat: 'donjon', label: 'Arche', kind: 'objet', w: 1, d: 1, height: 1.1, cover: 'aucun', rot: true },
  { id: 'd-escalier', file: 'kenney/modular-dungeon-kit/stairs.glb', cat: 'donjon', label: 'Escalier montant', kind: 'objet', w: 1, d: 2, height: 2.1, cover: 'aucun', rot: true },
  { id: 'd-couloir', file: 'kenney/modular-dungeon-kit/corridor.glb', cat: 'donjon', label: 'Couloir droit', kind: 'objet', w: 1, d: 1, height: 1, cover: 'aucun', rot: true },
  { id: 'd-couloir-angle', file: 'kenney/modular-dungeon-kit/corridor-corner.glb', cat: 'donjon', label: 'Couloir en angle', kind: 'objet', w: 1, d: 1, height: 1, cover: 'aucun', rot: true },
  { id: 'd-couloir-t', file: 'kenney/modular-dungeon-kit/corridor-junction.glb', cat: 'donjon', label: 'Couloir en T', kind: 'objet', w: 1, d: 1, height: 1, cover: 'aucun', rot: true },
  { id: 'd-couloir-croix', file: 'kenney/modular-dungeon-kit/corridor-intersection.glb', cat: 'donjon', label: 'Carrefour', kind: 'objet', w: 1, d: 1, height: 1, cover: 'aucun', rot: false },
  { id: 'd-couloir-fin', file: 'kenney/modular-dungeon-kit/corridor-end.glb', cat: 'donjon', label: 'Cul-de-sac', kind: 'objet', w: 1, d: 1, height: 1, cover: 'aucun', rot: true },
  { id: 'd-salle', file: 'kenney/modular-dungeon-kit/room-small.glb', cat: 'donjon', label: 'Salle', kind: 'objet', w: 3, d: 3, height: 1.1, cover: 'aucun', rot: true },
  // --- mobilier (mini-dungeon, survival-kit) ---
  { id: 'd-tonneau', file: 'kenney/mini-dungeon/barrel.glb', cat: 'donjon', label: 'Tonneau', kind: 'objet', w: 1, d: 1, height: 0.5, cover: 'partiel', rot: false, solid: true },
  { id: 'd-coffre', file: 'kenney/mini-dungeon/chest.glb', cat: 'donjon', label: 'Coffre', kind: 'objet', w: 1, d: 1, height: 0.45, cover: 'partiel', rot: true, solid: true },
  { id: 'd-jarre', file: 'kenney/mini-dungeon/pot.glb', cat: 'donjon', label: 'Jarre', kind: 'objet', w: 1, d: 1, height: 0.45, cover: 'aucun', rot: true },
  { id: 'd-piege', file: 'kenney/mini-dungeon/trap.glb', cat: 'donjon', label: 'Piège à pointes', kind: 'objet', w: 1, d: 1, height: 0.3, cover: 'aucun', rot: false },
  { id: 'd-eboulis', file: 'kenney/mini-dungeon/stones.glb', cat: 'donjon', label: 'Éboulis', kind: 'objet', w: 1, d: 1, height: 0.45, cover: 'partiel', rot: true },
  { id: 'd-etai', file: 'kenney/mini-dungeon/wood-support.glb', cat: 'donjon', label: 'Étai de bois', kind: 'objet', w: 1, d: 1, height: 1, cover: 'aucun', rot: true },
  { id: 'd-charpente', file: 'kenney/mini-dungeon/wood-structure.glb', cat: 'donjon', label: 'Charpente de bois', kind: 'objet', w: 1, d: 1, height: 1, cover: 'partiel', rot: false, solid: true },
  { id: 'd-banniere', file: 'kenney/mini-dungeon/banner.glb', cat: 'donjon', label: 'Bannière (au pied d\'un mur)', kind: 'objet', w: 1, d: 1, height: 0.9, cover: 'aucun', rot: true },
  { id: 'd-armes', file: 'kenney/mini-dungeon/armes.glb', cat: 'donjon', label: 'Panoplie d\'armes', kind: 'objet', w: 1, d: 1, height: 0.6, cover: 'partiel', rot: true, solid: true },
  { id: 'v-table', file: 'kenney/mini-dungeon/table.glb', cat: 'village', label: 'Table', kind: 'objet', w: 1, d: 1, height: 0.3, cover: 'partiel', rot: true, solid: true },
  { id: 'v-chaise', file: 'kenney/mini-dungeon/chair.glb', cat: 'village', label: 'Chaise', kind: 'objet', w: 1, d: 1, height: 0.5, cover: 'aucun', rot: true },
  { id: 'v-caisse', file: 'kenney/survival-kit/box.glb', cat: 'village', label: 'Caisse', kind: 'objet', w: 1, d: 1, height: 0.5, cover: 'partiel', rot: true, solid: true },
  { id: 'v-grande-caisse', file: 'kenney/survival-kit/box-large.glb', cat: 'village', label: 'Grande caisse', kind: 'objet', w: 1, d: 1, height: 0.5, cover: 'partiel', rot: true, solid: true },
]

export const TILE: Record<string, TileDef> = Object.fromEntries(TILES.map(t => [t.id, t]))
