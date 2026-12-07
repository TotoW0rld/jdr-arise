import { expect, test, vi } from 'vitest'
import { blockedCells, cleanObjects, cleanZones, fitSize, initialState, objectCells, reduce, viewFor, type Action } from './reducer'
import { gainXp, importCharacter, keptDice, maxHp, maxMp, maxPm, newCharacter, rollDice, sanitizeItem, unlockedSkills } from './rules'
import { skillRange } from './ranges'
import { ITEM_PRESETS } from './items'
import { TILE } from './tiles'
import { checkPath, findPath, pathCost, reachable } from './path'
import { CLASSES, type GameState, type MapDef, type MoveMode, type Token } from './types'
import { isVisible, lightAt, lightSources, lockedCells, mapZones, seenTokens, zoneGrid } from './vision'

const run = (s: GameState, actor: string, ...actions: Action[]) => actions.reduce((st, a) => reduce(st, a, actor), s)
/** Oublie le dernier jet de chacun (cooldown ROLL_COOLDOWN_MS) : pour enchaîner des `roll` dans un test. */
const cool = (s: GameState) => { for (const p of Object.values(s.players)) delete p.rolledAt; return s }
function setup() {
  let s = initialState('TEST', 'host')
  s = run(s, 'host', { type: 'join', playerId: 'host', name: 'MJ', role: 'mj' }, { type: 'join', playerId: 'p1', name: 'Ana', role: 'mj' })
  s = run(s, 'p1', { type: 'setCharacter', character: newCharacter('healer', 'Ana') })
  return s
}

test('les 5 classes sont extraites des fiches', () => {
  expect(Object.keys(CLASSES).sort()).toEqual(['assassin', 'guerrier', 'healer', 'magicien', 'ranger'])
  expect(CLASSES.healer.statsBase).toEqual({ for: 2, vit: 2, agi: 2, spi: 5, int: 5, luk: 2 })
  expect(CLASSES.magicien.slotLimit).toBe(6)
  expect(CLASSES.magicien.skills.find(s => s.id === 'py11')!.cd).toBe(6) // cd propre au sort
  expect(CLASSES.guerrier.skills[0].cd).toBe(1) // cd déduit du niveau de compétence
})

test('stats dérivées et montée de niveau comme sur la fiche', () => {
  const c = newCharacter('healer', 'A')
  expect([maxHp(c), maxMp(c)]).toEqual([14, 20])
  const r = gainXp(c, 100 + 175 + 10) // niveaux 2 et 3, reste 10
  expect([r.c.level, r.c.xp, r.gained, r.c.bonusPoints]).toEqual([3, 10, 2, 4])
  expect(r.c.attrs.vit).toBe(4)
  expect(r.c.hp).toBe(maxHp(r.c))
  expect(r.unlocked.map(s => s.id)).toEqual(['h2'])
  expect(unlockedSkills({ ...c, level: 25 }).every(s => s.group === 'base')).toBe(true) // pas de voie choisie
})

test('rollDice lit les expressions des fiches', () => {
  const max = () => 0.999
  expect(rollDice('3d6 AoE', max)!.total).toBe(18)
  expect(rollDice('2×1d4', max)!.total).toBe(8)
  expect(rollDice('1d8+1d4 mag.', max)!.total).toBe(12)
  expect(rollDice('10')!.total).toBe(10)
  expect(rollDice('Bouclier 3d6')).toBeNull()
  expect(rollDice('50% PV max')).toBeNull()
})

test('import : dump localStorage d\'une fiche HTML, et rejet des classes inconnues', () => {
  const c = importCharacter({ hasSave: 'v1_GUERRIER', char_name: 'Bob', char_lv: '3', attr_vit: '9', curHP: '999', eq_head: 'Heaume', inv_text: 'Potion\nCorde', inv_gold: '12 GP' })
  expect([c.classId, c.level, c.attrs.vit, c.hp, c.gold]).toEqual(['guerrier', 3, 9, 28, 12])
  expect(c.equipment.casque?.name).toBe('Heaume')
  expect(c.inventory.map(i => i.name)).toEqual(['Potion', 'Corde'])
  expect(() => importCharacter({ classId: 'dragon' })).toThrow()
})

test('droits : un joueur ne peut pas jouer au MJ, un seul MJ à la connexion', () => {
  const s = setup()
  expect(s.players.p1.role).toBe('joueur')
  expect(reduce(s, { type: 'giveXp', playerId: 'p1', amount: 5000 }, 'p1')).toBe(s)
  expect(reduce(s, { type: 'join', playerId: 'x', name: 'x', role: 'mj' }, 'p1')).toBe(s)
  const moved = run(s, 'host', { type: 'addMonster', monster: { name: 'Gob', hp: 5, init: 0, xp: 50, atk: '1d4' }, x: 3, y: 3 })
  const gob = moved.tokens.find(t => t.monster)!
  expect(run(moved, 'p1', { type: 'moveToken', tokenId: gob.id, x: 0, y: 5 }).tokens.find(t => t.monster)!.x).toBe(3)
})

test('rôles : le dernier MJ ne peut pas se retirer, l\'hôte peut toujours redevenir MJ', () => {
  const s = setup()
  const alone = run(s, 'host', { type: 'setRole', playerId: 'host', role: 'joueur' })
  expect(alone.players.host.role).toBe('mj')
  expect(alone.log.at(-1)).toMatchObject({ text: 'Il faut au moins un MJ', to: 'host' })
  // un autre MJ nommé : l'hôte peut passer joueur, puis reprendre le rôle sans être MJ
  const demoted = run(s, 'host', { type: 'setRole', playerId: 'p1', role: 'mj' }, { type: 'setRole', playerId: 'host', role: 'joueur' })
  expect(demoted.players.host.role).toBe('joueur')
  expect(run(demoted, 'host', { type: 'setRole', playerId: 'host', role: 'mj' }).players.host.role).toBe('mj')
  // le MJ restant (non hôte) ne peut pas non plus se retirer ; un joueur non hôte ne peut pas se nommer MJ
  expect(run(demoted, 'p1', { type: 'setRole', playerId: 'p1', role: 'joueur' }).players.p1.role).toBe('mj')
  const back = run(s, 'host', { type: 'setRole', playerId: 'host', role: 'mj' })
  expect(run(back, 'p1', { type: 'setRole', playerId: 'p1', role: 'mj' }).players.p1.role).toBe('joueur')
})

test('compétence : mana, cooldown, soin auto, puis fin de tour', () => {
  let s = setup()
  s.players.p1.character!.hp = 1
  s = run(s, 'p1', { type: 'useSkill', skillId: 'h1' })
  const c = s.players.p1.character!
  expect(c.mp).toBe(17)
  expect(c.cooldowns.h1).toBe(1)
  expect(c.hp).toBeGreaterThan(1)
  const again = run(s, 'p1', { type: 'useSkill', skillId: 'h1' })
  expect(again.players.p1.character!.mp).toBe(17) // refusé : en cooldown
  s = run(s, 'p1', { type: 'endTurn' })
  expect(s.players.p1.character!.cooldowns).toEqual({})
  expect(s.players.p1.character!.mp).toBe(19) // regen 10 %
})

test('combat : dégâts auto, XP attribuée à la clôture, montée de niveau', () => {
  let s = setup()
  s = run(s, 'host', { type: 'addMonster', monster: { name: 'Gob', hp: 5, init: 0, xp: 120, atk: '1d4' }, x: 3, y: 3 }, { type: 'startCombat' })
  const gob = s.tokens.find(t => t.monster)!, pj = s.tokens.find(t => t.playerId)!
  expect(s.combat!.order).toHaveLength(2)
  const hit = run(s, 'host', { type: 'monsterAttack', tokenId: gob.id, targetId: pj.id })
  expect(hit.players.p1.character!.hp).toBeLessThan(14)
  s = run(s, 'host', { type: 'applyHp', tokenId: gob.id, delta: -99 })
  expect(s.combat!.xpPool).toBe(120)
  s = run(s, 'host', { type: 'endCombat' })
  expect(s.combat).toBeNull()
  expect(s.tokens.some(t => t.monster)).toBe(false)
  expect([s.players.p1.character!.level, s.players.p1.character!.xp]).toEqual([2, 20])
})

test('trésor : attribution, équipement, consommable', () => {
  let s = setup()
  s = run(s, 'host',
    { type: 'giveItem', playerId: 'p1', item: { name: 'Heaume', slot: 'casque' } },
    { type: 'giveItem', playerId: 'p1', item: { name: 'Potion', hp: '10', qty: 2 } })
  const [heaume, potion] = s.players.p1.character!.inventory
  s.players.p1.character!.hp = 1
  s = run(s, 'p1', { type: 'equip', itemId: heaume.id }, { type: 'useItem', itemId: potion.id })
  const c = s.players.p1.character!
  expect(c.equipment.casque?.name).toBe('Heaume')
  expect(c.hp).toBe(11)
  expect(c.inventory).toMatchObject([{ name: 'Potion', qty: 1 }])
  expect(run(s, 'p1', { type: 'unequip', slot: 'casque' }).players.p1.character!.inventory).toHaveLength(2)
})

