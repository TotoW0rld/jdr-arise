// Extrait les données de classe des fiches HTML (fiches/FIche_*.html) vers src/data/classes.json.
// Usage : npm run extract
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import assert from 'node:assert/strict'

const dir = new URL('../fiches/', import.meta.url)
const literal = (html, re, required = true) => {
  const m = html.match(re)
  if (!m) { assert(!required, `bloc introuvable : ${re}`); return undefined }
  // les blocs doivent rester des littéraux de données : on refuse tout code exécutable
  assert(!/=>|function|`|\$\{/.test(m[1]), `code inattendu dans ${re}`)
  return runInNewContext(`(${m[1]})`, {})
}
const clean = v => (v && v !== '—' ? v : undefined)

let xpCosts
const classes = {}
for (const file of readdirSync(dir).filter(f => /^fiche_.*\.html$/i.test(f)).sort()) {
  const html = readFileSync(new URL(file, dir), 'utf8')
  const info = literal(html, /const CLASSE_INFO = (\{[\s\S]*?\n\});/)
  const cdByLevel = literal(html, /const CD_BY_LEVEL = (\{[^}]*\});/)
  const raw = literal(html, /const (?:SKILL|SPELL)_DB = (\[[\s\S]*?\n\]);/)
  const subs = literal(html, /const SUBCLASS_DB = (\{[\s\S]*?\n\});/, false) ?? {}
  const xp = literal(html, /const xpCosts=(\[[^\]]*\]);/)
  xpCosts ??= xp
  // comparaison par JSON : les tableaux viennent de contextes vm distincts
  assert.equal(JSON.stringify(xp), JSON.stringify(xpCosts), `${file} : table d'XP différente des autres fiches`)

  const id = info.nom.toLowerCase()
  classes[id] = {
    id,
    nom: info.nom[0] + info.nom.slice(1).toLowerCase(),
    accent: html.match(/:root\s*\{\s*--[\w-]+:\s*(#[0-9a-f]{6})/i)[1],
    statsBase: info.statsBase,
    subclassUnlockLevel: Number(html.match(/const SUBCLASS_UNLOCK_LEVEL = (\d+)/)?.[1] ?? 0),
    // le Magicien équipe ses sorts dans un nombre limité d'emplacements
    slotLimit: html.match(/let equippedSlots = \[([^\]]*)\]/)?.[1].split(',').length ?? 0,
    subclasses: Object.fromEntries(Object.values(subs).map(s => [s.id, { id: s.id, name: s.name, icon: s.icon, color: s.color, desc: s.desc, passif: s.passif }])),
    skills: raw.map(s => {
      const level = s.skillLevel ?? s.spellLevel
      return {
        id: s.id, name: s.name, icon: s.icon,
        group: s.group ?? 'base', groupLabel: s.groupLabel ?? s.school,
        level, cost: s.cost, cd: s.cd ?? cdByLevel[level],
        dmg: clean(s.dmg), heal: clean(s.heal), effect: clean(s.effect),
        desc: s.desc, unlockAt: s.unlockAt,
      }
    }),
  }
  console.log(`${file} → ${id} : ${raw.length} compétences, ${Object.keys(subs).length} spécialisations`)
}
assert.equal(Object.keys(classes).length, 5, '5 classes attendues')
writeFileSync(new URL('../src/data/classes.json', import.meta.url), JSON.stringify({ xpCosts, classes }, null, 1))
