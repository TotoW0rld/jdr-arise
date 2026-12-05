// Validation des assets partagés (hors état) : images de carte et figurines 3D .glb, en data URL.
export const MAX_ASSET = 8_000_000 // caractères d'une data URL (5 Mo binaires ≈ 7 M caractères en base64)
export const MAX_MODEL_BYTES = 5 * 1024 * 1024
export const GLB_PREFIX = 'data:model/gltf-binary;base64,'

export const isAssetId = (id: unknown): id is string => typeof id === 'string' && id.length > 0 && id.length <= 40
export const isImage = (data: unknown): data is string =>
  typeof data === 'string' && data.startsWith('data:image/') && data.length <= MAX_ASSET
// « Z2xURg » = base64 des octets magiques « glTF » ; taille binaire = longueur base64 × 3/4 − remplissage « = »
export const isModel = (data: unknown): data is string =>
  typeof data === 'string' && data.startsWith(GLB_PREFIX + 'Z2xURg') &&
  (data.length - GLB_PREFIX.length) * 3 / 4 - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0) <= MAX_MODEL_BYTES
