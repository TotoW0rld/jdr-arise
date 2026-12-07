import type { Item, Slot } from './types'

// Équipement 3D porté par les personnages (fichiers dans public/) : `Item.model` désigne un de ces modèles.
export type ItemKind = 'arme' | 'bouclier'
export const ITEM_MODELS = {
  epee: { name: 'Épée', file: 'items/epee.glb', slot: 'mainD', kind: 'arme' },
  dague: { name: 'Dague', file: 'items/dague.glb', slot: 'mainD', kind: 'arme' },
  'baton-mage': { name: 'Bâton de mage', file: 'items/baton-mage.glb', slot: 'mainD', kind: 'arme' },
  arc: { name: 'Arc', file: 'items/arc.glb', slot: 'mainG', kind: 'arme' },
  bouclier: { name: 'Bouclier', file: 'items/bouclier.glb', slot: 'mainG', kind: 'bouclier' },
} as const satisfies Record<string, { name: string; file: string; slot: Slot; kind: ItemKind }>
export type ItemModelId = keyof typeof ITEM_MODELS

/** Définition du modèle 3D d'un objet, undefined si absent ou inconnu. */
export const itemModel = (id: string | undefined) => id && Object.hasOwn(ITEM_MODELS, id) ? ITEM_MODELS[id as ItemModelId] : undefined

/** Objets prêts à donner (MJ, action `giveItem`) : l'id est créé par `sanitizeItem`. */
export const ITEM_PRESETS: Omit<Item, 'id'>[] = [
  // Dés : Drive « Objet/Sort/Compétence » (section Objets).
  // shortcut: portées non chiffrées au Drive (1 = contact, 6 = « longue portée »), à remplacer si le Drive ou le MJ en donne
  { name: 'Épée courte', qty: 1, slot: 'mainD', model: 'epee', dice: '1d6', range: 1 },
  { name: 'Dague', qty: 1, slot: 'mainD', model: 'dague', dice: '1d4', range: 1 },
  { name: 'Bâton de mage', qty: 1, slot: 'mainD', model: 'baton-mage', dice: '1d6', range: 6 },
  { name: 'Arc court', qty: 1, slot: 'mainG', model: 'arc', dice: '1d8', range: 6 },
  { name: 'Bouclier en bois', qty: 1, slot: 'mainG', model: 'bouclier', dice: '1d8', range: 1 },
]

/** Dés des armes du Drive « Objet/Sort/Compétence » (référence pour le MJ, à saisir dans `Item.dice` via Trésors). */
export const WEAPON_DICE: Record<string, string> = {
  'Épée courte': '1d6', 'Épée longue': '1d8', 'Épée 2 mains': '1d12', Dague: '1d4', Gantelet: '1d6', Gourdin: '1d6', Faux: '1d10',
  Lance: '1d6', Hachette: '1d6', Fléau: '1d8', Hallebarde: '1d10', Rapière: '1d8', Trident: '1d8',
  Arc: '1d8', Arbalète: '1d8', Bâton: '1d6', Grimoire: '1d4', 'Armes à feu': '1d10',
  'Bouclier léger': '1d8', 'Bouclier équilibré': '2d6', 'Bouclier lourd': '2d8',
}