test('vision : brouillard, obscurité, torche ; notes MJ cachées aux joueurs', () => {
  let s = setup()
  const id = s.activeMapId
  s = run(s, 'host', { type: 'updateMap', id, patch: { vision: 'obscurite' } }, { type: 'setScenario', scenario: [{ id: 'a', text: 'secret', done: false }] })
  const see = (st: GameState, x: number, y: number) => isVisible(st.maps[0], st.tokens, x, y)
  const { x, y } = s.tokens[0] // le joueur est placé au centre de la carte
  expect([see(s, x + 1, y), see(s, x + 4, y)]).toEqual([true, false])
  s = run(s, 'p1', { type: 'setLight', tokenId: s.tokens[0].id, on: true })
  expect(see(s, x + 4, y)).toBe(true)
  s = run(s, 'host', { type: 'updateMap', id, patch: { fog: true } })
  expect(see(s, x + 1, y)).toBe(false)
  s = run(s, 'host', { type: 'fogPaint', cells: [y * s.maps[0].cols + x + 1], reveal: true })
  expect(see(s, x + 1, y)).toBe(true)
  expect(viewFor(s, 'p1').scenario).toEqual([])
  expect(viewFor(s, 'host').scenario).toHaveLength(1)
})

test('lightAt : dégradé au bord, 0,5 pile au rayon ; isVisible = lumière ≥ 0,5', () => {
  const src = [{ x: 0, y: 0, radius: 2 }, { x: 10, y: 0, radius: 5 }]
  expect([lightAt(src, 0, 0), lightAt(src, 1, 0), lightAt(src, 2, 0), lightAt(src, 3, 0)]).toEqual([1, 1, 0.5, 0])
  expect(lightAt(src, 2.5, 0)).toBeCloseTo(1 / 6)
  expect(lightAt(src, 6, 0)).toBe(1) // la plus forte des sources
  expect(lightAt([], 0, 0)).toBe(0)

  let s = setup()
  s = run(s, 'host', { type: 'updateMap', id: s.activeMapId, patch: { vision: 'penombre' } })
  s = run(s, 'p1', { type: 'setLight', tokenId: s.tokens[0].id, on: true })
  const m = s.maps[0], { x, y } = s.tokens[0] // pénombre 6 cases > torche 5 : le rayon reste 6
  expect(lightSources(m, s.tokens).filter(l => l.x === x && l.y === y).map(l => l.radius)).toEqual([6])
  expect([isVisible(m, s.tokens, x + 6, y), isVisible(m, s.tokens, x + 7, y)]).toEqual([true, false])
})

test('changement de carte : les tokens des joueurs suivent la carte active', () => {
  let s = setup()
  s = run(s, 'host', { type: 'addMap', name: 'Donjon', imageId: null, cols: 10, rows: 10 })
  const next = s.maps[1]
  s = run(s, 'host', { type: 'setActiveMap', id: next.id })
  expect(s.tokens.filter(t => t.playerId).map(t => [t.mapId, t.x, t.y])).toEqual([[next.id, 5, 5]])
})

test('roll : valeurs des dés dans le journal, jet caché réservé au MJ', () => {
  let s = run(setup(), 'host', { type: 'join', playerId: 'p2', name: 'Bob', role: 'joueur' })
  s = run(s, 'p1', { type: 'roll', sides: 6, count: 3, mod: 2 })
  const pub = s.log.at(-1)!
  expect(pub.dice!.values).toHaveLength(3)
  expect(pub.text).toContain(`→ ${pub.dice!.values.reduce((a, b) => a + b, 0) + 2} `)
  expect(pub.to).toBeUndefined()

  s = run(s, 'host', { type: 'roll', sides: 20, count: 1, mod: 0, hidden: true })
  const secret = s.log.at(-1)!
  expect([secret.hidden, secret.to, secret.text.startsWith('(caché)')]).toEqual([true, 'host', true])
  expect(viewFor(s, 'p1').log.some(l => l.id === secret.id)).toBe(false)
  expect(viewFor(s, 'host').log.some(l => l.id === secret.id)).toBe(true)

  s = run(cool(s), 'p1', { type: 'roll', sides: 20, count: 1, mod: 0, hidden: true })
  const triche = s.log.at(-1)!
  expect([triche.hidden, triche.to]).toEqual([undefined, undefined])
  expect(viewFor(s, 'p2').log.some(l => l.id === triche.id)).toBe(true)
})

test('skin de dés : par personne, porté par le jet, inconnu refusé', () => {
  let s = run(setup(), 'p1', { type: 'setDiceSkin', skin: 'flamme' })
  s = run(s, 'host', { type: 'setDiceSkin', skin: 'systeme' })
  s = run(s, 'p1', { type: 'setDiceSkin', skin: 'pirate' as never })
  expect([s.players.p1.diceSkin, s.players.host.diceSkin]).toEqual(['flamme', 'systeme'])
  s = run(s, 'p1', { type: 'roll', sides: 20, count: 1, mod: 0 })
  expect(s.log.at(-1)!.dice!.skin).toBe('flamme')
  s = run(cool(s), 'p1', { type: 'setDiceSkin', skin: 'classique' })
  s = run(s, 'p1', { type: 'roll', sides: 20, count: 1, mod: 0 })
  expect([s.players.p1.diceSkin, s.log.at(-1)!.dice!.skin]).toEqual([undefined, undefined])
})

test('spécialisation : niveau 20 + autorisation du MJ', () => {
  let s = run(setup(), 'host', { type: 'join', playerId: 'p2', name: 'Bob', role: 'joueur' })
  s = run(s, 'p2', { type: 'setCharacter', character: { ...newCharacter('healer', 'Bob'), level: 20 } })
  const id = Object.keys(CLASSES.healer.subclasses)[0]
  s = run(s, 'p2', { type: 'chooseSubclass', id })
  expect(s.players.p2.character!.subclass).toBeNull() // pas autorisé
  s = run(s, 'p2', { type: 'allowSubclass', playerId: 'p2', allowed: true })
  expect(s.players.p2.character!.subclassAllowed).toBeFalsy() // joueur ne peut pas s'autoriser
  s = run(s, 'host', { type: 'allowSubclass', playerId: 'p2', allowed: true })
  s = run(s, 'p2', { type: 'chooseSubclass', id })
  expect(s.players.p2.character!.subclass).toBe(id)
})

test('décor : paintProps pose, remplace, retire ; MJ seulement ; hors grille ignoré', () => {
  let s = setup()
  const cols = s.maps[0].cols, n = cols * s.maps[0].rows
  s = run(s, 'host', { type: 'paintProps', cells: [0, 1, n, -1, 1.5], kind: 'arbre' })
  expect(s.maps[0].props).toEqual([{ x: 0, y: 0, kind: 'arbre' }, { x: 1, y: 0, kind: 'arbre' }])
  s = run(s, 'host', { type: 'paintProps', cells: [cols + 2, 1], kind: 'mur' })
  expect(s.maps[0].props).toContainEqual({ x: 1, y: 0, kind: 'mur' })
  expect(s.maps[0].props).toContainEqual({ x: 2, y: 1, kind: 'mur' })
  expect(s.maps[0].props).toHaveLength(3)
  s = run(s, 'host', { type: 'paintProps', cells: [0, 1], kind: null })
  expect(s.maps[0].props).toEqual([{ x: 2, y: 1, kind: 'mur' }])
  expect(reduce(s, { type: 'paintProps', cells: [5], kind: 'rocher' }, 'p1')).toBe(s)
  expect(run(s, 'host', { type: 'paintProps', cells: [5], kind: 'toString' as never }).maps[0].props).toHaveLength(1)
})

test('cartes : addMap filtre le décor invalide, mode scène, rétrécir retire le décor hors grille', () => {
  let s = setup()
  s = run(s, 'host', { type: 'addMap', name: 'Forêt', imageId: null, cols: 10, rows: 8, mode: 'scene', props: [
    { x: 1, y: 1, kind: 'arbre' }, { x: 1, y: 1, kind: 'rocher' }, { x: 10, y: 0, kind: 'arbre' }, { x: 2, y: 2, kind: 'dragon' as never },
    { x: 0.5, y: 0, kind: 'mur' }, null as never, { x: 9, y: 7, kind: 'colonne' },
  ] })
  const m = s.maps[1]
  expect(s.activeMapId).toBe(s.maps[0].id) // addMap n'active pas la carte
  expect(m.mode).toBe('scene')
  expect(m.props).toEqual([{ x: 1, y: 1, kind: 'rocher' }, { x: 9, y: 7, kind: 'colonne' }])
  s = run(s, 'host', { type: 'updateMap', id: m.id, patch: { cols: 5, mode: 'oups' as never } })
  expect(s.maps[1].props).toEqual([{ x: 1, y: 1, kind: 'rocher' }])
  expect(s.maps[1].mode).toBe('scene')
  s = run(s, 'host', { type: 'updateMap', id: m.id, patch: { mode: 'grille' } })
  expect(s.maps[1].mode).toBe('grille')
})

