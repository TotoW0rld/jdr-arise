// Moteur de partie : exécuté uniquement chez l'hôte, qui fait autorité. Les clients envoient des actions.
import {
  actionBar, defense, endTurnTick, fullRest, gainXp, importCharacter, maxHp, maxMp, maxPm, PM_BASE, power, ROLL_COOLDOWN_MS, rollDice, sanitizeItem, skillEffect, uid,
} from './rules'
import {
  ATTRS, CLASSES, DICE_SKINS, MOVE_MODES, PROPS, TORCH_RADIUS, VISION, type Attr, type Character, type Combat, type DiceSkin, type Fx, type GameState, type Item, type LogEntry, type MapDef,
  type MapMode, type MoveMode, type MapObject, type MapProp, type MapZone, type PropKind, type Role, type Slot, type Step, type Token, type Vision,
} from './types'
import { TILE, type TileDef } from './tiles'
import { presetOf } from './characters'
import { itemModel } from './items'
import { checkPath, pathCost } from './path'
import { cellDistance, skillRange, weaponOf } from './ranges'
import { forgetZones, lockedCells, mapZones, newRevealed, seenTokens, zonesNear } from './vision'

export type Action =
  // internes à l'hôte
  | { type: 'join'; playerId: string; name: string; role: Role }
  | { type: 'leave'; playerId: string }
  // joueur (sur son propre personnage)
  | { type: 'setCharacter'; character: unknown }
  | { type: 'patchChar'; name?: string; atk?: string }
  | { type: 'spendPoint'; attr: Attr }
  | { type: 'chooseSubclass'; id: string }
  | { type: 'toggleSlot'; skillId: string }
  | { type: 'useSkill'; skillId: string | null; targetId?: string } // null = attaque de base
  | { type: 'equip'; itemId: string }
  | { type: 'unequip'; slot: Slot }
  | { type: 'useItem'; itemId: string }
  | { type: 'dropItem'; itemId: string }
  | { type: 'roll'; sides: number; count: number; mod: number; label?: string; hidden?: boolean; adv?: 'avantage' | 'desavantage' } // adv : 1d20 seulement
  | { type: 'moveToken'; tokenId: string; x: number; y: number }
  | { type: 'moveAlong'; tokenId: string; path: [number, number][]; mode: MoveMode } // path : départ compris
  | { type: 'setLight'; tokenId: string; on: boolean }
  | { type: 'endTurn' }
  | { type: 'setModel'; tokenId?: string; model: string | null } // joueur : sa figurine ; MJ : celle du token visé
  | { type: 'setDiceSkin'; skin: DiceSkin } // skin de dés de l'émetteur (joueur ou MJ)
  | { type: 'rollInitiative' } // son initiative, pendant prepareCombat
  // MJ
  | { type: 'setRole'; playerId: string; role: Role }
  | { type: 'addMonster'; monster: { name: string; hp: number; init: number; xp: number; atk: string; model?: string }; x: number; y: number }
  | { type: 'removeToken'; tokenId: string }
  | { type: 'applyHp'; tokenId: string; delta: number }
  | { type: 'monsterAttack'; tokenId: string; targetId: string }
  | { type: 'startCombat' } // initiative tirée automatiquement pour tous
  | { type: 'prepareCombat' } // initiative saisie : demande aux joueurs
  | { type: 'setInitiative'; tokenId: string; value: number | null }
  | { type: 'rollInitiativeFor'; tokenId: string }
  | { type: 'beginCombat'; order?: string[] } // order : ordre choisi par le MJ, sinon tri décroissant
  | { type: 'cancelInitiative' }
  | { type: 'endCombat'; xp?: number }
  | { type: 'giveXp'; playerId: string; amount: number }
  | { type: 'allowSubclass'; playerId: string; allowed: boolean }
  | { type: 'giveItem'; playerId: string; item: unknown; equip?: boolean }
  | { type: 'rest' }
  | { type: 'addMap'; name: string; imageId: string | null; cols: number; rows: number; mode?: MapMode; props?: MapProp[]; tiles?: string[]; objects?: MapObject[]; explore?: boolean; zones?: MapZone[] }
  | { type: 'updateMap'; id: string; patch: { name?: string; cols?: number; rows?: number; vision?: Vision; fog?: boolean; mode?: MapMode; explore?: boolean } }
  | { type: 'setActiveMap'; id: string }
  | { type: 'removeMap'; id: string }
  | { type: 'fogPaint'; cells: number[]; reveal: boolean }
  | { type: 'fogAll'; reveal: boolean }
  | { type: 'paintProps'; cells: number[]; kind: PropKind | null } // null = retire
  | { type: 'setProps'; props: MapProp[] } // remplace tout le décor de la carte active
  | { type: 'paintTiles'; cells: number[]; id: string | null } // sol de la carte active, null = efface
  | { type: 'placeObject'; x: number; y: number; id: string; rot: number }
  | { type: 'removeObject'; x: number; y: number } // retire l'objet dont l'empreinte couvre (x, y)
  | { type: 'toggleLight'; x: number; y: number }
  | { type: 'setZone'; id: string; open: boolean | null } // carte active : true débloquée, false fermée, null verrouillée
  | { type: 'setQuest'; text: string }
  | { type: 'message'; to?: string; text: string }
  | { type: 'setScenario'; scenario: Step[] }

const MJ_ONLY = new Set<Action['type']>([
  'addMonster', 'removeToken', 'applyHp', 'monsterAttack', 'startCombat', 'prepareCombat', 'setInitiative', 'rollInitiativeFor', 'beginCombat', 'cancelInitiative', 'endCombat', 'giveXp', 'allowSubclass', 'giveItem', 'rest',
  'addMap', 'updateMap', 'setActiveMap', 'removeMap', 'fogPaint', 'fogAll', 'paintProps', 'setProps', 'paintTiles', 'placeObject', 'removeObject', 'toggleLight', 'setZone', 'setQuest', 'message', 'setScenario',
])

const num = (v: unknown, min: number, max: number) => Math.min(max, Math.max(min, Math.floor(Number(v)) || 0))
const txt = (v: unknown, max: number) => String(v ?? '').slice(0, max)
/** Id de figurine : `perso:<id>` d'un personnage prédéfini, ou id d'asset (chaîne courte non vide, existence non vérifiée, hors état) ; sinon undefined. */
const modelId = (v: unknown) => typeof v === 'string' && v && v.length <= 40 && (!v.startsWith('perso:') || presetOf(v)) ? v : undefined
const isMode = (v: unknown): v is MapMode => v === 'grille' || v === 'scene' || v === 'tuiles'

