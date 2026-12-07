import type { ItemModelId } from './items'
import data from '../data/classes.json'

export type ClassId = 'assassin' | 'guerrier' | 'healer' | 'magicien' | 'ranger'
export type Attr = 'for' | 'vit' | 'agi' | 'spi' | 'int' | 'luk'
export const ATTRS: Record<Attr, string> = { for: 'Force', vit: 'Vitalité', agi: 'Agilité', spi: 'Esprit', int: 'Intelligence', luk: 'Chance' }

export interface Skill {
  id: string; name: string; icon: string
  group: string; groupLabel: string
  level: number; cost: number; cd: number
  dmg?: string; heal?: string; effect?: string
  desc: string; unlockAt: number
}
export interface Subclass { id: string; name: string; icon: string; color: string; desc: string; passif: string }
export interface ClassDef {
  id: ClassId; nom: string; accent: string
  statsBase: Record<Attr, number>
  subclassUnlockLevel: number
  slotLimit: number // > 0 : les sorts s'équipent dans des emplacements (Magicien)
  subclasses: Record<string, Subclass>
  skills: Skill[]
}
// Données générées depuis fiches/*.html par scripts/extract-classes.mjs
export const CLASSES = data.classes as unknown as Record<ClassId, ClassDef>
export const XP_COSTS: number[] = data.xpCosts

export const SLOTS = {
  casque: 'Casque', plastron: 'Plastron', jambiere: 'Jambière', botte: 'Botte',
  bague: 'Bague', collier: 'Collier', mainD: 'Main D.', mainG: 'Main G.',
} as const
export type Slot = keyof typeof SLOTS

export interface Item {
  id: string; name: string; desc?: string; qty: number
  slot?: Slot
  model?: ItemModelId // équipement 3D porté (ITEM_MODELS de items.ts) ; impose `slot`
  hp?: string; mp?: string // consommable : dés ou valeur fixe rendus à l'utilisation ("2d4", "10")
  dice?: string // arme : dés de l'attaque de base ("1d8"), prioritaires sur Character.atk
  range?: number // arme : portée de l'attaque de base en cases (absent = 1)
}
export interface Character {
  classId: ClassId; name: string
  level: number; xp: number
  attrs: Record<Attr, number>; bonusPoints: number
  subclass: string | null
  subclassAllowed?: boolean // autorisation du MJ pour chooseSubclass (absent = non)
  hp: number; mp: number
  cooldowns: Record<string, number>
  slots: string[] // sorts équipés (classes à slotLimit)
  equipment: Partial<Record<Slot, Item>>
  inventory: Item[]
  gold: number
  atk: string // attaque de base, ex. "1d8"
  actionsPerTurn?: number // actions (attaque de base ou compétence) par tour de combat, 1–5 ; absent = 1
}
export type Role = 'mj' | 'joueur'
export type DiceSkin = 'classique' | 'acier' | 'obsidienne' | 'cristal' | 'systeme' | 'monarque' | 'or' | 'givre' | 'flamme'
export const DICE_SKINS: Record<DiceSkin, string> = {
  classique: 'Classique', acier: 'Acier', obsidienne: 'Obsidienne', cristal: 'Cristal de mana', systeme: 'Système',
  monarque: 'Ombre du Monarque', or: 'Or royal', givre: 'Givre', flamme: 'Flamme',
}
export interface Player { id: string; name: string; role: Role; character: Character | null; connected: boolean
  model?: string // id d'asset de la figurine 3D (.glb) dans session.assets, hors état
  diceSkin?: DiceSkin // skin de dés choisi par la personne (joueur ou MJ) ; absent = classique
  rolledAt?: number // horloge de l'hôte (ms) au dernier `roll` accepté : cooldown ROLL_COOLDOWN_MS
}