test('décor : eau, tronc, buisson acceptés par paintProps et addMap', () => {
  let s = setup()
  s = run(s, 'host', { type: 'paintProps', cells: [0, 1, 2], kind: 'eau' })
  s = run(s, 'host', { type: 'paintProps', cells: [1], kind: 'tronc' })
  s = run(s, 'host', { type: 'paintProps', cells: [2], kind: 'buisson' })
  expect(s.maps[0].props).toEqual([{ x: 0, y: 0, kind: 'eau' }, { x: 1, y: 0, kind: 'tronc' }, { x: 2, y: 0, kind: 'buisson' }])
  s = run(s, 'host', { type: 'paintProps', cells: [0], kind: null }) // l'eau se gomme comme le reste
  expect(s.maps[0].props).toHaveLength(2)
  s = run(s, 'host', { type: 'addMap', name: 'Marais', imageId: null, cols: 6, rows: 6, props: [
    { x: 0, y: 0, kind: 'eau' }, { x: 1, y: 0, kind: 'tronc' }, { x: 2, y: 0, kind: 'buisson' },
  ] })
  expect(s.maps[1].props).toHaveLength(3)
})

test('décor : setProps remplace le décor de la carte active, filtre, MJ seulement', () => {
  let s = setup()
  s = run(s, 'host', { type: 'addMap', name: 'Autre', imageId: null, cols: 6, rows: 6, props: [{ x: 0, y: 0, kind: 'mur' }] })
  s = run(s, 'host', { type: 'paintProps', cells: [0, 1], kind: 'arbre' })
  const cols = s.maps[0].cols
  s = run(s, 'host', { type: 'setProps', props: [
    { x: 3, y: 2, kind: 'eau' }, { x: cols, y: 0, kind: 'eau' }, { x: 1, y: 1, kind: 'dragon' as never }, null as never,
  ] })
  expect(s.maps[0].props).toEqual([{ x: 3, y: 2, kind: 'eau' }])
  expect(s.maps[1].props).toEqual([{ x: 0, y: 0, kind: 'mur' }]) // carte non active intacte
  expect(reduce(s, { type: 'setProps', props: [] }, 'p1')).toBe(s)
  expect(run(s, 'host', { type: 'setProps', props: [] }).maps[0].props).toEqual([])
  // taille : 2–4 gardée, le reste ignoré (absent = 1)
  const sized = run(s, 'host', { type: 'setProps', props: [
    { x: 1, y: 1, kind: 'arbre', size: 3 }, { x: 2, y: 1, kind: 'arbre', size: 9 }, { x: 3, y: 1, kind: 'arbre', size: 1.5 as never },
  ] }).maps[0].props
  expect(sized).toEqual([{ x: 1, y: 1, kind: 'arbre', size: 3 }, { x: 2, y: 1, kind: 'arbre' }, { x: 3, y: 1, kind: 'arbre' }])
  // taille près du bord : réduite pour que le bloc tienne dans la grille (24 × 16)
  expect(fitSize(0, 5, 3, 24, 16)).toBe(1)
  expect(fitSize(1, 1, 3, 24, 16)).toBe(3)
  expect(fitSize(23, 5, 4, 24, 16)).toBe(1)
  expect(fitSize(22, 14, 4, 24, 16)).toBe(3)
  const edge = run(s, 'host', { type: 'setProps', props: [{ x: 0, y: 5, kind: 'arbre', size: 3 }, { x: 22, y: 14, kind: 'arbre', size: 4 }] }).maps[0].props
  expect(edge).toEqual([{ x: 0, y: 5, kind: 'arbre' }, { x: 22, y: 14, kind: 'arbre', size: 3 }])
  // une carte pleine 44 × 32 (1408 cases) tient sous la limite de 2000
  s = run(s, 'host', { type: 'updateMap', id: s.maps[0].id, patch: { cols: 44, rows: 32 } })
  const full = Array.from({ length: 44 * 32 }, (_, i) => ({ x: i % 44, y: Math.floor(i / 44), kind: 'eau' as const }))
  expect(run(s, 'host', { type: 'setProps', props: full }).maps[0].props).toHaveLength(1408)
})

test('figurines : setModel joueur sur lui-même, MJ sur un monstre ; addMonster.model validé', () => {
  let s = setup()
  s = run(s, 'host', { type: 'addMonster', monster: { name: 'Gob', hp: 5, init: 0, xp: 0, atk: '1d4', model: 'x'.repeat(41) }, x: 2, y: 2 })
  const gob = s.tokens.find(t => t.monster)!
  expect(gob.monster!.model).toBeUndefined()
  s = run(s, 'p1', { type: 'setModel', tokenId: gob.id, model: 'glb1' }) // vise un monstre : ne touche que lui-même
  expect(s.players.p1.model).toBe('glb1')
  expect(s.tokens.find(t => t.monster)!.monster!.model).toBeUndefined()
  s = run(s, 'host', { type: 'setModel', tokenId: gob.id, model: 'glb2' })
  expect(s.tokens.find(t => t.monster)!.monster!.model).toBe('glb2')
  const p1Token = s.tokens.find(t => t.playerId === 'p1')!
  s = run(s, 'host', { type: 'setModel', tokenId: p1Token.id, model: null })
  expect(s.players.p1.model).toBeUndefined()
  expect(reduce(s, { type: 'setModel', model: 42 as never }, 'p1')).toEqual(s)
  expect(run(s, 'host', { type: 'addMonster', monster: { name: 'Orc', hp: 5, init: 0, xp: 0, atk: '1d4', model: 'glb3' }, x: 3, y: 3 }).tokens.at(-1)!.monster!.model).toBe('glb3')
})

// Catalogue de test injecté dans TILE : les tests ne dépendent pas des vrais modèles (TILES rempli à part).
Object.assign(TILE, {
  't-sol': { id: 't-sol', file: '', cat: 'village', label: 'Sol', kind: 'sol', w: 1, d: 1, height: 0, cover: 'aucun', rot: false },
  't-maison': { id: 't-maison', file: '', cat: 'village', label: 'Maison 3×2', kind: 'objet', w: 3, d: 2, height: 2, cover: 'total', rot: true, solid: true },
  't-eau': { id: 't-eau', file: '', cat: 'nature', label: 'Eau', kind: 'sol', w: 1, d: 1, height: 0, cover: 'aucun', rot: false, water: true },
  't-pont': { id: 't-pont', file: '', cat: 'nature', label: 'Pont', kind: 'objet', w: 1, d: 1, height: 0, cover: 'aucun', rot: true, bridge: true },
  't-caisse': { id: 't-caisse', file: '', cat: 'village', label: 'Caisse', kind: 'objet', w: 1, d: 1, height: 1, cover: 'partiel', rot: true },
})

test('tuiles : paintTiles peint et gomme, refuse un id inconnu ou non-sol, MJ seulement', () => {
  let s = setup()
  const { cols, rows } = s.maps[0]
  s = run(s, 'host', { type: 'paintTiles', cells: [0, 1, cols * rows, -1, 1.5], id: 't-sol' })
  expect(s.maps[0].tiles).toHaveLength(cols * rows)
  expect(s.maps[0].tiles!.slice(0, 3)).toEqual(['t-sol', 't-sol', ''])
  s = run(s, 'host', { type: 'paintTiles', cells: [0], id: null })
  expect(s.maps[0].tiles!.slice(0, 2)).toEqual(['', 't-sol'])
  for (const id of ['t-maison', 'inconnu', 'toString']) expect(reduce(s, { type: 'paintTiles', cells: [5], id }, 'host')).toBe(s)
  const asPlayer = run(s, 'host', { type: 'join', playerId: 'p2', name: 'Bo', role: 'joueur' })
  expect(reduce(asPlayer, { type: 'paintTiles', cells: [5], id: 't-sol' }, 'p2')).toBe(asPlayer)
  expect(reduce(asPlayer, { type: 'placeObject', x: 0, y: 0, id: 't-caisse', rot: 0 }, 'p2')).toBe(asPlayer)
})

