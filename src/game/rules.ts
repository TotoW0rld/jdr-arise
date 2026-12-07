// Règles pures, reprises des fiches HTML et du document « Statistique ».
import { itemModel, type ItemModelId } from './items'
import { CLASSES, SLOTS, XP_COSTS, type Attr, type Character, type ClassId, type Item, type MoveMode, type Skill, type Slot } from './types'

export const uid = () => Math.random().toString(36).slice(2, 10)
const int = (v: unknown, min: number, max: number, dflt = min) => {
  const n = Math.floor(Number(v))
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : dflt
}
const str = (v: unknown, max = 80) => String(v ?? '').slice(0, max)

export const maxHp = (c: Character) => 10 + c.attrs.vit * 2
export const maxMp = (c: Character) => c.attrs.spi * 4
export const defense = (c: Character) => Math.floor(c.attrs.vit / 10)
// Points de mouvement en combat : PM_BASE + 1 par tranche de PM_PER_AGI d'Agilité ; un pas coûte STEP_COST[mode] PM (1 pour tous les modes).
export const PM_BASE = 3
export const PM_PER_AGI = 10
export const STEP_COST: Record<MoveMode, number> = { marche: 1, course: 1, silence: 1 }
export const maxPm = (c: Character) => PM_BASE + Math.floor(c.attrs.agi / PM_PER_AGI)
/** Délai minimal entre deux `roll` d'une même personne (vérifié par l'hôte). */
export const ROLL_COOLDOWN_MS = 3000
/** Dés qui comptent dans un jet : le dé gardé (avantage / désavantage), sinon tous. Critique / échec se lisent dessus. */
export const keptDice = (d: { values: number[]; kept?: number }) => d.kept === undefined ? d.values : [d.values[d.kept]]
export const mpRegen = (c: Character) => Math.round(maxMp(c) * 0.1)
// « Chaque 10 de stat = +1 sur le dé » : Force pour les classes physiques, Intelligence pour les magiques
export const power = (c: Character) => Math.floor(c.attrs[c.classId === 'healer' || c.classId === 'magicien' ? 'int' : 'for'] / 10)
export const xpNeeded = (level: number): number | undefined => XP_COSTS[level - 1]

const RANKS: [number, string, string, string][] = [
  [91, 'S', 'Le Monarque', '#e879f9'], [76, 'A', 'Le Maître', '#fb7185'], [61, 'B', "L'Élite", '#facc15'],
  [41, 'C', 'Le Pilier', '#4ade80'], [26, 'D', "L'Expert local", '#38bdf8'], [11, 'E', 'Le Chasseur Certifié', '#e5e7eb'],
  [1, 'F', 'Le Débutant', '#9ca3af'],
]
export function rank(level: number) {
  const [, letter, title, color] = RANKS.find(r => level >= r[0])!
  return { letter, title, color }
}

export function newCharacter(classId: ClassId, name: string): Character {
  const def = CLASSES[classId]
  const c: Character = {
    classId, name: str(name, 30) || def.nom, level: 1, xp: 0,
    attrs: { ...def.statsBase }, bonusPoints: 0, subclass: null,
    hp: 0, mp: 0, cooldowns: {}, slots: [], equipment: {}, inventory: [], gold: 0, atk: '1d6',
  }
  // pré-équipe les sorts de départ pour que la barre d'actions ne soit pas vide
  if (def.slotLimit) c.slots = unlockedSkills(c).slice(0, def.slotLimit).map(s => s.id)
  return { ...c, hp: maxHp(c), mp: maxMp(c) }
}

export const unlockedSkills = (c: Character): Skill[] =>
  CLASSES[c.classId].skills.filter(s => s.unlockAt <= c.level && (s.group === 'base' || s.group === c.subclass))

/** Compétences affichées dans la barre d'actions du HUD. */
export function actionBar(c: Character): Skill[] {
  const unlocked = unlockedSkills(c)
  return CLASSES[c.classId].slotLimit ? unlocked.filter(s => c.slots.includes(s.id)) : unlocked
}