/** Plus grande taille (≤ `size`) d'un élément centré sur sa case (x, y) dont le bloc tient dans la grille ; 1 au bord. */
export const fitSize = (x: number, y: number, size: number, cols: number, rows: number) =>
  Math.max(1, Math.min(Math.floor(size) || 1, 2 * x + 1, 2 * (cols - x) - 1, 2 * y + 1, 2 * (rows - y) - 1))

/** Décor reçu du réseau : kind connu, case dans la grille, un seul par case (le dernier gagne), 2000 max. */
function cleanProps(list: unknown, cols: number, rows: number): MapProp[] {
  const byCell = new Map<number, MapProp>()
  if (Array.isArray(list)) for (const p of list.slice(0, 6400)) {
    const { x, y, kind, size } = p ?? {}
    if (Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < cols && y < rows && typeof kind === 'string' && Object.hasOwn(PROPS, kind))
      byCell.set(y * cols + x, { x, y, kind: kind as PropKind, ...(Number.isInteger(size) && size >= 2 && size <= 4 && fitSize(x, y, size, cols, rows) >= 2 ? { size: fitSize(x, y, size, cols, rows) } : {}) })
  }
  return [...byCell.values()].slice(0, 2000)
}

const tileDef = (id: unknown, kind: TileDef['kind']) => typeof id === 'string' && Object.hasOwn(TILE, id) && TILE[id].kind === kind ? TILE[id] : undefined

/** Cases (index y * cols + x) couvertes par un objet ; rot impair échange w et d. Sans def (id hors catalogue) : sa seule case. */
export function objectCells(o: MapObject, def: TileDef | undefined, cols: number): number[] {
  const [w, d] = !def ? [1, 1] : o.rot % 2 ? [def.d, def.w] : [def.w, def.d]
  const cells: number[] = []
  for (let dy = 0; dy < d; dy++) for (let dx = 0; dx < w; dx++) cells.push((o.y + dy) * cols + o.x + dx)
  return cells
}

/** Sols reçus (réseau, générateur) : longueur cols × rows, id de sol connu ou ''. */
export function cleanTiles(list: unknown, cols: number, rows: number): string[] {
  const a = Array.isArray(list) ? list : []
  return Array.from({ length: cols * rows }, (_, i) => tileDef(a[i], 'sol') ? a[i] as string : '')
}

/** Objet valide (id d'objet connu, rot entier ramené à 0–3, empreinte dans la grille hors de `taken`) ; réserve ses cases dans `taken`. */
export function fitObject(o: unknown, cols: number, rows: number, taken: Set<number>): MapObject | null {
  const { x, y, id, rot } = (o ?? {}) as Record<string, unknown>
  const def = tileDef(id, 'objet')
  if (!def || !Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(rot)) return null
  const obj: MapObject = { x: x as number, y: y as number, id: id as string, rot: (((rot as number) % 4) + 4) % 4 }
  const [w, d] = obj.rot % 2 ? [def.d, def.w] : [def.w, def.d]
  if (obj.x < 0 || obj.y < 0 || obj.x + w > cols || obj.y + d > rows) return null
  const cells = objectCells(obj, def, cols)
  if (cells.some(c => taken.has(c))) return null
  for (const c of cells) taken.add(c)
  return obj
}

/** Objets reçus (réseau, générateur) : garde les valides sans chevauchement, dans l'ordre, 2000 max. */
export function cleanObjects(list: unknown, cols: number, rows: number): MapObject[] {
  const taken = new Set<number>(), out: MapObject[] = []
  if (Array.isArray(list)) for (const o of list) {
    if (out.length >= 2000) break
    const ok = fitObject(o, cols, rows, taken)
    if (ok) out.push(ok)
  }
  return out
}

/** Cases (y * cols + x) interdites aux pions des joueurs, cartes en tuiles seulement : sous un objet `solid`, ou sol `water` sans objet `bridge`. */
export function blockedCells(map: MapDef): Set<number> {
  const out = new Set<number>(), bridges = new Set<number>()
  if (map.mode !== 'tuiles') return out
  for (const o of map.objects ?? []) {
    const def = TILE[o.id]
    // shortcut: couloirs et salle du donjon restent franchissables en entier (leurs murs internes ne bloquent pas), découper l'empreinte si ça gêne en jeu
    if (def?.solid || def?.bridge) for (const c of objectCells(o, def, map.cols)) (def.solid ? out : bridges).add(c)
  }
  map.tiles?.forEach((id, i) => { if (TILE[id]?.water && !bridges.has(i)) out.add(i) })
  return out
}

/** Zones reçues (réseau, générateur) : 64 max, id unique non vide ≤ 24 car., nom ≤ 40 (vide → id), 32 rectangles max rognés à la grille ; zone sans rectangle retirée. */
export function cleanZones(list: unknown, cols: number, rows: number): MapZone[] {
  const out: MapZone[] = [], ids = new Set<string>()
  if (Array.isArray(list)) for (const z of list) {
    if (out.length >= 64) break
    const { id, name, rects } = (z ?? {}) as Record<string, unknown>
    if (typeof id !== 'string' || !id || id.length > 24 || ids.has(id) || !Array.isArray(rects)) continue
    const kept: MapZone['rects'] = []
    for (const r of rects) {
      if (kept.length >= 32) break
      if (!Array.isArray(r) || r.length !== 4 || !r.every(Number.isInteger)) continue
      const [x, y, w, h] = r as number[]
      const x0 = Math.max(0, x), y0 = Math.max(0, y), x1 = Math.min(cols, x + w), y1 = Math.min(rows, y + h)
      if (w >= 1 && h >= 1 && x1 > x0 && y1 > y0) kept.push([x0, y0, x1 - x0, y1 - y0])
    }
    if (!kept.length) continue
    ids.add(id)
    out.push({ id, name: txt(name, 40) || id, rects: kept })
  }
  return out
}