test('tuiles : placeObject (grille, chevauchement, rotation, id) et removeObject par une case de l\'empreinte', () => {
  let s = setup()
  const { cols, rows } = s.maps[0]
  s = run(s, 'host', { type: 'placeObject', x: 2, y: 2, id: 't-maison', rot: 0 }) // cases x 2–4, y 2–3
  expect(s.maps[0].objects).toEqual([{ x: 2, y: 2, id: 't-maison', rot: 0 }])
  expect(objectCells(s.maps[0].objects![0], TILE['t-maison'], cols)).toEqual([2 * cols + 2, 2 * cols + 3, 2 * cols + 4, 3 * cols + 2, 3 * cols + 3, 3 * cols + 4])
  const refused: Action[] = [
    { type: 'placeObject', x: 4, y: 3, id: 't-caisse', rot: 0 }, // chevauche
    { type: 'placeObject', x: cols - 2, y: 0, id: 't-maison', rot: 0 }, // sort à droite
    { type: 'placeObject', x: 0, y: rows - 2, id: 't-maison', rot: 1 }, // tourné : 2×3, sort en bas
    { type: 'placeObject', x: 0, y: 0, id: 'inconnu', rot: 0 },
    { type: 'placeObject', x: 0, y: 0, id: 't-sol', rot: 0 }, // un sol n'est pas un objet
    { type: 'placeObject', x: 0.5, y: 0, id: 't-caisse', rot: 0 },
  ]
  for (const a of refused) expect(reduce(s, a, 'host')).toBe(s)
  s = run(s, 'host', { type: 'placeObject', x: cols - 2, y: 0, id: 't-maison', rot: 3 }) // tourné : 2 de large, 3 de profondeur
  expect(objectCells(s.maps[0].objects![1], TILE['t-maison'], cols)).toEqual([cols - 2, cols - 1, 2 * cols - 2, 2 * cols - 1, 3 * cols - 2, 3 * cols - 1])
  expect(reduce(s, { type: 'removeObject', x: 0, y: 0 }, 'host')).toBe(s) // case vide
  s = run(s, 'host', { type: 'removeObject', x: 4, y: 3 }) // coin opposé de la maison
  expect(s.maps[0].objects).toEqual([{ x: cols - 2, y: 0, id: 't-maison', rot: 3 }])
})

test('tuiles : addMap nettoie sols et objets, sans image ; updateMap qui rétrécit remappe', () => {
  let s = setup()
  s = run(s, 'host', { type: 'addMap', name: 'Village', imageId: 'img', cols: 6, rows: 4, mode: 'tuiles',
    tiles: ['t-sol', 't-maison', 'x', 42 as never, ...Array(20).fill('t-sol'), 't-sol' /* en trop */],
    objects: [
      { x: 0, y: 0, id: 't-maison', rot: 0 }, { x: 1, y: 1, id: 't-caisse', rot: 0 } /* chevauche */, { x: 5, y: 0, id: 't-maison', rot: 0 } /* sort */,
      { x: 4, y: 0, id: 't-maison', rot: 5 } /* rot 1 : 2×3 */, { x: 3, y: 3, id: 'inconnu', rot: 0 }, null as never, { x: 0, y: 3, id: 't-caisse', rot: 2 },
    ] })
  const m = s.maps[1]
  expect([m.mode, m.imageId]).toEqual(['tuiles', null])
  expect(m.tiles).toHaveLength(24)
  expect(m.tiles!.slice(0, 5)).toEqual(['t-sol', '', '', '', 't-sol'])
  expect(m.objects).toEqual([{ x: 0, y: 0, id: 't-maison', rot: 0 }, { x: 4, y: 0, id: 't-maison', rot: 1 }, { x: 0, y: 3, id: 't-caisse', rot: 2 }])
  s = run(s, 'host', { type: 'updateMap', id: m.id, patch: { cols: 4 } }) // 4 × 4 : la maison tournée en x 4–5 ne tient plus
  const r = s.maps[1]
  expect(r.tiles).toHaveLength(16)
  expect(r.tiles!.slice(0, 4)).toEqual(['t-sol', '', '', '']) // mêmes (x, y)
  expect(r.tiles![4]).toBe('t-sol') // (0, 1) était l'index 6
  expect(r.objects).toEqual([{ x: 0, y: 0, id: 't-maison', rot: 0 }, { x: 0, y: 3, id: 't-caisse', rot: 2 }])
  s = run(s, 'host', { type: 'updateMap', id: m.id, patch: { cols: 5, rows: 5 } }) // agrandir : nouvelles cases vides
  expect(s.maps[1].tiles![4]).toBe('')
  expect(s.maps[1].tiles![24]).toBe('')
  expect(cleanObjects(Array(2100).fill(0).map((_, i) => ({ x: i % 80, y: Math.floor(i / 80), id: 't-caisse', rot: 0 })), 80, 80)).toHaveLength(2000)
})

test('tuiles : cases bloquées (objet solid, eau sans pont) refusées au joueur, pas au MJ ; freeCell les saute', () => {
  let s = run(setup(), 'host', { type: 'join', playerId: 'p2', name: 'Bo', role: 'joueur' })
  s = run(s, 'p2', { type: 'setCharacter', character: newCharacter('guerrier', 'Bo') })
  // 6 × 4 : eau en (0,0) et (1,0), pont sur (1,0), maison sur x 2–4, y 1–2 (couvre le centre (3,2) où freeCell commence)
  s = run(s, 'host', { type: 'addMap', name: 'Gué', imageId: null, cols: 6, rows: 4, mode: 'tuiles', tiles: ['t-eau', 't-eau'],
    objects: [{ x: 1, y: 0, id: 't-pont', rot: 0 }, { x: 2, y: 1, id: 't-maison', rot: 0 }] })
  const m = s.maps[1]
  expect([...blockedCells(m)].sort((a, b) => a - b)).toEqual([0, 8, 9, 10, 14, 15, 16])
  expect(blockedCells({ ...m, mode: 'grille' }).size).toBe(0) // carte non-tuiles : rien de bloqué
  s = run(s, 'host', { type: 'setActiveMap', id: m.id })
  const tok = (st: GameState, id: string) => st.tokens.find(t => t.playerId === id)!
  expect([tok(s, 'p1').x, tok(s, 'p1').y, tok(s, 'p2').x, tok(s, 'p2').y]).toEqual([5, 2, 0, 3]) // 15 et 16 sautées
  for (const [x, y] of [[3, 1], [0, 0]]) { // maison, eau
    const r = run(s, 'p2', { type: 'moveToken', tokenId: tok(s, 'p2').id, x, y })
    expect([tok(r, 'p2').x, tok(r, 'p2').y]).toEqual([0, 3])
    expect(r.log.at(-1)).toMatchObject({ text: 'Case infranchissable', to: 'p2' })
  }
  const bridge = run(s, 'p2', { type: 'moveToken', tokenId: tok(s, 'p2').id, x: 1, y: 0 })
  expect([tok(bridge, 'p2').x, tok(bridge, 'p2').y]).toEqual([1, 0])
  for (const [x, y] of [[3, 1], [0, 0]]) { // le MJ force
    const r = run(s, 'host', { type: 'moveToken', tokenId: tok(s, 'p2').id, x, y })
    expect([tok(r, 'p2').x, tok(r, 'p2').y]).toEqual([x, y])
  }
})

test('lightSources : lanternes et feux posés en objets éclairent (TileDef.light)', () => {
  let s = setup()
  s = run(s, 'host', { type: 'addMap', name: 'Nuit', imageId: null, cols: 10, rows: 10, mode: 'tuiles',
    objects: [{ x: 1, y: 1, id: 'v-lanterne', rot: 0 }, { x: 8, y: 8, id: 'n-feu', rot: 0 }, { x: 4, y: 4, id: 'v-banc', rot: 0 }] })
  const m = { ...s.maps[1], vision: 'obscurite' as const }
  expect(lightSources(m, []).map(l => [l.x, l.y, l.radius])).toEqual([[1, 1, TILE['v-lanterne'].light], [8, 8, TILE['n-feu'].light]])
  expect([isVisible(m, [], 1 + 4, 1), isVisible(m, [], 1, 1 + 6)]).toEqual([true, false])
})

test('lightSources : hauteur (lightY) et décalage (lightOff) tourné avec l\'objet', () => {
  let s = setup()
  s = run(s, 'host', { type: 'addMap', name: 'Taverne', imageId: null, cols: 10, rows: 10, mode: 'tuiles',
    objects: [0, 1, 2, 3].map(rot => ({ x: 2 * rot, y: 0, id: 'm-lanterne-murale', rot })).concat({ x: 0, y: 5, id: 'm-cheminee', rot: 0 }) })
  const l = lightSources(s.maps[1], [])
  // dos au nord à rot 0 ; rot 1 = face à l'ouest, dos à l'est
  expect(l.slice(0, 4).map(l => [l.x, l.y].map(v => +v.toFixed(2)))).toEqual([[0, -0.4], [2.4, 0], [4, 0.4], [5.6, 0]])
  expect(l[0].h).toBe(1.9)
  expect([l[4].x, l[4].y, l[4].h]).toEqual([1, 6, 0.5]) // foyer : rangée avant (sud) de la cheminée 3 × 2
})

// ─── exploration par zones ───
/** setup() + carte 40×20 en exploration (blocs auto 16×16) activée : p1 démarre au centre (20, 10). */
function exploreSetup() {
  let s = run(setup(), 'host', { type: 'addMap', name: 'Ville', imageId: null, cols: 40, rows: 20, explore: true })
  s = run(s, 'host', { type: 'setActiveMap', id: s.maps[1].id })
  return { s, map: (st: GameState) => st.maps[1], p1: s.tokens.find(t => t.playerId === 'p1')!.id }
}

