// Personnages 3D prédéfinis (fichiers dans public/) : une figurine `model: 'perso:<id>'` les désigne sans passer par session.assets.
export const CHARACTERS = {
  mage: { label: 'Magicien (Arise)', file: 'characters/mage.glb' },
  'rodeur-h': { label: 'Rôdeur', file: 'characters/rodeur-h.glb' },
  'rodeur-f': { label: 'Rôdeuse', file: 'characters/rodeur-f.glb' },
  'paysan-h': { label: 'Paysan', file: 'characters/paysan-h.glb' },
  'paysan-f': { label: 'Paysanne', file: 'characters/paysan-f.glb' },
} as const
export type CharacterId = keyof typeof CHARACTERS
/** Animations partagées par tous les personnages prédéfinis. */
export const ANIMS_FILE = 'characters/anims.glb'

/** Id du personnage prédéfini d'un `model` (`perso:<id>`), null sinon ou id inconnu. */
export function presetOf(model?: string): CharacterId | null {
  const id = model?.startsWith('perso:') ? model.slice(6) : ''
  return Object.hasOwn(CHARACTERS, id) ? id as CharacterId : null
}
