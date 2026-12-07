// Portées en cases (même métrique que les déplacements : Manhattan, 4 directions, voir path.ts).
import { CLASSES, type Character, type ClassId, type Item } from './types'

/** `{ 'b2 b3': 1, 'n2': 6 }` → `{ b2: 1, b3: 1, n2: 6 }` (plusieurs ids par clé, pour une table lisible). */
const table = (t: Record<string, number>) => Object.fromEntries(Object.entries(t).flatMap(([ids, r]) => ids.split(' ').map(id => [id, r])))
/**
 * Portée par classe puis par compétence (id de classes.json, unique dans sa classe seulement : `e1` existe chez l'assassin
 * et le healer). Aucune valeur chiffrée dans les fiches ni au Drive : déduite des descriptions, à valider par le MJ.
 * Absente = SKILL_RANGE_DEFAULT.
 */
// shortcut: portées déduites des descriptions (1 contact ou autour de soi, 2 allonge, 4 charge, 6 distance, 10 longue portée), à remplacer quand le MJ fixe les portées
export const SKILL_RANGE: Partial<Record<ClassId, Record<string, number>>> = {
  assassin: table({ 'b2 b3 b5 b6 v3 v4 v5 v8 v9 v11 n4 n5 n8 n11 e1 e2 a1 a4 n12': 1, n2: 6 }),
  guerrier: table({ 'g1 g3 pr5 be2 be4 be5 be6 be9 be11 se1 se6 se10 g5 be7 la2 pr1 se3 se5': 1, 'la1 la4 la6 la7 la8 la11': 2, 'g6 la5 la10': 4 }),
  healer: table({ s5: 1 }),
  magicien: table({ py2: 6 }),
  ranger: table({ 'tr5 do8': 4, 'r1 r2 r4 r5 tr2 tr4 tr6 tr9': 6, 'ar1 ar3 ar4 ar5 ar6 ar7 ar8 ar10 ar11 ar12': 10 }),
}
export const SKILL_RANGE_DEFAULT = 6 // sorts, soins sur autrui

/** Arme de l'attaque de base : main droite puis main gauche, la première qui a des dés ou une portée. */
export const weaponOf = (c: Character): Item | undefined =>
  [c.equipment.mainD, c.equipment.mainG].find(i => i && (i.dice || i.range))

/**
 * Portée (cases) d'une compétence, ou de l'attaque de base (`null` : portée de l'arme, sinon 1).
 * Compétence sans dégâts ni soin : 0 (sur soi). Un soin sur soi n'est pas limité (distance 0).
 */
export function skillRange(c: Character, skillId: string | null): number {
  if (skillId === null) return weaponOf(c)?.range ?? 1
  const sk = CLASSES[c.classId].skills.find(s => s.id === skillId)
  if (sk && !sk.dmg && !sk.heal) return 0
  return SKILL_RANGE[c.classId]?.[skillId] ?? SKILL_RANGE_DEFAULT
}

/** Distance en cases entre deux pions, comme un chemin sans obstacle en 4 directions (Manhattan). */
export const cellDistance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