test('zones : blocs automatiques, zones manuelles (chevauchement : la première gagne), rien sans explore', () => {
  const s = initialState('T', 'h'), base = { ...s.maps[0], cols: 40, rows: 20 }
  expect(mapZones(base)).toEqual([])
  expect(lockedCells(base)).toBeNull()
  expect(mapZones({ ...base, explore: true }).map(z => z.id)).toEqual(['b0-0', 'b1-0', 'b2-0', 'b0-1', 'b1-1', 'b2-1'])
  const g = zoneGrid({ ...base, cols: 10, rows: 10, explore: true, zones: [{ id: 'a', name: 'A', rects: [[0, 0, 5, 5]] }, { id: 'b', name: 'B', rects: [[3, 3, 5, 5]] }] })
  expect([g[44], g[66], g[99]]).toEqual([0, 1, -1])
})

test('zones : cleanZones rogne, retire doublons, vides et hors grille, limite le nombre', () => {
  const z = cleanZones([
    { id: 'a', name: '', rects: [[-2, -2, 5, 5], [50, 50, 2, 2], [1, 1, 0, 3], [1, 1, 1.5, 1]] },
    { id: 'a', name: 'Doublon', rects: [[0, 0, 1, 1]] },
    { id: '', name: 'Sans id', rects: [[0, 0, 1, 1]] },
    { id: 'dehors', name: 'D', rects: [[20, 0, 2, 2]] },
    { id: 'b', name: 'x'.repeat(60), rects: Array.from({ length: 40 }, (_, i) => [i % 10, 0, 1, 1]) },
  ], 10, 10)
  expect(z.map(z => z.id)).toEqual(['a', 'b'])
  expect(z[0]).toEqual({ id: 'a', name: 'a', rects: [[0, 0, 3, 3]] })
  expect([z[1].name.length, z[1].rects.length]).toEqual([40, 32])
  expect(cleanZones(Array.from({ length: 70 }, (_, i) => ({ id: `z${i}`, name: '', rects: [[0, 0, 1, 1]] })), 10, 10)).toHaveLength(64)
})

test('exploration : placement au centre débloque sa zone, déplacement à ≤ 3 cases débloque, pour toujours', () => {
  let { s, map, p1 } = exploreSetup()
  expect(map(s).unlocked).toEqual({ 'b1-0': true })
  expect(s.log.some(l => l.text === 'Zone découverte : Secteur 2' && !l.to)).toBe(true)
  s = run(s, 'p1', { type: 'moveToken', tokenId: p1, x: 20, y: 12 }) // (20, 16) à 4 cases
  expect(map(s).unlocked!['b1-1']).toBeUndefined()
  s = run(s, 'p1', { type: 'moveToken', tokenId: p1, x: 20, y: 13 }) // à 3 cases
  expect(map(s).unlocked!['b1-1']).toBe(true)
  expect(lockedCells(map(s))![17 * 40 + 20]).toBe(0) // pas de cache périmé après le déblocage
  s = run(s, 'p1', { type: 'moveToken', tokenId: p1, x: 20, y: 5 })
  expect(map(s).unlocked!['b1-1']).toBe(true)
})

test('exploration : zone verrouillée invisible en plein jour, interdite au joueur, pas au MJ', () => {
  let { s, map, p1 } = exploreSetup()
  expect(map(s).vision).toBe('jour')
  expect([isVisible(map(s), s.tokens, 5, 5), isVisible(map(s), s.tokens, 20, 10)]).toEqual([false, true])
  const denied = run(s, 'p1', { type: 'moveToken', tokenId: p1, x: 5, y: 5 })
  expect(denied.tokens.find(t => t.id === p1)!.x).toBe(20)
  expect(denied.log.at(-1)!.text).toBe('Zone inexplorée')
  s = run(s, 'host', { type: 'moveToken', tokenId: p1, x: 5, y: 5 })
  expect(s.tokens.find(t => t.id === p1)!.x).toBe(5)
  expect(map(s).unlocked!['b0-0']).toBe(true) // pion de joueur, même déplacé par le MJ
})

test('exploration : setZone (MJ seulement) ferme, reverrouille, ouvre', () => {
  let { s, map, p1 } = exploreSetup()
  expect(reduce(s, { type: 'setZone', id: 'b1-1', open: true }, 'p1')).toBe(s)
  expect(reduce(s, { type: 'setZone', id: 'inconnue', open: true }, 'host')).toBe(s)
  s = run(s, 'host', { type: 'setZone', id: 'b1-1', open: false })
  s = run(s, 'p1', { type: 'moveToken', tokenId: p1, x: 20, y: 15 })
  expect(map(s).unlocked!['b1-1']).toBe(false) // fermée : pas de déblocage à l'approche
  expect(run(s, 'p1', { type: 'moveToken', tokenId: p1, x: 20, y: 17 }).tokens.find(t => t.id === p1)!.y).toBe(15)
  s = run(s, 'host', { type: 'setZone', id: 'b1-0', open: null })
  expect(map(s).unlocked!['b1-0']).toBeUndefined() // pas de redéblocage immédiat malgré le pion à côté
  expect(lockedCells(map(s))![10 * 40 + 20]).toBe(1)
  s = run(s, 'host', { type: 'setZone', id: 'b1-1', open: true })
  expect(lockedCells(map(s))![17 * 40 + 20]).toBe(0)
  s = run(s, 'p1', { type: 'moveToken', tokenId: p1, x: 20, y: 16 })
  expect(map(s).unlocked!['b1-0']).toBe(true) // au prochain déplacement
})

test('exploration : updateMap allume explore et débloque autour des pions ; sans explore rien ne change ; grille 100×100', () => {
  let s = setup()
  const p1 = s.tokens.find(t => t.playerId === 'p1')!.id
  const before = s.log.length
  s = run(s, 'p1', { type: 'moveToken', tokenId: p1, x: 0, y: 0 })
  expect([s.tokens.find(t => t.id === p1)!.x, s.log.length]).toEqual([0, before])
  s = run(s, 'host', { type: 'updateMap', id: s.maps[0].id, patch: { explore: true } })
  expect(s.maps[0].unlocked).toEqual({ 'b0-0': true })
  s = run(s, 'host', { type: 'addMap', name: 'Grande', imageId: null, cols: 120, rows: 100, zones: [{ id: 'z', name: 'Z', rects: [[90, 90, 20, 20]] }] })
  expect([s.maps[1].cols, s.maps[1].rows, s.maps[1].explore, s.maps[1].zones![0].rects]).toEqual([100, 100, undefined, [[90, 90, 10, 10]]])
  s = run(s, 'host', { type: 'updateMap', id: s.maps[1].id, patch: { cols: 95 } })
  expect(s.maps[1].zones![0].rects).toEqual([[90, 90, 5, 10]])
})

test('exploration : un objet plein dans une zone cachée ne se trahit pas (« Zone inexplorée » d\'abord)', () => {
  let s = run(setup(), 'host', { type: 'addMap', name: 'Ville', imageId: null, cols: 40, rows: 20, mode: 'tuiles', explore: true, objects: [{ x: 5, y: 5, id: 'v-mur', rot: 0 }] })
  s = run(s, 'host', { type: 'setActiveMap', id: s.maps[1].id })
  const p1 = s.tokens.find(t => t.playerId === 'p1')!.id
  expect(run(s, 'p1', { type: 'moveToken', tokenId: p1, x: 5, y: 5 }).log.at(-1)!.text).toBe('Zone inexplorée')
})

// ─── déplacements à la Dofus (path.ts, moveAlong, PM) ───
const grid = (cols: number, rows: number, objects: { x: number; y: number }[] = []): MapDef =>
  ({ ...initialState('T', 'h').maps[0], id: 'G', cols, rows, mode: 'tuiles', objects: objects.map(o => ({ ...o, id: 'v-mur', rot: 0 })) })
const pawn = (id: string, mapId: string, x: number, y: number): Token => ({ id, mapId, x, y, light: 0 })

test('chemin : contourne un mur et un pion, null si encerclé, arrivée occupée ou départ', () => {
  const m = grid(5, 5, [0, 1, 2, 3].map(y => ({ x: 2, y }))) // mur en x = 2, passage en (2, 4)
  const me = pawn('me', m.id, 0, 0), o = { tokenId: 'me', isMj: false }
  const p = findPath(m, [me], { x: 0, y: 0 }, { x: 4, y: 0 }, o)!
  expect([p.length, p[0], p.at(-1), p.some(([x, y]) => x === 2 && y === 4)]).toEqual([13, [0, 0], [4, 0], true])
  expect(findPath(m, [me, pawn('gob', m.id, 2, 4)], { x: 0, y: 0 }, { x: 4, y: 0 }, o)).toBeNull() // seul passage bouché par un pion
  expect(findPath(m, [me], { x: 0, y: 0 }, { x: 4, y: 0 }, { ...o, isMj: true })).toHaveLength(13) // le MJ ne traverse pas un mur non plus
  const open = grid(5, 5)
  expect(findPath(open, [me, pawn('gob', m.id, 1, 0)], { x: 0, y: 0 }, { x: 2, y: 0 }, o)).toEqual([[0, 0], [0, 1], [1, 1], [2, 1], [2, 0]])
  const ring = [pawn('a', m.id, 1, 2), pawn('b', m.id, 3, 2), pawn('c', m.id, 2, 1), pawn('d', m.id, 2, 3)]
  expect(findPath(open, [pawn('me', m.id, 2, 2), ...ring], { x: 2, y: 2 }, { x: 0, y: 0 }, o)).toBeNull() // encerclé
  expect(findPath(open, [me], { x: 0, y: 0 }, { x: 0, y: 0 }, o)).toBeNull()
  expect(findPath(open, [me], { x: 0, y: 0 }, { x: 3, y: 0 }, { ...o, maxCost: 2, mode: 'silence' })).toBeNull() // 3 pas × 1 > 2
  expect(findPath(open, [me], { x: 0, y: 0 }, { x: 3, y: 0 }, { ...o, maxCost: 3, mode: 'silence' })).toHaveLength(4)
  expect(reachable(open, [pawn('me', m.id, 2, 2)], { x: 2, y: 2 }, 3, { ...o, mode: 'marche' }).size).toBe(20) // 5 × 5 sauf le départ et les 4 coins (4 pas)
  expect(['marche', 'course', 'silence'].map(m => pathCost([[0, 0], [0, 1], [0, 2]], m as MoveMode))).toEqual([2, 2, 2]) // 1 PM par case, tous modes
})

