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
  { name: 'Épée courte', qty: 1, slot: 'mainD', model: 'epee' },
  { name: 'Dague', qty: 1, slot: 'mainD', model: 'dague' },
  { name: 'Bâton de mage', qty: 1, slot: 'mainD', model: 'baton-mage' },
  { name: 'Arc court', qty: 1, slot: 'mainG', model: 'arc' },
  { name: 'Bouclier en bois', qty: 1, slot: 'mainG', model: 'bouclier' },
]