export interface Monster { name: string; hp: number; maxHp: number; init: number; xp: number; atk: string; model?: string }
export interface Token {
  id: string; mapId: string; x: number; y: number
  light: number // rayon de torche en cases, 0 = éteinte
  playerId?: string; monster?: Monster
  walk?: { path: [number, number][]; mode: MoveMode; seq: number } // dernier déplacement par chemin (moveAlong), départ compris ; seq change à chaque chemin ; retiré par moveToken
}
export type MoveMode = 'marche' | 'course' | 'silence'
export const MOVE_MODES: Record<MoveMode, string> = { marche: 'Marche', course: 'Course', silence: 'Marche silencieuse' }
export type Vision = 'jour' | 'penombre' | 'obscurite'
export const VISION: Record<Vision, { label: string; radius: number; ambient: number }> = {
  jour: { label: 'Plein jour', radius: Infinity, ambient: 1 },
  penombre: { label: 'Pénombre', radius: 6, ambient: 0.35 },
  obscurite: { label: 'Grotte sombre', radius: 1.5, ambient: 0.06 },
}
export const TORCH_RADIUS = 5
export type MapMode = 'grille' | 'scene' | 'tuiles' // tuiles : sans image, sol et objets 3D du catalogue (tiles.ts)
export type PropKind = 'arbre' | 'rocher' | 'muret' | 'caisses' | 'mur' | 'colonne' | 'eau' | 'tronc' | 'buisson'
// shortcut: couvert visuel seulement, n'affecte ni la vision ni le combat ; l'appliquer si les règles de couvert sont jouées.
export const PROPS: Record<PropKind, { label: string; cover: 'aucun' | 'partiel' | 'total' }> = {
  arbre: { label: 'Arbre', cover: 'partiel' }, rocher: { label: 'Rocher', cover: 'partiel' },
  muret: { label: 'Muret', cover: 'partiel' }, caisses: { label: 'Caisses', cover: 'partiel' },
  mur: { label: 'Mur', cover: 'total' }, colonne: { label: 'Colonne', cover: 'total' },
  eau: { label: 'Eau', cover: 'aucun' }, tronc: { label: 'Tronc', cover: 'partiel' }, buisson: { label: 'Buisson', cover: 'partiel' },
}
export interface MapProp { x: number; y: number; kind: PropKind; size?: number } // size : échelle en cases (2–4, ex. arbre sur un bloc 3×3), absent = 1
/** Objet 3D d'une carte en tuiles : (x, y) = coin haut-gauche de l'empreinte ; rot = quarts de tour 0–3 (impair : w et d échangés). */
export interface MapObject { x: number; y: number; id: string; rot: number }
/** Zone d'exploration (cartes à `explore`) : rectangles [x, y, w, h] en cases. */
export interface MapZone { id: string; name: string; rects: [number, number, number, number][] }
export interface MapDef {
  id: string; name: string
  imageId: string | null // clé dans le magasin d'images (hors état, voir net/session)
  cols: number; rows: number
  vision: Vision
  fog: boolean
  revealed: string // '0'/'1' par case, ligne par ligne
  lights: { x: number; y: number; radius: number }[]
  mode?: MapMode // absent = 'grille' (anciennes sauvegardes)
  props?: MapProp[] // décor de couvert, au plus un par case ; absent = aucun
  tiles?: string[] // mode tuiles : id de sol (TileDef kind 'sol') par case, index y * cols + x, '' = vide
  objects?: MapObject[] // mode tuiles : objets (TileDef kind 'objet'), empreintes sans chevauchement, 2000 max
  explore?: boolean // exploration par zones : une zone verrouillée est cachée et interdite aux joueurs ; absent = non
  zones?: MapZone[] // zones nommées (cartes faites main) ; absent ou vide = blocs automatiques de ZONE_BLOCK cases (vision.ts)
  unlocked?: Record<string, boolean> // id de zone → true débloquée (pour toujours), false fermée par le MJ (pas de déblocage à l'approche) ; absent = verrouillée
}
export interface Combat { order: { tokenId: string; init: number }[]; turn: number; round: number; xpPool: number
  pm?: Record<string, number> // PM restants par tokenId, remis au max au début du tour du token
  acts?: Record<string, number> // actions déjà faites ce tour par tokenId (attaque de base, compétence), remis à 0 au début du tour
}
/** Initiative en cours de saisie (prepareCombat → beginCombat) : valeur par tokenId, null = pas encore lancée. */
export interface Initiative { entries: Record<string, number | null> }
/** Animation de combat portée par une entrée de journal : tout le monde la voit en même temps que l'entrée. */
export type Fx = 'spell' | 'attack' | 'punch' | 'hit' | 'interact'
export interface LogEntry { id: number; kind: 'roll' | 'skill' | 'system' | 'mj' | 'hp'; text: string; to?: string; toast?: boolean
  dice?: { sides: number; values: number[]; mod: number; skin?: DiceSkin; kept?: number } // jet brut, pour l'animation des dés ; skin du lanceur (absent = classique) ; kept = index du dé gardé (avantage/désavantage : 2 d20)
  hidden?: true // visible des MJ seulement (jet caché du MJ avec `to`, marche silencieuse sans `to`)
  fx?: { tokenId: string; fx: Fx }[] // animations à jouer sur ces pions (useSkill, monsterAttack, dégâts, useItem)
}
export interface Step { id: string; text: string; done: boolean }

export interface GameState {
  code: string
  hostId: string
  players: Record<string, Player>
  maps: MapDef[]
  activeMapId: string
  tokens: Token[]
  combat: Combat | null
  initiative?: Initiative // préparation du combat, absent hors préparation
  quest: string
  scenario: Step[] // notes MJ, retirées de la vue des joueurs
  log: LogEntry[]
  seq: number
}