test('chemin : zone verrouillée interdite au joueur, pas au MJ ; checkPath refuse diagonale, saut, mur', () => {
  const { s, map, p1 } = exploreSetup()
  const from = { x: 20, y: 10 }, to = { x: 5, y: 5 }
  expect(findPath(map(s), s.tokens, from, to, { tokenId: p1, isMj: false })).toBeNull()
  expect(findPath(map(s), s.tokens, from, to, { tokenId: p1, isMj: true })!.at(-1)).toEqual([5, 5])
  const m = grid(5, 5, [{ x: 1, y: 0 }]), me = [pawn('me', m.id, 0, 0)], o = { tokenId: 'me', isMj: true }
  expect(checkPath(m, me, [[0, 0], [1, 1]], o)).toBe('Chemin invalide')
  expect(checkPath(m, me, [[0, 0], [0, 2]], o)).toBe('Chemin invalide')
  expect(checkPath(m, me, [[1, 1], [1, 2]], o)).toBe('Chemin invalide') // départ ≠ position du pion
  expect(checkPath(m, me, [[0, 0], [1, 0]], o)).toBe('Case infranchissable') // MJ compris
  expect(checkPath(m, me, [[0, 0], [0, 1], [1, 1]], o)).toBeNull()
  expect(checkPath(m, me, 'x', o)).toBe('Chemin invalide')
  const denied = run(s, 'p1', { type: 'moveAlong', tokenId: p1, path: [[20, 10], [5, 5]], mode: 'marche' }) // saut
  expect(denied.log.at(-1)!.text).toBe('Chemin invalide')
  const locked = findPath(map(s), s.tokens, from, { x: 15, y: 10 }, { tokenId: p1, isMj: true })!
  expect(run(s, 'p1', { type: 'moveAlong', tokenId: p1, path: locked, mode: 'marche' }).log.at(-1)!.text).toBe('Zone inexplorée')
})

test('moveAlong : position, walk.seq, moveToken retire walk, mode inconnu refusé', () => {
  let s = setup()
  const p1 = s.tokens.find(t => t.playerId === 'p1')!
  const path: [number, number][] = [[p1.x, p1.y], [p1.x + 1, p1.y], [p1.x + 1, p1.y + 1]]
  s = run(s, 'p1', { type: 'moveAlong', tokenId: p1.id, path, mode: 'course' })
  const t = () => s.tokens.find(t => t.id === p1.id)!
  expect([t().x, t().y, t().walk]).toEqual([p1.x + 1, p1.y + 1, { path, mode: 'course', seq: 1 }])
  s = run(s, 'p1', { type: 'moveAlong', tokenId: p1.id, path: [[t().x, t().y], [t().x, t().y + 1]], mode: 'marche' })
  expect(t().walk!.seq).toBe(2)
  expect(run(s, 'p1', { type: 'moveAlong', tokenId: p1.id, path: [[t().x, t().y], [t().x, t().y + 1]], mode: 'vol' as never }).log.at(-1)!.text).toBe('Mode de déplacement inconnu')
  s = run(s, 'p1', { type: 'moveToken', tokenId: p1.id, x: 0, y: 0 })
  expect(t().walk).toBeUndefined()
})

test('combat : PM (3 + AGI/10), déduction, refus trop long ou hors tour, recharge, silence 1 PM par case', () => {
  expect(maxPm({ ...newCharacter('healer', 'A'), attrs: { ...newCharacter('healer', 'A').attrs, agi: 25 } })).toBe(5)
  let s = setup()
  s = run(s, 'host', { type: 'addMonster', monster: { name: 'Gob', hp: 5, init: -20, xp: 0, atk: '1d4' }, x: 3, y: 3 }, { type: 'startCombat' })
  const pj = () => s.tokens.find(t => t.playerId === 'p1')!, gob = () => s.tokens.find(t => t.monster)!
  const line = (t: Token, n: number, dx = 1) => Array.from({ length: n + 1 }, (_, k) => [t.x + k * dx, t.y] as [number, number])
  expect(s.combat!.pm).toEqual({ [pj().id]: 3 }) // le joueur commence (initiative du gob ≤ 0)
  s = run(s, 'p1', { type: 'moveAlong', tokenId: pj().id, path: line(pj(), 2), mode: 'marche' })
  expect(s.combat!.pm![pj().id]).toBe(1)
  const tooFar = run(s, 'p1', { type: 'moveAlong', tokenId: pj().id, path: line(pj(), 2), mode: 'marche' })
  expect([tooFar.tokens.find(t => t.playerId === 'p1')!.x, tooFar.log.at(-1)!.text]).toEqual([pj().x, 'Pas assez de PM (1 restant)'])
  s = run(s, 'p1', { type: 'endTurn' })
  expect(s.combat!.pm![gob().id]).toBe(3) // PM_BASE pour un monstre
  expect(run(s, 'p1', { type: 'moveAlong', tokenId: pj().id, path: line(pj(), 1), mode: 'marche' }).log.at(-1)!.text).toBe("Ce n'est pas ton tour")
  s = run(s, 'host', { type: 'moveAlong', tokenId: gob().id, path: line(gob(), 5), mode: 'marche' }) // MJ pas limité, jamais sous 0
  expect([gob().x, s.combat!.pm![gob().id]]).toEqual([8, 0])
  s = run(s, 'host', { type: 'endTurn' })
  expect(s.combat!.pm![pj().id]).toBe(3) // recharge au tour suivant
  expect(run(s, 'p1', { type: 'moveAlong', tokenId: pj().id, path: line(pj(), 4), mode: 'silence' }).log.at(-1)!.text).toBe('Pas assez de PM (3 restants)')
  s = run(s, 'p1', { type: 'moveAlong', tokenId: pj().id, path: line(pj(), 2), mode: 'silence' })
  expect(s.combat!.pm![pj().id]).toBe(1)
  const drag = run(s, 'p1', { type: 'moveToken', tokenId: pj().id, x: 0, y: 0 }) // glisser refusé au joueur en combat
  expect([drag.tokens.find(t => t.playerId === 'p1')!.x, drag.log.at(-1)!.text]).toEqual([pj().x, 'En combat, cliquez une case : le chemin coûte des PM'])
})

test('marche silencieuse : journal visible du MJ seulement', () => {
  let s = setup()
  const p1 = s.tokens.find(t => t.playerId === 'p1')!
  s = run(s, 'p1', { type: 'moveAlong', tokenId: p1.id, path: [[p1.x, p1.y], [p1.x + 1, p1.y]], mode: 'silence' })
  const entry = s.log.at(-1)!
  expect(entry).toMatchObject({ text: 'Ana avance en marche silencieuse', hidden: true })
  expect(viewFor(s, 'p1').log.some(l => l.id === entry.id)).toBe(false)
  expect(viewFor(s, 'host').log.some(l => l.id === entry.id)).toBe(true)
})

test('figurines : personnage prédéfini perso:<id> accepté, id inconnu refusé', () => {
  let s = setup()
  s = run(s, 'p1', { type: 'setModel', model: 'perso:mage' })
  expect(s.players.p1.model).toBe('perso:mage')
  s = run(s, 'p1', { type: 'setModel', model: 'perso:inconnu' })
  expect(s.players.p1.model).toBe('perso:mage')
})

test('chemin : 100 × 100 vide, coin à coin en moins de 20 ms', () => {
  const m = grid(100, 100), me = [pawn('me', m.id, 0, 0)]
  findPath(m, me, { x: 0, y: 0 }, { x: 99, y: 99 }, { tokenId: 'me', isMj: false }) // échauffement
  const t0 = performance.now()
  const p = findPath(m, me, { x: 0, y: 0 }, { x: 99, y: 99 }, { tokenId: 'me', isMj: false })
  expect(performance.now() - t0).toBeLessThan(20)
  expect(p).toHaveLength(199)
})