function newMap(name: string, imageId: string | null, cols: number, rows: number): MapDef {
  cols = num(cols, 4, 100); rows = num(rows, 4, 100)
  return { id: uid(), name: txt(name, 40) || 'Carte', imageId, cols, rows, vision: 'jour', fog: false, revealed: newRevealed(cols, rows, false), lights: [] }
}

export function initialState(code: string, hostId: string): GameState {
  const map = newMap('Carte 1', null, 24, 16)
  return { code, hostId, players: {}, maps: [map], activeMapId: map.id, tokens: [], combat: null, quest: '', scenario: [], log: [], seq: 0 }
}

/** Ce qu'un joueur donné a le droit de recevoir : sans les notes MJ ni les messages privés des autres. */
export function viewFor(s: GameState, playerId: string): GameState {
  if (s.players[playerId]?.role === 'mj') return s
  // shortcut: les monstres, décor et objets cachés (brouillard, obscurité, zones verrouillées) restent dans l'état envoyé (masqués au rendu) ; filtrer ici si la triche devient un sujet.
  return { ...s, scenario: [], log: s.log.filter(l => !l.hidden && (!l.to || l.to === playerId)) }
}

export const activeMap = (s: GameState) => s.maps.find(m => m.id === s.activeMapId)!
export const tokenName = (s: GameState, t: Token) => t.monster?.name ?? s.players[t.playerId!]?.character?.name ?? '?'
export const tokenHp = (s: GameState, t: Token): [number, number] => {
  const c = t.playerId ? s.players[t.playerId]?.character : null
  return t.monster ? [t.monster.hp, t.monster.maxHp] : c ? [c.hp, maxHp(c)] : [0, 0]
}
export const activeTokenId = (s: GameState) => s.combat?.order[s.combat.turn]?.tokenId