/** Ajoute de l'XP et applique les montées de niveau (+1 partout, +2 points, PV/PM restaurés). */
export function gainXp(c: Character, amount: number): { c: Character; gained: number; unlocked: Skill[] } {
  const before = unlockedSkills(c)
  const n = { ...c, attrs: { ...c.attrs }, xp: c.xp + Math.max(0, amount) }
  let gained = 0
  for (let cost = xpNeeded(n.level); cost && n.xp >= cost && n.level < 100; cost = xpNeeded(n.level)) {
    n.xp -= cost; n.level++; gained++
    for (const a of Object.keys(n.attrs) as Attr[]) n.attrs[a]++
    n.bonusPoints += 2
  }
  if (gained) { n.hp = maxHp(n); n.mp = maxMp(n) }
  return { c: n, gained, unlocked: unlockedSkills(n).filter(s => !before.includes(s)) }
}

/** Fin de tour : regen de 10 % du mana max, cooldowns −1. */
export function endTurnTick(c: Character): Character {
  const cooldowns: Record<string, number> = {}
  for (const [id, t] of Object.entries(c.cooldowns)) if (t > 1) cooldowns[id] = t - 1
  return { ...c, mp: Math.min(maxMp(c), c.mp + mpRegen(c)), cooldowns }
}

export const fullRest = (c: Character): Character => ({ ...c, hp: maxHp(c), mp: maxMp(c), cooldowns: {} })

/**
 * Lance la partie « dés » en tête d'une expression de fiche : "3d6 AoE", "2×1d4", "1d8+1d4 mag.", "10".
 * Renvoie null si l'expression ne commence pas par des dés (ex. "Bouclier 3d6", "50% PV max").
 */
export function rollDice(expr: string, rng = Math.random): { total: number; detail: string; rolls: number[] } | null {
  const m = expr.trim().match(/^(?:(\d+)\s*[x×]\s*)?(\d+d\d+(?:\s*\+\s*\d+d\d+)*|\d+$)/i)
  if (!m) return null
  const times = Math.min(int(m[1] ?? 1, 1, 20), 20)
  const rolls: number[] = []
  let flat = 0
  for (let t = 0; t < times; t++) {
    for (const part of m[2].split('+')) {
      const [n, sides] = part.trim().toLowerCase().split('d').map(Number)
      if (!sides) { flat += n; continue }
      for (let i = 0; i < Math.min(n, 100); i++) rolls.push(1 + Math.floor(rng() * Math.min(sides, 1000)))
    }
  }
  return { total: flat + rolls.reduce((a, b) => a + b, 0), detail: rolls.length ? `[${rolls.join(', ')}]` : '', rolls }
}

/** Ce qu'une compétence applique automatiquement à la cible, s'il y a lieu. */
export function skillEffect(s: Skill): { kind: 'dmg' | 'heal'; expr: string } | null {
  if (s.heal && !/bouclier|reçu|%/i.test(s.heal) && rollDice(s.heal)) return { kind: 'heal', expr: s.heal }
  if (s.dmg && !/bouclier|contre|%/i.test(s.dmg) && rollDice(s.dmg)) return { kind: 'dmg', expr: s.dmg }
  return null
}

function sanitizeItem(v: unknown): Item | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  const name = str(o.name, 60).trim()
  if (!name) return null
  const dice = (d: unknown) => (typeof d === 'string' && rollDice(d) ? str(d, 20) : undefined)
  const model = itemModel(typeof o.model === 'string' ? o.model : undefined)
  return {
    id: uid(), name, desc: str(o.desc, 200) || undefined, qty: int(o.qty, 1, 999, 1),
    // un objet à modèle 3D ne va que dans le slot de son modèle
    slot: model ? model.slot : typeof o.slot === 'string' && o.slot in SLOTS ? (o.slot as Slot) : undefined,
    hp: dice(o.hp), mp: dice(o.mp),
    ...(dice(o.dice) && { dice: dice(o.dice) }),
    ...(o.range !== undefined && o.range !== null && { range: int(o.range, 1, 30, 1) }),
    ...(model && { model: o.model as ItemModelId }),
  }
}
export { sanitizeItem }