test('pion caché : le chemin passe la validation, le pion s\'arrête juste avant, PM = cases parcourues, rien ne le trahit', () => {
  let s = setup()
  s = run(s, 'host', { type: 'updateMap', id: s.activeMapId, patch: { fog: true } }) // rien de révélé : tout est caché
  const pj = () => s.tokens.find(t => t.playerId === 'p1')!, { x, y } = pj()
  s = run(s, 'host', { type: 'addMonster', monster: { name: 'Gob', hp: 5, init: -20, xp: 0, atk: '1d4' }, x: x + 3, y }, { type: 'startCombat' })
  const gob = s.tokens.find(t => t.monster)!
  expect(seenTokens(s.maps[0], s.tokens, 'p1', false).map(t => t.id)).toEqual([pj().id])
  expect(seenTokens(s.maps[0], s.tokens, 'p1', true)).toHaveLength(2)
  const line = (n: number) => Array.from({ length: n + 1 }, (_, k) => [x + k, y] as [number, number])
  const before = s.log.length
  s = run(s, 'p1', { type: 'moveAlong', tokenId: pj().id, path: line(3), mode: 'marche' })
  expect([pj().x, pj().walk!.path, s.combat!.pm![pj().id]]).toEqual([x + 2, line(2), 1])
  const fresh = s.log.slice(before)
  expect(fresh).toEqual([expect.objectContaining({ text: 'Déplacement interrompu', to: 'p1' })])
  expect(fresh.some(l => l.text.includes('Gob'))).toBe(false)
  // bloqué dès la première case : rien du tout
  s = run(s, 'host', { type: 'moveToken', tokenId: gob.id, x: x + 3, y })
  expect(reduce(s, { type: 'moveAlong', tokenId: pj().id, path: [[x + 2, y], [x + 3, y]], mode: 'marche' }, 'p1')).toBe(s)
  // le MJ voit tout : refusé comme avant
  expect(run(s, 'host', { type: 'moveAlong', tokenId: pj().id, path: [[x + 2, y], [x + 3, y]], mode: 'marche' }).log.at(-1)!.text).toBe('Case occupée')
  // monstre visible : refusé « Case occupée » au joueur aussi
  s = run(s, 'host', { type: 'fogAll', reveal: true })
  const seen = run(s, 'p1', { type: 'moveAlong', tokenId: pj().id, path: [[x + 2, y], [x + 3, y]], mode: 'marche' })
  expect([seen.log.at(-1)!.text, seen.tokens.find(t => t.playerId === 'p1')!.x]).toEqual(['Case occupée', x + 2])
})

test('fx : sort, attaque avec ou sans arme, coup reçu, objet, attaque de monstre ; pas sur un jet', () => {
  let s = setup()
  const { x, y } = s.tokens[0]
  s = run(s, 'host', { type: 'addMonster', monster: { name: 'Gob', hp: 999, init: 0, xp: 0, atk: '1d4' }, x: x + 1, y })
  const pj = s.tokens.find(t => t.playerId === 'p1')!.id, gob = s.tokens.find(t => t.monster)!.id
  const fxOf = (st: GameState, n = 1) => st.log.slice(-n).map(l => l.fx)
  expect(fxOf(run(s, 'p1', { type: 'useSkill', skillId: 'h1' }))).toEqual([[{ tokenId: pj, fx: 'spell' }]]) // soin sur soi, PV pleins : seule l'entrée du sort
  expect(fxOf(run(s, 'p1', { type: 'useSkill', skillId: null, targetId: gob }), 2)).toEqual([[{ tokenId: pj, fx: 'punch' }], [{ tokenId: gob, fx: 'hit' }]])
  const shield = run(s, 'host', { type: 'giveItem', playerId: 'p1', item: { name: 'Pavois', model: 'bouclier' }, equip: true })
  expect(fxOf(run(shield, 'p1', { type: 'useSkill', skillId: null, targetId: gob }), 2)[0]).toEqual([{ tokenId: pj, fx: 'punch' }]) // bouclier seul
  const sword = run(shield, 'host', { type: 'giveItem', playerId: 'p1', item: { name: 'Lame', model: 'epee' }, equip: true })
  expect(fxOf(run(sword, 'p1', { type: 'useSkill', skillId: null, targetId: gob }), 2)[0]).toEqual([{ tokenId: pj, fx: 'attack' }]) // épée + bouclier
  s = run(s, 'host', { type: 'giveItem', playerId: 'p1', item: { name: 'Épée', slot: 'mainD' }, equip: true }, { type: 'giveItem', playerId: 'p1', item: { name: 'Potion', hp: '1' } })
  expect(fxOf(run(s, 'p1', { type: 'useSkill', skillId: null, targetId: gob }), 2)[0]).toEqual([{ tokenId: pj, fx: 'attack' }]) // objet sans modèle en main
  expect(fxOf(run(s, 'host', { type: 'monsterAttack', tokenId: gob, targetId: pj }), 2)).toEqual([[{ tokenId: gob, fx: 'attack' }], [{ tokenId: pj, fx: 'hit' }]])
  expect(fxOf(run(s, 'host', { type: 'applyHp', tokenId: gob, delta: -3 }))).toEqual([[{ tokenId: gob, fx: 'hit' }]])
  s = run(s, 'host', { type: 'applyHp', tokenId: gob, delta: -3 })
  expect(fxOf(run(s, 'host', { type: 'applyHp', tokenId: gob, delta: 3 }))).toEqual([undefined]) // soin : pas de fx
  expect(fxOf(run(s, 'p1', { type: 'useItem', itemId: s.players.p1.character!.inventory[0].id }))).toEqual([[{ tokenId: pj, fx: 'interact' }]])
  expect(fxOf(run(s, 'host', { type: 'roll', sides: 20, count: 1, mod: 0, hidden: true }))).toEqual([undefined])
})

test('Item.model : gardé si connu, impose le slot du catalogue, retiré sinon', () => {
  expect(sanitizeItem({ name: 'Épée', model: 'epee', slot: 'casque' })).toMatchObject({ model: 'epee', slot: 'mainD' })
  expect(sanitizeItem({ name: 'Truc', model: 'toString', slot: 'bague' })).not.toHaveProperty('model')
  expect(sanitizeItem({ name: 'Truc', model: 'toString', slot: 'bague' })?.slot).toBe('bague')
  for (const p of ITEM_PRESETS) expect(sanitizeItem(p)).toMatchObject(p)
  const c = importCharacter({ classId: Object.keys(CLASSES)[0], equipment: { mainG: { name: 'Épée', model: 'epee' }, mainD: { name: 'Dague', model: 'dague' } } })
  expect([c.equipment.mainD?.model, c.equipment.mainG, c.inventory.map(i => i.model)]).toEqual(['dague', undefined, ['epee']])
})

/** Joueur Ana (healer) et un gobelin à `dx` cases à droite ; initiative du gobelin ≤ 0 : le joueur commence. */
function duel(dx = 1, hp = 999) {
  let s = setup()
  const { x, y } = s.tokens[0]
  s = run(s, 'host', { type: 'addMonster', monster: { name: 'Gob', hp, init: -20, xp: 0, atk: '1d4' }, x: x + dx, y })
  return { s, pj: s.tokens.find(t => t.playerId === 'p1')!.id, gob: s.tokens.find(t => t.monster)!.id }
}

test('bug « au sol » : un joueur à 0 PV au début du combat garde sa place, son tour revient après un soin', () => {
  let { s, pj, gob } = duel(3)
  s = run(s, 'host', { type: 'applyHp', tokenId: pj, delta: -99 }, { type: 'startCombat' })
  expect(s.combat!.order.map(o => o.tokenId).sort()).toEqual([pj, gob].sort()) // avant : le joueur à terre était retiré de l'ordre pour tout le combat
  expect(s.combat!.order[s.combat!.turn].tokenId).toBe(gob) // son tour est sauté tant qu'il est à terre
  s = run(s, 'host', { type: 'applyHp', tokenId: pj, delta: 5 }, { type: 'endTurn' })
  expect([s.combat!.order[s.combat!.turn].tokenId, s.combat!.pm![pj]]).toEqual([pj, 3])
  const at = s.tokens.find(t => t.id === pj)!
  s = run(s, 'p1', { type: 'moveAlong', tokenId: pj, path: [[at.x, at.y], [at.x, at.y + 1]], mode: 'marche' })
  expect(s.tokens.find(t => t.id === pj)!.y).toBe(at.y + 1)
  // hors combat : rien ne bloque après un soin
  s = run(s, 'host', { type: 'endCombat' }, { type: 'applyHp', tokenId: pj, delta: -99 }, { type: 'applyHp', tokenId: pj, delta: 3 })
  s = run(s, 'p1', { type: 'moveAlong', tokenId: pj, path: [[at.x, at.y + 1], [at.x, at.y + 2]], mode: 'marche' })
  expect(s.tokens.find(t => t.id === pj)!.y).toBe(at.y + 2)
})