export function reduce(state: GameState, action: Action, actorId: string): GameState {
  const s = structuredClone(state)
  const isHost = actorId === s.hostId
  const actor = s.players[actorId]
  const isMj = actor?.role === 'mj'
  let map = activeMap(s)

  const log = (kind: LogEntry['kind'], text: string, opts: Pick<LogEntry, 'to' | 'toast' | 'dice' | 'hidden' | 'fx'> = {}) => {
    s.log.push({ id: ++s.seq, kind, text, ...opts })
    if (s.log.length > 80) s.log.splice(0, s.log.length - 80)
  }
  const deny = (text: string) => { log('system', text, { to: actorId, toast: true }); return s }
  const fx = (t: Token | undefined, f: Fx) => t ? { fx: [{ tokenId: t.id, fx: f }] } : {}
  const tokenOn = (id?: string) => s.tokens.find(t => t.id === id && t.mapId === map.id)
  const freeCell = () => {
    // on part du centre de la carte : le coin (0,0) est souvent caché par l'interface ou le brouillard
    const n = map.cols * map.rows, start = Math.floor(map.rows / 2) * map.cols + Math.floor(map.cols / 2), blocked = blockedCells(map)
    for (let k = 0; k < n; k++) {
      const i = (start + k) % n, x = i % map.cols, y = Math.floor(i / map.cols)
      if (!blocked.has(i) && !s.tokens.some(t => t.mapId === map.id && t.x === x && t.y === y)) return { x, y }
    }
    return { x: 0, y: 0 }
  }
  /** Chaque joueur doté d'une fiche a un token, toujours sur la carte active. */
  const placePlayers = () => {
    for (const p of Object.values(s.players)) {
      if (!p.character) continue
      const t = s.tokens.find(t => t.playerId === p.id)
      if (!t) s.tokens.push({ id: uid(), mapId: map.id, ...freeCell(), light: 0, playerId: p.id })
      else if (t.mapId !== map.id) Object.assign(t, { mapId: map.id }, freeCell())
    }
    unlockAround(map)
  }
  /** Exploration : débloque (pour toujours) les zones verrouillées proches d'un pion de joueur de la carte `m`. */
  function unlockAround(m: MapDef) {
    const zones = mapZones(m)
    if (!zones.length) return
    // ids calculés avant toute mutation, puis caches oubliés : aucune lecture périmée de lockedCells
    const ids = new Set(s.tokens.filter(t => t.playerId && t.mapId === m.id).flatMap(t => zonesNear(m, t.x, t.y)))
    if (!ids.size) return
    m.unlocked = { ...m.unlocked }
    for (const id of ids) { m.unlocked[id] = true; log('system', `Zone découverte : ${zones.find(z => z.id === id)!.name}`) }
    forgetZones(m)
  }
  /** Applique un delta de PV final (dégâts < 0, soins > 0), journalise, tient la cagnotte d'XP du combat. */
  const changeHp = (t: Token, delta: number) => {
    const [before, max] = tokenHp(s, t)
    const after = Math.min(max, Math.max(0, before + delta))
    if (t.monster) {
      t.monster.hp = after
      if (s.combat && before > 0 !== after > 0) s.combat.xpPool = Math.max(0, s.combat.xpPool + (after > 0 ? -1 : 1) * t.monster.xp)
    } else s.players[t.playerId!].character!.hp = after
    const name = tokenName(s, t)
    if (after < before) log('hp', `${name} subit ${before - after} dégâts${after === 0 ? ' — à terre !' : ''}`, { toast: !!t.playerId && after === 0, ...fx(t, 'hit') })
    else if (after > before) log('hp', `${name} récupère ${after - before} PV`)
  }
  const grantXp = (playerId: string, amount: number) => {
    const p = s.players[playerId]
    if (!p?.character || amount <= 0) return
    const oldLevel = p.character.level
    const { c, gained, unlocked } = gainXp(p.character, amount)
    p.character = c
    log('system', `${c.name} gagne ${amount} XP`, { to: playerId, toast: true })
    if (!gained) return
    log('system', `${c.name} atteint le NIVEAU ${c.level} ! +${gained * 2} points d'évolution`, { toast: true })
    for (const sk of unlocked) log('system', `Compétence débloquée : ${sk.icon} ${sk.name}`, { to: playerId, toast: true })
    const unlockAt = CLASSES[c.classId].subclassUnlockLevel
    if (unlockAt && !c.subclass && oldLevel < unlockAt && c.level >= unlockAt) log('system', 'Voie de spécialisation disponible — ouvrez votre fiche', { to: playerId, toast: true })
  }
  const advanceTurn = () => {
    const cb = s.combat!
    const cur = tokenOn(cb.order[cb.turn]?.tokenId)
    if (cur?.playerId) { const p = s.players[cur.playerId]; if (p.character) p.character = endTurnTick(p.character) }
    for (let i = 0; i < cb.order.length; i++) {
      cb.turn++
      if (cb.turn >= cb.order.length) { cb.turn = 0; cb.round++ }
      const t = tokenOn(cb.order[cb.turn].tokenId)
      if (t && tokenHp(s, t)[0] > 0) { refillPm(); log('system', `Tour de ${tokenName(s, t)} (round ${cb.round})`, { to: t.playerId, toast: !!t.playerId }); return }
    }
  }
  /** PM max d'un token en combat : maxPm de la fiche, PM_BASE pour un monstre. */
  const pmMax = (t: Token) => { const pc = t.playerId ? s.players[t.playerId]?.character : null; return pc ? maxPm(pc) : PM_BASE }
  /** Début de tour : le token actif retrouve tous ses PM. */
  const refillPm = () => {
    const t = tokenOn(activeTokenId(s))
    if (s.combat && t) { s.combat.pm = { ...s.combat.pm, [t.id]: pmMax(t) }; s.combat.acts = { ...s.combat.acts, [t.id]: 0 } }
  }
  /** Bonus d'initiative : ⌊AGI / 10⌋ (joueur), `init` (monstre). */
  const initMod = (t: Token) => { const pc = t.playerId ? s.players[t.playerId]?.character : null; return pc ? Math.floor(pc.attrs.agi / 10) : t.monster?.init ?? 0 }
  /** Combattants de la carte active : joueurs avec fiche (même à 0 PV : leur tour est sauté, un soin les remet dans la boucle), monstres vivants. */
  const fighters = () => s.tokens.filter(t => t.mapId === map.id && (t.playerId ? !!s.players[t.playerId]?.character : tokenHp(s, t)[0] > 0))
  /** Jet d'initiative journalisé (dés visibles), enregistré dans s.initiative. */
  const rollInit = (t: Token) => {
    const r = rollDice('1d20')!.total, mod = initMod(t)
    s.initiative!.entries[t.id] = r + mod
    log('roll', `${tokenName(s, t)} lance l'initiative : 1d20${mod ? (mod > 0 ? `+${mod}` : mod) : ''} → ${r + mod}`, { dice: { sides: 20, values: [r], mod, ...(actor?.diceSkin && { skin: actor.diceSkin }) } })
  }
  /** Démarre le combat dans cet ordre : le premier combattant debout commence. */
  const begin = (order: Combat['order']) => {
    const first = order.findIndex(o => tokenHp(s, tokenOn(o.tokenId)!)[0] > 0)
    if (first < 0) return deny('Aucun combattant sur la carte')
    s.combat = { order, turn: first, round: 1, xpPool: 0 }
    delete s.initiative
    refillPm()
    log('system', `Combat engagé ! Initiative : ${order.map(o => `${tokenName(s, tokenOn(o.tokenId)!)} (${o.init})`).join(' › ')}`, { toast: true })
    return s
  }
  const giveItem = (c: Character, item: Item) => {
    const same = c.inventory.find(i => i.name === item.name && i.slot === item.slot && i.hp === item.hp && i.mp === item.mp && i.dice === item.dice && i.range === item.range)
    if (same) same.qty += item.qty
    else c.inventory.push(item)
  }
  const takeOne = (c: Character, itemId: string): Item | undefined => {
    const item = c.inventory.find(i => i.id === itemId)
    if (!item) return
    if (--item.qty <= 0) c.inventory = c.inventory.filter(i => i !== item)
    return { ...item, id: uid(), qty: 1 }
  }

  // ─── contrôle des droits (l'hôte ne fait confiance à aucun client) ───
  if (action.type === 'join' || action.type === 'leave') { if (!isHost) return state }
  else if (!actor) return state
  else if (action.type === 'setRole') { if (!isHost && !isMj) return state }
  else if (MJ_ONLY.has(action.type) && !isMj) return state

  const c = actor?.character ?? null

  switch (action.type) {
    case 'join': {
      const existing = s.players[action.playerId]
      const name = txt(action.name, 24).trim() || 'Joueur'
      if (existing) Object.assign(existing, { name, connected: true })
      else {
        const mjTaken = Object.values(s.players).some(p => p.role === 'mj')
        s.players[action.playerId] = { id: action.playerId, name, role: action.role === 'mj' && !mjTaken ? 'mj' : 'joueur', character: null, connected: true }
      }
      placePlayers() // une sauvegarde reprise peut avoir laissé un token sur une ancienne carte
      log('system', `${name} a rejoint la partie`)
      break
    }
    case 'leave':
      if (s.players[action.playerId]) { s.players[action.playerId].connected = false; log('system', `${s.players[action.playerId].name} s'est déconnecté`) }
      break
    case 'setModel': {
      const model = modelId(action.model)
      if (action.model !== null && !model) break
      // un joueur ne change que sa propre figurine : tokenId ignoré
      const t = isMj && action.tokenId ? s.tokens.find(t => t.id === action.tokenId) : undefined
      if (isMj && action.tokenId && !t) break
      const target: { model?: string } | undefined = t ? t.monster ?? s.players[t.playerId!] : actor
      if (!target) break
      if (model) target.model = model
      else delete target.model
      break
    }
    case 'setDiceSkin': {
      if (!actor || !Object.hasOwn(DICE_SKINS, action.skin)) break
      if (action.skin === 'classique') delete actor.diceSkin
      else actor.diceSkin = action.skin
      break
    }
    case 'setRole':
      // la partie garde toujours un MJ (sinon plus personne ne peut rendre le rôle) ; l'hôte peut toujours se renommer MJ (droit vérifié plus haut)
      if (action.role === 'joueur' && s.players[action.playerId]?.role === 'mj' && !Object.values(s.players).some(p => p.role === 'mj' && p.id !== action.playerId)) return deny('Il faut au moins un MJ')
      if (s.players[action.playerId] && (action.role === 'mj' || action.role === 'joueur')) {
        s.players[action.playerId].role = action.role
        log('system', `${s.players[action.playerId].name} est maintenant ${action.role === 'mj' ? 'Maître du Jeu' : 'Joueur'}`, { toast: true })
      }
      break

    case 'setCharacter':
      try { actor.character = importCharacter(action.character) } catch (e) { return deny((e as Error).message) }
      placePlayers()
      log('system', `${actor.name} incarne ${actor.character.name} (${CLASSES[actor.character.classId].nom})`)
      break
    case 'patchChar':
      if (!c) break
      if (action.name?.trim()) c.name = txt(action.name, 30)
      if (action.atk && rollDice(action.atk)) c.atk = txt(action.atk, 20)
      break
    case 'spendPoint':
      if (!c || c.bonusPoints <= 0 || !(action.attr in ATTRS)) break
      c.attrs[action.attr]++; c.bonusPoints--
      break
    case 'chooseSubclass': {
      if (!c) break
      const def = CLASSES[c.classId]
      if (c.subclass || !def.subclasses[action.id] || c.level < def.subclassUnlockLevel) break
      if (!c.subclassAllowed) return deny('Le MJ doit d\'abord autoriser ta spécialisation')
      c.subclass = action.id // choix définitif, comme sur la fiche
      log('system', `${c.name} choisit la voie ${def.subclasses[action.id].name}`, { toast: true })
      break
    }
    case 'toggleSlot': {
      if (!c) break
      const def = CLASSES[c.classId]
      if (c.slots.includes(action.skillId)) c.slots = c.slots.filter(id => id !== action.skillId)
      else if (c.slots.length >= def.slotLimit) return deny('Aucun emplacement libre')
      else if (def.skills.some(sk => sk.id === action.skillId && sk.unlockAt <= c.level)) c.slots.push(action.skillId)
      break
    }
    case 'useSkill': {
      if (!c) break
      const self = tokenOn(s.tokens.find(t => t.playerId === actorId)?.id)
      const skill = action.skillId === null ? null : actionBar(c).find(sk => sk.id === action.skillId)
      if (skill === undefined) break
      // en combat, un joueur agit à son tour, dans sa limite d'actions (attaque de base ou compétence) ; le MJ n'est pas limité
      const acts = s.combat && self ? s.combat.acts?.[self.id] ?? 0 : 0
      if (s.combat && !isMj && (!self || activeTokenId(s) !== self.id)) return deny("Ce n'est pas ton tour")
      if (s.combat && !isMj && acts >= (c.actionsPerTurn ?? 1)) return deny("Plus d'action ce tour")
      if (skill && c.cooldowns[skill.id] > 0) return deny(`${skill.name} : encore ${c.cooldowns[skill.id]} tour(s)`)
      if (skill && c.mp < skill.cost) return deny('Mana insuffisant')
      const weapon = weaponOf(c)
      const effect = skill ? skillEffect(skill) : { kind: 'dmg' as const, expr: weapon?.dice ?? c.atk }
      const target = effect ? tokenOn(action.targetId) ?? (effect.kind === 'heal' ? self : undefined) : undefined
      if (effect?.kind === 'dmg' && !target) return deny('Choisis une cible')
      const range = skillRange(c, action.skillId)
      if (!isMj && target && self && cellDistance(self, target) > range) return deny(`Hors de portée (${range} case${range > 1 ? 's' : ''})`)
      if (skill) { c.mp -= skill.cost; c.cooldowns[skill.id] = skill.cd }
      if (s.combat && self) s.combat.acts = { ...s.combat.acts, [self.id]: acts + 1 }
      const label = skill ? `${skill.icon} ${skill.name}` : `⚔️ Attaque${weapon?.dice ? ` (${weapon.name})` : ''}`
      const cost = skill ? ` (−${skill.cost} MP, CD ${skill.cd}T)` : ''
      const armed = [c.equipment.mainD, c.equipment.mainG].some(i => i && itemModel(i.model)?.kind !== 'bouclier') // objet sans modèle = arme
      const anim = fx(self, skill ? 'spell' : armed ? 'attack' : 'punch')
      if (!effect) { log('skill', `${c.name} utilise ${label} — ${skill!.effect ?? skill!.dmg ?? skill!.heal ?? ''}${cost}`, anim); break }
      const roll = rollDice(effect.expr)!
      const total = roll.total + power(c)
      const extra = skill?.effect ? ` · ${skill.effect}` : ''
      log('skill', `${c.name} — ${label} : ${effect.expr} → ${total} ${roll.detail}${power(c) ? `+${power(c)}` : ''}${target ? ` sur ${tokenName(s, target)}` : ''}${extra}${cost}`, anim)
      if (!target) break
      if (effect.kind === 'heal') changeHp(target, total)
      else {
        const tc = target.playerId ? s.players[target.playerId]?.character : null
        changeHp(target, -Math.max(0, total - (tc ? defense(tc) : 0)))
      }
      break
    }
    case 'equip': {
      const src = c?.inventory.find(i => i.id === action.itemId)
      if (!c || !src?.slot) break
      const item = takeOne(c, action.itemId)!
      const prev = c.equipment[src.slot]
      if (prev) giveItem(c, prev)
      c.equipment[src.slot] = item
      break
    }
    case 'unequip': {
      const item = c?.equipment[action.slot]
      if (!c || !item) break
      delete c.equipment[action.slot]
      giveItem(c, item)
      break
    }
    case 'useItem': {
      const src = c?.inventory.find(i => i.id === action.itemId)
      if (!c || !src || (!src.hp && !src.mp)) break
      const item = takeOne(c, action.itemId)!
      const hp = item.hp ? rollDice(item.hp)!.total : 0
      const mp = item.mp ? rollDice(item.mp)!.total : 0
      c.hp = Math.min(maxHp(c), c.hp + hp); c.mp = Math.min(maxMp(c), c.mp + mp)
      log('skill', `${c.name} utilise ${item.name}${hp ? ` : +${hp} PV` : ''}${mp ? ` : +${mp} MP` : ''}`, fx(tokenOn(s.tokens.find(t => t.playerId === actorId)?.id), 'interact'))
      break
    }
    case 'dropItem':
      if (c) c.inventory = c.inventory.filter(i => i.id !== action.itemId)
      break
    case 'roll': {
      const now = Date.now()
      // horloge de l'hôte ; une horloge qui recule ne bloque pas
      if (actor.rolledAt !== undefined && actor.rolledAt <= now && now - actor.rolledAt < ROLL_COOLDOWN_MS) return deny('Attends avant de relancer')
      actor.rolledAt = now
      const sides = num(action.sides, 2, 1000), count = num(action.count, 1, 20), mod = num(action.mod, -999, 999)
      const adv = count === 1 && sides === 20 && (action.adv === 'avantage' || action.adv === 'desavantage') ? action.adv : undefined
      const r = rollDice(`${adv ? 2 : count}d${sides}`)!
      const who = c?.name ?? actor.name
      const hidden = isMj && action.hidden === true // un joueur ne peut pas cacher son jet : drapeau ignoré
      const modTxt = mod ? (mod > 0 ? `+${mod}` : `${mod}`) : ''
      const head = `${hidden ? '(caché) ' : ''}${who} lance ${count}d${sides}${modTxt}${action.label ? ` (${txt(action.label, 30)})` : ''}`
      const [a, b] = r.rolls
      // avantage : meilleur des 2 d20, désavantage : le pire ; à égalité le premier
      const kept = adv && ((adv === 'avantage') === (a >= b) ? 0 : 1)
      const text = adv ? `${head} — ${adv === 'avantage' ? 'avantage' : 'désavantage'} : ${a} / ${b} → ${r.rolls[kept as number]}${mod ? ` (${modTxt} = ${r.rolls[kept as number] + mod})` : ''}`
        : `${head} → ${r.total + mod} ${count > 1 || mod ? r.detail : ''}`
      log('roll', text, { dice: { sides, values: r.rolls, mod, ...(actor.diceSkin && { skin: actor.diceSkin }), ...(adv && { kept: kept as number }) }, ...(hidden && { to: actorId, hidden: true as const }) })
      break
    }
    case 'moveToken': {
      const t = tokenOn(action.tokenId)
      if (!t || (!isMj && t.playerId !== actorId)) break
      const x = num(action.x, 0, map.cols - 1), y = num(action.y, 0, map.rows - 1)
      if (!isMj && lockedCells(map)?.[y * map.cols + x]) return deny('Zone inexplorée') // avant le blocage : ne trahit pas un objet plein d'une zone cachée
      if (!isMj && blockedCells(map).has(y * map.cols + x)) return deny('Case infranchissable') // le MJ peut forcer
      if (!isMj && s.combat) return deny('En combat, cliquez une case : le chemin coûte des PM') // le glisser n'est ni compté ni limité au tour
      t.x = x; t.y = y
      delete t.walk
      if (t.playerId) unlockAround(map)
      break
    }
    case 'moveAlong': {
      const t = tokenOn(action.tokenId)
      if (!t || (!isMj && t.playerId !== actorId)) break
      if (!Object.hasOwn(MOVE_MODES, action.mode)) return deny('Mode de déplacement inconnu')
      // joueur : seuls les pions qu'il voit refusent le chemin ; un pion caché l'arrête plus loin, sans le trahir
      const err = checkPath(map, seenTokens(map, s.tokens, actorId, isMj), action.path, { tokenId: t.id, isMj })
      if (err) return deny(err)
      const mine = s.combat && activeTokenId(s) === t.id, left = s.combat?.pm?.[t.id] ?? pmMax(t)
      if (s.combat && !isMj && !mine) return deny("Ce n'est pas ton tour")
      if (mine && !isMj && pathCost(action.path, action.mode) > left) return deny(`Pas assez de PM (${left} restant${left > 1 ? 's' : ''})`) // budget : chemin demandé
      const occupied = new Set(s.tokens.filter(o => o.mapId === map.id && o.id !== t.id).map(o => o.y * map.cols + o.x))
      const stop = action.path.findIndex(([x, y]) => occupied.has(y * map.cols + x)) // −1 : chemin libre (pour le MJ, checkPath a déjà refusé)
      const path = action.path.slice(0, stop < 0 ? undefined : stop).map(([x, y]) => [x, y] as [number, number])
      if (path.length < 2) return state // bloqué dès la première case : rien ne se passe
      if (mine) s.combat!.pm = { ...s.combat!.pm, [t.id]: Math.max(0, left - pathCost(path, action.mode)) } // cases parcourues seulement ; le MJ n'est pas limité, jamais sous 0
      ;[t.x, t.y] = path[path.length - 1]
      t.walk = { path, mode: action.mode, seq: (t.walk?.seq ?? 0) + 1 }
      if (action.mode === 'silence' && !isMj) log('system', `${tokenName(s, t)} avance en marche silencieuse`, { hidden: true })
      if (path.length < action.path.length) log('system', 'Déplacement interrompu', { to: actorId, toast: true }) // neutre : ni qui ni pourquoi
      if (t.playerId) unlockAround(map)
      break
    }
    case 'setLight': {
      const t = tokenOn(action.tokenId)
      if (!t || (!isMj && t.playerId !== actorId)) break
      t.light = action.on ? TORCH_RADIUS : 0
      break
    }
    case 'endTurn': {
      if (s.combat) {
        const cur = tokenOn(activeTokenId(s))
        if (!isMj && cur?.playerId !== actorId) return deny("Ce n'est pas ton tour")
        advanceTurn()
      } else if (c) {
        actor.character = endTurnTick(c)
        log('system', `${c.name} termine son tour (+${actor.character.mp - c.mp} MP)`)
      }
      break
    }

    case 'addMonster': {
      const m = action.monster
      const hp = num(m.hp, 1, 99999)
      s.tokens.push({
        id: uid(), mapId: map.id, x: num(action.x, 0, map.cols - 1), y: num(action.y, 0, map.rows - 1), light: 0,
        monster: { name: txt(m.name, 30).trim() || 'Monstre', hp, maxHp: hp, init: num(m.init, -20, 50), xp: num(m.xp, 0, 1e6), atk: rollDice(String(m.atk)) ? txt(m.atk, 20) : '1d6',
          ...(modelId(m.model) && { model: modelId(m.model) }) },
      })
      break
    }
    case 'removeToken': {
      const t = tokenOn(action.tokenId)
      if (!t?.monster) break // les tokens joueurs suivent leur fiche
      s.tokens = s.tokens.filter(x => x !== t)
      if (s.combat) {
        const i = s.combat.order.findIndex(o => o.tokenId === t.id)
        const wasTurn = i === s.combat.turn
        if (i >= 0) { s.combat.order.splice(i, 1); if (i < s.combat.turn) s.combat.turn--; if (s.combat.turn >= s.combat.order.length) s.combat.turn = 0 }
        if (!s.combat.order.length) s.combat = null
        else if (wasTurn) refillPm() // le tour passe au suivant
      }
      break
    }
    case 'applyHp': {
      const t = tokenOn(action.tokenId)
      if (t) changeHp(t, num(action.delta, -99999, 99999))
      break
    }
    case 'monsterAttack': {
      const t = tokenOn(action.tokenId), target = tokenOn(action.targetId)
      if (!t?.monster || !target) break
      const r = rollDice(t.monster.atk)!
      const tc = target.playerId ? s.players[target.playerId]?.character : null
      const def = tc ? defense(tc) : 0
      log('skill', `${t.monster.name} attaque ${tokenName(s, target)} : ${t.monster.atk} → ${r.total} ${r.detail}${def ? ` −${def} DEF` : ''}`, fx(t, 'attack'))
      changeHp(target, -Math.max(0, r.total - def))
      break
    }
    case 'startCombat':
      if (s.combat) return deny('Combat déjà en cours')
      return begin(fighters().map(t => ({ tokenId: t.id, init: rollDice('1d20')!.total + initMod(t) })).sort((a, b) => b.init - a.init))
    case 'prepareCombat': {
      if (s.combat) return deny('Combat déjà en cours')
      const list = fighters()
      if (!list.length) return deny('Aucun combattant sur la carte')
      s.initiative = { entries: Object.fromEntries(list.map(t => [t.id, null])) }
      for (const t of list) if (t.playerId) log('system', 'Lance ton initiative', { to: t.playerId, toast: true })
      break
    }
    case 'rollInitiative': {
      const t = s.tokens.find(t => t.playerId === actorId)
      if (!s.initiative || !t || !Object.hasOwn(s.initiative.entries, t.id)) return deny("Pas d'initiative à lancer")
      if (s.initiative.entries[t.id] !== null) return deny('Initiative déjà lancée')
      rollInit(t)
      break
    }
    case 'rollInitiativeFor': {
      const t = s.tokens.find(t => t.id === action.tokenId)
      if (!s.initiative || !t || !Object.hasOwn(s.initiative.entries, t.id)) return state
      rollInit(t)
      break
    }
    case 'setInitiative':
      if (!s.initiative || !Object.hasOwn(s.initiative.entries, action.tokenId)) return state
      s.initiative.entries[action.tokenId] = action.value === null ? null : num(action.value, -99, 999)
      break
    case 'cancelInitiative':
      if (!s.initiative) return state
      delete s.initiative
      break
    case 'beginCombat': {
      if (!s.initiative) return state
      if (s.combat) return deny('Combat déjà en cours')
      const e = s.initiative.entries
      // valeur manquante = tirée automatiquement ; pion disparu de la carte active = retiré
      const order = Object.keys(e).filter(id => tokenOn(id)).map(id => ({ tokenId: id, init: e[id] ?? rollDice('1d20')!.total + initMod(tokenOn(id)!) }))
        .sort((a, b) => b.init - a.init)
      if (Array.isArray(action.order)) { // ordre du MJ (tri stable : les pions absents de sa liste gardent le tri décroissant, à la fin)
        const rank = new Map(action.order.map((id, i) => [id, i]))
        order.sort((a, b) => (rank.get(a.tokenId) ?? 1e9) - (rank.get(b.tokenId) ?? 1e9))
      }
      return begin(order)
    }
    case 'endCombat': {
      if (!s.combat) break
      const xp = num(action.xp ?? s.combat.xpPool, 0, 1e7)
      const fighters = s.combat.order.map(o => s.tokens.find(t => t.id === o.tokenId)?.playerId).filter((id): id is string => !!id && !!s.players[id]?.character)
      const share = fighters.length ? Math.floor(xp / fighters.length) : 0
      s.combat = null
      s.tokens = s.tokens.filter(t => !(t.monster && t.mapId === map.id && t.monster.hp <= 0))
      log('system', `Combat terminé — ${xp} XP répartis entre ${fighters.length} participant(s)`, { toast: true })
      for (const id of fighters) grantXp(id, share)
      break
    }
    case 'giveXp':
      grantXp(action.playerId, num(action.amount, 0, 1e7))
      break
    case 'allowSubclass': {
      const target = s.players[action.playerId]?.character
      if (!target) break
      target.subclassAllowed = !!action.allowed
      log('system', action.allowed ? 'Le MJ t\'autorise à choisir ta spécialisation' : 'Le MJ retire l\'autorisation de spécialisation', { to: action.playerId, toast: true })
      break
    }
    case 'giveItem': {
      const target = s.players[action.playerId]?.character
      const item = sanitizeItem(action.item)
      if (!target || !item) return deny('Objet ou destinataire invalide')
      if (action.equip && item.slot) {
        const prev = target.equipment[item.slot]
        if (prev) giveItem(target, prev)
        target.equipment[item.slot] = { ...item, qty: 1 }
      } else giveItem(target, item)
      log('system', `${target.name} reçoit ${item.qty > 1 ? `${item.qty}× ` : ''}${item.name}${action.equip && item.slot ? ' (équipé)' : ''}`, { toast: true })
      break
    }
    case 'rest':
      for (const p of Object.values(s.players)) if (p.character) p.character = fullRest(p.character)
      log('system', 'Repos long — PV/MP restaurés, cooldowns réinitialisés', { toast: true })
      break

    case 'addMap': {
      // n'active pas la carte : le MJ passe ensuite par setActiveMap
      const tuiles = action.mode === 'tuiles' // une carte en tuiles n'a pas d'image
      const m = newMap(action.name, action.imageId && !tuiles ? txt(action.imageId, 40) : null, action.cols, action.rows)
      if (isMode(action.mode)) m.mode = action.mode
      if (action.props !== undefined) m.props = cleanProps(action.props, m.cols, m.rows)
      if (action.tiles !== undefined) m.tiles = cleanTiles(action.tiles, m.cols, m.rows)
      if (action.objects !== undefined) m.objects = cleanObjects(action.objects, m.cols, m.rows)
      if (action.explore === true) { m.explore = true; m.unlocked = {} }
      if (action.zones !== undefined) m.zones = cleanZones(action.zones, m.cols, m.rows)
      s.maps.push(m)
      break
    }
    case 'updateMap': {
      const m = s.maps.find(m => m.id === action.id)
      if (!m) break
      const p = action.patch
      if (p.name !== undefined) m.name = txt(p.name, 40) || m.name
      if (p.vision && p.vision in VISION) m.vision = p.vision
      if (typeof p.fog === 'boolean') m.fog = p.fog
      if (isMode(p.mode)) m.mode = p.mode
      const exploreOn = p.explore === true && !m.explore
      if (typeof p.explore === 'boolean') m.explore = p.explore
      if (p.cols !== undefined || p.rows !== undefined) {
        const oldCols = m.cols
        m.cols = num(p.cols ?? m.cols, 4, 100); m.rows = num(p.rows ?? m.rows, 4, 100)
        // sols gardés aux mêmes (x, y), nouvelles cases vides ; objets qui ne tiennent plus retirés
        if (m.tiles) { const old = m.tiles; m.tiles = cleanTiles(Array.from({ length: m.cols * m.rows }, (_, i) => i % m.cols < oldCols ? old[Math.floor(i / m.cols) * oldCols + i % m.cols] : ''), m.cols, m.rows) }
        if (m.objects) m.objects = cleanObjects(m.objects, m.cols, m.rows)
        m.revealed = newRevealed(m.cols, m.rows, false)
        m.lights = m.lights.filter(l => l.x < m.cols && l.y < m.rows)
        if (m.props) m.props = m.props.filter(d => d.x < m.cols && d.y < m.rows)
        if (m.zones) m.zones = cleanZones(m.zones, m.cols, m.rows) // unlocked gardé
        for (const t of s.tokens) if (t.mapId === m.id) { t.x = Math.min(t.x, m.cols - 1); t.y = Math.min(t.y, m.rows - 1) }
      }
      if (exploreOn) unlockAround(m)
      break
    }
    case 'setActiveMap':
      if (!s.maps.some(m => m.id === action.id) || action.id === s.activeMapId) break
      if (s.combat) return deny('Terminez le combat avant de changer de carte')
      s.activeMapId = action.id
      map = activeMap(s) // placePlayers et freeCell visent la nouvelle carte
      placePlayers()
      log('system', `Nouvelle carte : ${activeMap(s).name}`, { toast: true })
      break
    case 'removeMap':
      if (s.maps.length <= 1 || action.id === s.activeMapId) return deny('Impossible de supprimer la carte active')
      s.maps = s.maps.filter(m => m.id !== action.id)
      s.tokens = s.tokens.filter(t => t.mapId !== action.id)
      break
    case 'fogPaint': {
      if (!Array.isArray(action.cells)) break
      const cells = map.revealed.split('')
      for (const i of action.cells.slice(0, 10000)) if (Number.isInteger(i) && i >= 0 && i < cells.length) cells[i] = action.reveal ? '1' : '0'
      map.revealed = cells.join('')
      break
    }
    case 'fogAll':
      map.revealed = newRevealed(map.cols, map.rows, !!action.reveal)
      break
    case 'paintProps': {
      if (!Array.isArray(action.cells) || (action.kind !== null && !Object.hasOwn(PROPS, String(action.kind)))) break
      const n = map.cols * map.rows
      const byCell = new Map((map.props ?? []).map(d => [d.y * map.cols + d.x, d]))
      for (const i of action.cells.slice(0, 10000)) if (Number.isInteger(i) && i >= 0 && i < n) {
        if (action.kind) byCell.set(i, { x: i % map.cols, y: Math.floor(i / map.cols), kind: action.kind })
        else byCell.delete(i)
      }
      map.props = [...byCell.values()]
      break
    }
    case 'setProps':
      map.props = cleanProps(action.props, map.cols, map.rows)
      break
    case 'paintTiles': {
      if (!Array.isArray(action.cells) || (action.id !== null && !tileDef(action.id, 'sol'))) return state
      const tiles = cleanTiles(map.tiles, map.cols, map.rows)
      for (const i of action.cells.slice(0, 10000)) if (Number.isInteger(i) && i >= 0 && i < tiles.length) tiles[i] = action.id ?? ''
      map.tiles = tiles
      break
    }
    case 'placeObject': {
      const objects = map.objects ?? []
      if (objects.length >= 2000) return state
      const taken = new Set(objects.flatMap(o => objectCells(o, TILE[o.id], map.cols)))
      const o = fitObject(action, map.cols, map.rows, taken)
      if (!o) return state
      map.objects = [...objects, o]
      break
    }
    case 'removeObject': {
      const { x, y } = action
      if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x >= map.cols) return state
      const objects = map.objects ?? []
      const hit = objects.findIndex(o => objectCells(o, TILE[o.id], map.cols).includes(y * map.cols + x))
      if (hit < 0) return state
      map.objects = objects.filter((_, k) => k !== hit)
      break
    }
    case 'toggleLight': {
      const x = num(action.x, 0, map.cols - 1), y = num(action.y, 0, map.rows - 1)
      const had = map.lights.length
      map.lights = map.lights.filter(l => l.x !== x || l.y !== y)
      if (map.lights.length === had) map.lights.push({ x, y, radius: TORCH_RADIUS })
      break
    }
    case 'setZone': {
      // pas de déblocage immédiat après un reverrouillage (null) : il attend le prochain déplacement d'un pion
      if (!mapZones(map).some(z => z.id === action.id) || (action.open !== null && typeof action.open !== 'boolean')) return state
      map.unlocked = { ...map.unlocked }
      if (action.open === null) delete map.unlocked[action.id]
      else map.unlocked[action.id] = action.open
      forgetZones(map)
      break
    }
    case 'setQuest':
      s.quest = txt(action.text, 300)
      if (s.quest) log('mj', `Mission : ${s.quest}`, { toast: true })
      break
    case 'message': {
      const text = txt(action.text, 500).trim()
      if (!text) break
      const to = action.to && s.players[action.to] ? action.to : undefined
      log('mj', `${to ? `[à ${s.players[to].name}] ` : ''}${text}`, { to, toast: true })
      break
    }
    case 'setScenario':
      if (Array.isArray(action.scenario)) s.scenario = action.scenario.slice(0, 100).map(st => ({ id: txt(st?.id, 12) || uid(), text: txt(st?.text, 500), done: !!st?.done }))
      break
  }
  return s
}