const FICHE_SLOTS: Record<string, Slot> = {
  eq_head: 'casque', eq_torso: 'plastron', eq_legs: 'jambiere', eq_feet: 'botte',
  eq_acc1: 'bague', eq_acc2: 'collier', eq_mainD: 'mainD', eq_mainG: 'mainG',
}

/**
 * Valide et normalise une fiche importée. Accepte :
 *  - notre export JSON (clé `classId`) ;
 *  - un dump du localStorage d'une fiche HTML (`JSON.stringify(localStorage)` dans la console de la fiche).
 * Lève une erreur si la classe est inconnue.
 */
export function importCharacter(json: unknown): Character {
  if (!json || typeof json !== 'object') throw new Error('Fiche invalide')
  let o = json as Record<string, any>
  if (typeof o.hasSave === 'string') {
    // dump localStorage d'une fiche HTML → notre format
    const parse = (s: unknown) => { try { return JSON.parse(String(s)) } catch { return undefined } }
    const equipment: Record<string, unknown> = {}
    for (const [key, slot] of Object.entries(FICHE_SLOTS)) if (o[key]) equipment[slot] = { name: o[key], slot }
    o = {
      classId: o.hasSave.split('_')[1]?.toLowerCase(), name: o.char_name, level: o.char_lv, xp: o.char_xp,
      attrs: { for: o.attr_for, vit: o.attr_vit, agi: o.attr_agi, spi: o.attr_spi, int: o.attr_int, luk: o.attr_luk },
      bonusPoints: o.bonusPoints, subclass: o.chosenSubclass, hp: o.curHP, mp: o.curMP,
      cooldowns: parse(o.cooldowns), slots: parse(o.equippedSlots), equipment,
      inventory: String(o.inv_text ?? '').split('\n').map(name => ({ name })),
      gold: parseInt(o.inv_gold) || 0, atk: o.stat_atk,
    }
  }
  const def = CLASSES[o.classId as ClassId]
  if (!def) throw new Error(`Classe inconnue : ${str(o.classId, 20)}`)
  const base = newCharacter(def.id, o.name)
  const ids = new Set(def.skills.map(s => s.id))
  const c: Character = {
    ...base,
    level: int(o.level, 1, 100, 1), xp: int(o.xp, 0, 1e7, 0),
    attrs: Object.fromEntries((Object.keys(base.attrs) as Attr[]).map(a => [a, int(o.attrs?.[a], 0, 9999, base.attrs[a])])) as Record<Attr, number>,
    bonusPoints: int(o.bonusPoints, 0, 9999, 0),
    subclass: typeof o.subclass === 'string' && o.subclass in def.subclasses ? o.subclass : null,
    cooldowns: Object.fromEntries(Object.entries(o.cooldowns ?? {}).filter(([k]) => ids.has(k)).map(([k, v]) => [k, int(v, 0, 99)])),
    slots: (Array.isArray(o.slots) ? o.slots : base.slots).filter((s: unknown): s is string => typeof s === 'string' && ids.has(s)).slice(0, def.slotLimit),
    equipment: {},
    inventory: (Array.isArray(o.inventory) ? o.inventory : []).slice(0, 200).map(sanitizeItem).filter((i: Item | null): i is Item => !!i),
    gold: int(o.gold, 0, 1e9, 0),
    atk: typeof o.atk === 'string' && rollDice(o.atk) ? str(o.atk, 20) : base.atk,
    ...(o.actionsPerTurn !== undefined && { actionsPerTurn: int(o.actionsPerTurn, 1, 5, 1) }),
  }
  for (const slot of Object.keys(SLOTS) as Slot[]) {
    const item = sanitizeItem(o.equipment?.[slot])
    if (item?.model && item.slot !== slot) c.inventory.push(item) // modèle rangé dans le mauvais slot : retour au sac
    else if (item) c.equipment[slot] = { ...item, slot, qty: 1 }
  }
  c.hp = int(o.hp, 0, maxHp(c), maxHp(c))
  c.mp = int(o.mp, 0, maxMp(c), maxMp(c))
  return c
}