test('useSkill : attaque sans cible refusée, soin sans cible sur soi, portée, arme', () => {
  let { s, gob } = duel(3)
  const noTarget = run(s, 'p1', { type: 'useSkill', skillId: null })
  expect(noTarget.log.at(-1)).toMatchObject({ text: 'Choisis une cible', to: 'p1', toast: true })
  s.players.p1.character!.hp = 1
  expect(run(s, 'p1', { type: 'useSkill', skillId: 'h1' }).players.p1.character!.hp).toBeGreaterThan(1) // soin : sur soi
  const far = run(s, 'p1', { type: 'useSkill', skillId: null, targetId: gob })
  expect([far.log.at(-1)!.text, far.log.at(-1)!.to]).toEqual(['Hors de portée (1 case)', 'p1'])
  s = run(s, 'host', { type: 'giveItem', playerId: 'p1', item: ITEM_PRESETS.find(i => i.model === 'arc'), equip: true })
  s = run(s, 'p1', { type: 'useSkill', skillId: null, targetId: gob })
  expect(s.log.find(l => l.kind === 'skill')!.text).toContain('Attaque (Arc court) : 1d8 →')
  expect(s.tokens.find(t => t.id === gob)!.monster!.hp).toBeLessThan(999)
  // le MJ n'est pas limité par la portée
  const mj = structuredClone(duel(3).s); mj.players.p1.role = 'mj'
  expect(run(mj, 'p1', { type: 'useSkill', skillId: null, targetId: gob }).log.at(-1)!.text).not.toBe('Hors de portée (1 case)')
})

test('portées : table par classe, défaut, sans effet = 0, arme main droite puis gauche', () => {
  const c = (classId: 'assassin' | 'healer' | 'ranger' | 'guerrier') => newCharacter(classId, 'X')
  expect([skillRange(c('assassin'), 'n2'), skillRange(c('assassin'), 'e1'), skillRange(c('ranger'), 'ar1'), skillRange(c('guerrier'), 'la1')]).toEqual([6, 1, 10, 2])
  expect([skillRange(c('healer'), 'h1'), skillRange(c('healer'), 'e1')]).toEqual([6, 0]) // e1 du healer (Malédiction) : ni dégâts ni soin
  const w = c('ranger')
  expect(skillRange(w, null)).toBe(1)
  w.equipment.mainG = { id: 'a', name: 'Arc', qty: 1, dice: '1d8', range: 6 }
  expect(skillRange(w, null)).toBe(6)
  w.equipment.mainD = { id: 'b', name: 'Dague', qty: 1, dice: '1d4', range: 1 }
  expect(skillRange(w, null)).toBe(1) // main droite prioritaire
  expect(sanitizeItem({ name: 'Arc', dice: '1d8', range: 99 })).toMatchObject({ dice: '1d8', range: 30 })
  expect(sanitizeItem({ name: 'Truc', dice: 'beaucoup' })).not.toHaveProperty('dice')
  expect([importCharacter({ classId: 'healer', actionsPerTurn: 9 }).actionsPerTurn, importCharacter({ classId: 'healer' }).actionsPerTurn]).toEqual([5, undefined])
})

test('combat : attaque et compétence à son tour, 1 action par tour (actionsPerTurn), MJ libre', () => {
  let { s, pj, gob } = duel(1)
  s = run(s, 'host', { type: 'startCombat' })
  s = run(s, 'p1', { type: 'useSkill', skillId: null, targetId: gob })
  const again = run(s, 'p1', { type: 'useSkill', skillId: null, targetId: gob })
  expect(again.log.at(-1)).toMatchObject({ text: "Plus d'action ce tour", to: 'p1' })
  const item = run(s, 'host', { type: 'giveItem', playerId: 'p1', item: { name: 'Potion', hp: '1' } })
  expect(run(item, 'p1', { type: 'useItem', itemId: item.players.p1.character!.inventory[0].id }).log.at(-1)!.text).toContain('utilise Potion') // objet : hors limite
  s.players.p1.character!.actionsPerTurn = 2
  s = run(s, 'p1', { type: 'useSkill', skillId: null, targetId: gob })
  expect(s.combat!.acts![pj]).toBe(2)
  s = run(s, 'p1', { type: 'endTurn' })
  expect(run(s, 'p1', { type: 'useSkill', skillId: null, targetId: gob }).log.at(-1)).toMatchObject({ text: "Ce n'est pas ton tour", to: 'p1' })
  s = run(s, 'host', { type: 'endTurn' })
  expect(s.combat!.acts![pj]).toBe(0) // remis à zéro au début de son tour
  const mj = structuredClone(again); mj.players.p1.role = 'mj'
  expect(run(mj, 'p1', { type: 'useSkill', skillId: null, targetId: gob }).combat!.acts![pj]).toBe(2)
})

test('roll : avantage / désavantage sur 1d20, ignoré sinon ; cooldown de 3 s', () => {
  let s = setup()
  const rnd = vi.spyOn(Math, 'random')
  rnd.mockReturnValueOnce(0.2).mockReturnValueOnce(0.8) // 5 puis 17
  s = run(s, 'p1', { type: 'roll', sides: 20, count: 1, mod: 3, adv: 'avantage' })
  expect(s.log.at(-1)!.dice).toMatchObject({ values: [5, 17], kept: 1 })
  expect(s.log.at(-1)!.text).toBe('Ana lance 1d20+3 — avantage : 5 / 17 → 17 (+3 = 20)')
  expect(keptDice(s.log.at(-1)!.dice!)).toEqual([17])
  rnd.mockReturnValueOnce(0.2).mockReturnValueOnce(0.8)
  s = run(cool(s), 'p1', { type: 'roll', sides: 20, count: 1, mod: 0, adv: 'desavantage' })
  expect([s.log.at(-1)!.dice!.kept, s.log.at(-1)!.text]).toEqual([0, 'Ana lance 1d20 — désavantage : 5 / 17 → 5'])
  rnd.mockRestore()
  s = run(cool(s), 'p1', { type: 'roll', sides: 6, count: 3, mod: 0, adv: 'avantage' })
  expect(s.log.at(-1)!.dice!.values).toHaveLength(3)
  expect(s.log.at(-1)!.dice).not.toHaveProperty('kept')
  // cooldown, MJ compris
  const now = vi.spyOn(Date, 'now').mockReturnValue(1_000_000)
  s = run(cool(s), 'p1', { type: 'roll', sides: 6, count: 1, mod: 0 }, { type: 'roll', sides: 6, count: 1, mod: 0 })
  expect(s.log.at(-1)).toMatchObject({ text: 'Attends avant de relancer', to: 'p1', toast: true })
  s = run(s, 'host', { type: 'roll', sides: 6, count: 1, mod: 0 }, { type: 'roll', sides: 6, count: 1, mod: 0 })
  expect(s.log.at(-1)!.to).toBe('host')
  now.mockReturnValue(1_003_000)
  expect(run(s, 'p1', { type: 'roll', sides: 6, count: 1, mod: 0 }).log.at(-1)!.kind).toBe('roll')
  now.mockRestore()
})

test('initiative manuelle : demande, jet du joueur une fois, saisie MJ, ordre, annulation', () => {
  let { s, pj, gob } = duel(2)
  s = run(s, 'host', { type: 'prepareCombat' })
  expect(s.initiative).toEqual({ entries: { [pj]: null, [gob]: null } })
  expect(s.log.at(-1)).toMatchObject({ text: 'Lance ton initiative', to: 'p1', toast: true })
  expect(viewFor(s, 'p1').initiative).toBeDefined() // les joueurs voient la demande et les valeurs
  s = run(s, 'p1', { type: 'rollInitiative' })
  const v = s.initiative!.entries[pj]!
  expect(s.log.at(-1)).toMatchObject({ kind: 'roll', dice: { sides: 20, values: [v], mod: 0 } })
  expect(run(s, 'p1', { type: 'rollInitiative' }).log.at(-1)).toMatchObject({ text: 'Initiative déjà lancée', to: 'p1' })
  expect(reduce(s, { type: 'setInitiative', tokenId: pj, value: 99 }, 'p1')).toBe(s) // MJ seulement
  s = run(s, 'host', { type: 'setInitiative', tokenId: gob, value: 30 })
  s = run(s, 'host', { type: 'beginCombat' })
  expect([s.initiative, s.combat!.order.map(o => o.tokenId), s.combat!.order[0].init]).toEqual([undefined, [gob, pj], 30])
  // valeurs manquantes tirées, ordre explicite du MJ, annulation
  s = run(s, 'host', { type: 'endCombat' }, { type: 'prepareCombat' }, { type: 'rollInitiativeFor', tokenId: gob })
  expect(typeof s.initiative!.entries[gob]).toBe('number')
  const ordered = run(s, 'host', { type: 'beginCombat', order: [pj, gob] })
  expect(ordered.combat!.order.map(o => o.tokenId)).toEqual([pj, gob])
  expect(typeof ordered.combat!.order[0].init).toBe('number')
  expect(run(s, 'host', { type: 'cancelInitiative' }).initiative).toBeUndefined()
})
