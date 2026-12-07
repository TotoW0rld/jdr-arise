import { useState } from 'react'
import { defense, importCharacter, maxHp, maxMp, mpRegen, newCharacter, power, rank, unlockedSkills, xpNeeded } from '../game/rules'
import { ATTRS, CLASSES, SLOTS, type Attr, type Character, type ClassId, type DiceSkin, type Item, type Skill, type Slot } from '../game/types'
import { CHARACTERS, presetOf, type CharacterId } from '../game/characters'
import { itemModel } from '../game/items'
import { dispatch } from '../net/session'
import { DiceSkinPicker } from './DiceSkinPicker'
import { Btn, ModelField, Modal, download, readFile } from './kit'

export type SheetTab = 'profil' | 'competences' | 'inventaire'

/** Choix d'une des 5 classes, ou import d'une fiche JSON. */
export function CharacterPicker({ playerName, onClose }: { playerName: string; onClose?: () => void }) {
  const [name, setName] = useState(playerName)
  const [error, setError] = useState('')
  return (
    <Modal title="Sélection de la fiche" onClose={onClose} wide>
      <label className="block mb-3 max-w-xs">
        <span className="label">Nom du personnage</span>
        <input className="input mt-1" value={name} maxLength={30} onChange={e => setName(e.target.value)} />
      </label>
      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-2">
        {Object.values(CLASSES).map(def => (
          <button key={def.id} type="button" style={{ '--accent': def.accent } as React.CSSProperties}
            className="sys p-3 text-left cursor-pointer hover:bg-accent/10 transition-colors"
            onClick={() => { dispatch({ type: 'setCharacter', character: newCharacter(def.id as ClassId, name) }); onClose?.() }}>
            <div className="text-lg font-bold text-accent tracking-wider uppercase">{def.nom}</div>
            <div className="font-mono text-xs text-dim my-1.5 grid grid-cols-3 gap-x-2">
              {(Object.keys(ATTRS) as Attr[]).map(a => <span key={a} className={def.statsBase[a] > 2 ? 'text-accent' : ''}>{a.toUpperCase()} {def.statsBase[a]}</span>)}
            </div>
            <div className="text-xs text-dim leading-snug">
              {Object.keys(def.subclasses).length
                ? `Voies (niv. ${def.subclassUnlockLevel}) : ${Object.values(def.subclasses).map(s => s.name).join(', ')}`
                : `${def.slotLimit} emplacements de sorts · ${[...new Set(def.skills.map(s => s.groupLabel))].join(', ')}`}
            </div>
          </button>
        ))}
      </div>
      <div className="mt-4 flex items-center gap-3">
        <label className="btn">
          Importer une fiche (.json)
          <input type="file" accept="application/json,.json" className="sr-only" onChange={async e => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            try { dispatch({ type: 'setCharacter', character: importCharacter(JSON.parse(await readFile(file, 'text'))) }); onClose?.() }
            catch (err) { setError((err as Error).message) }
          }} />
        </label>
        <span className="text-xs text-dim">Export de cette application, ou <code>JSON.stringify(localStorage)</code> depuis une fiche HTML sauvegardée.</span>
      </div>
      {error && <p role="alert" className="text-hp text-sm mt-2">{error}</p>}
    </Modal>
  )
}

/** Choix d'un personnage 3D prédéfini (`perso:<id>`) ; « Aucun » retire toute figurine. */
function PresetPicker({ model }: { model?: string }) {
  const cur = presetOf(model)
  const set = (m: string | null) => m !== (model ?? null) && dispatch({ type: 'setModel', model: m })
  return (
    <div>
      <div className="label mb-1">Personnage 3D</div>
      <div className="grid grid-cols-2 gap-1" role="group" aria-label="Personnage 3D">
        {(Object.keys(CHARACTERS) as CharacterId[]).map(id => (
          <Btn key={id} on={cur === id} aria-pressed={cur === id} onClick={() => set(`perso:${id}`)}>{CHARACTERS[id].label}</Btn>
        ))}
        <Btn on={!model} aria-pressed={!model} onClick={() => set(null)}>Aucun (pion simple)</Btn>
      </div>
    </div>
  )
}

function Profil({ c, changeClass, playerId, model, diceSkin }: { c: Character; changeClass?: () => void; playerId?: string; model?: string; diceSkin?: DiceSkin }) {
  const ro = !changeClass
  const def = CLASSES[c.classId]
  const r = rank(c.level)
  const [pending, setPending] = useState<string | null>(null)
  const subs = Object.values(def.subclasses)
  return (
    <div className="grid md:grid-cols-2 gap-4">
      <div className="space-y-3">
        <label className="block"><span className="label">Pseudo</span>
          <input className="input mt-1" defaultValue={c.name} maxLength={30} readOnly={ro} onBlur={e => e.target.value.trim() && e.target.value !== c.name && dispatch({ type: 'patchChar', name: e.target.value })} />
        </label>
        <div className="flex gap-4 items-center">
          <div className="w-14 h-14 grid place-items-center border-2 text-3xl font-bold" style={{ borderColor: r.color, color: r.color }}>{r.letter}</div>
          <div>
            <div style={{ color: r.color }} className="font-bold">{r.title}</div>
            <div className="font-mono text-sm">Niveau {c.level} · XP {c.xp} / {xpNeeded(c.level) ?? 'MAX'}</div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-sm">
          <span><span className="text-dim">PV max </span>{maxHp(c)}</span><span><span className="text-dim">MP max </span>{maxMp(c)}</span>
          <span><span className="text-dim">DEF </span>{defense(c)}</span><span><span className="text-dim">Regen </span>+{mpRegen(c)} MP/tour</span>
          <span><span className="text-dim">Bonus dégâts/soins </span>+{power(c)}</span><span><span className="text-dim">Crédits </span><span className="text-gold">{c.gold}</span></span>
        </div>
        <label className="block max-w-40"><span className="label">Attaque de base (dés)</span>
          <input className="input mt-1" defaultValue={c.atk} maxLength={20} readOnly={ro} onBlur={e => dispatch({ type: 'patchChar', atk: e.target.value })} />
        </label>
        {!ro && <PresetPicker model={model} />}
        {!ro && <ModelField label="Importer ma figurine 3D (.glb)" model={presetOf(model) ? undefined : model} onChange={m => dispatch({ type: 'setModel', model: m })} />}
        {!ro && <div><div className="label mb-1">Skin de mes dés</div><DiceSkinPicker skin={diceSkin ?? 'classique'} /></div>}
        <div className="flex gap-2 flex-wrap pt-2">
          <Btn onClick={() => download(`fiche-${c.name}.json`, c)}>Exporter la fiche</Btn>
          {changeClass && <Btn danger onClick={changeClass}>Changer de fiche…</Btn>}
        </div>
      </div>

      <div className="space-y-3">
        <div>
          <div className="label mb-1">Attributs {c.bonusPoints > 0 && <span className="text-gold">· {c.bonusPoints} point(s) à répartir</span>}</div>
          <div className="grid grid-cols-3 gap-1.5">
            {(Object.keys(ATTRS) as Attr[]).map(a => (
              <div key={a} className="border border-line p-1.5 text-center">
                <div className="label">{ATTRS[a]}</div>
                <div className="font-mono text-xl">{c.attrs[a]}</div>
                {c.bonusPoints > 0 && !ro && <Btn className="w-full py-0! mt-1" aria-label={`Augmenter ${ATTRS[a]}`} onClick={() => dispatch({ type: 'spendPoint', attr: a })}>+</Btn>}
              </div>
            ))}
          </div>
        </div>
        {subs.length > 0 && (
          <div>
            <div className="label mb-1">Spécialisation</div>
            {c.subclass ? (
              <div className="border p-2" style={{ borderColor: def.subclasses[c.subclass].color }}>
                <div className="font-bold" style={{ color: def.subclasses[c.subclass].color }}>{def.subclasses[c.subclass].icon} {def.subclasses[c.subclass].name}</div>
                <div className="text-sm text-dim">{def.subclasses[c.subclass].passif}</div>
              </div>
            ) : c.level < def.subclassUnlockLevel ? (
              <p className="text-sm text-dim border border-line p-2">Disponible au niveau {def.subclassUnlockLevel} (niv. {c.level} actuellement).</p>
            ) : ro ? (
              playerId && <Btn on={c.subclassAllowed} onClick={() => dispatch({ type: 'allowSubclass', playerId, allowed: !c.subclassAllowed })}>{c.subclassAllowed ? 'Retirer l\'autorisation' : 'Autoriser la spécialisation'}</Btn>
            ) : (
              <div className="space-y-1.5">
                {!c.subclassAllowed && <p className="text-sm text-gold">En attente de l'autorisation du MJ</p>}
                {subs.map(s => (
                  <div key={s.id} className="border p-2" style={{ borderColor: pending === s.id ? s.color : 'var(--color-line)' }}>
                    <div className="flex justify-between gap-2 items-start">
                      <div>
                        <div className="font-bold" style={{ color: s.color }}>{s.icon} {s.name}</div>
                        <div className="text-xs text-dim">{s.desc} — {s.passif}</div>
                      </div>
                      {!c.subclassAllowed ? null : pending === s.id
                        ? <span className="flex gap-1 shrink-0"><Btn on onClick={() => dispatch({ type: 'chooseSubclass', id: s.id })}>Confirmer</Btn><Btn onClick={() => setPending(null)}>Annuler</Btn></span>
                        : <Btn className="shrink-0" onClick={() => setPending(s.id)}>Choisir</Btn>}
                    </div>
                    {pending === s.id && <p className="text-xs text-gold mt-1">⚠ Ce choix est définitif.</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

/** Nom, icône, coût, cooldown, effets et description d'une compétence (fiche + popup de niveau). */
export const SkillInfo = ({ s }: { s: Skill }) => (
  <>
    <div className="flex justify-between gap-2">
      <span className="font-bold">{s.icon} {s.name}</span>
      <span className="font-mono text-xs text-mp shrink-0">{s.cost} MP · {s.cd}T</span>
    </div>
    <div className="font-mono text-xs">
      {s.dmg && <span className="text-hp mr-2">{s.dmg}</span>}
      {s.heal && <span className="text-emerald-400 mr-2">{s.heal}</span>}
      {s.effect && <span className="text-dim">{s.effect}</span>}
    </div>
    <p className="text-xs text-dim leading-snug mt-0.5">{s.desc}</p>
  </>
)

function Competences({ c, showLocked, ro }: { c: Character; showLocked: boolean; ro: boolean }) {
  const def = CLASSES[c.classId]
  const unlocked = unlockedSkills(c)
  const groups = [...new Set(def.skills.map(s => (def.slotLimit ? s.groupLabel : s.group)))]
    .filter(g => def.slotLimit || g === 'base' || !c.subclass || g === c.subclass)
  return (
    <div className="space-y-4">
      {def.slotLimit > 0 && <p className="text-sm"><span className="text-accent font-mono">{c.slots.length} / {def.slotLimit}</span> <span className="text-dim">sorts équipés dans la barre d'actions.</span></p>}
      {groups.map(g => {
        // le joueur ne voit que ses compétences débloquées (surprise au déblocage) ; le MJ voit tout
        const skills = def.skills.filter(s => (def.slotLimit ? s.groupLabel : s.group) === g && (showLocked || unlocked.includes(s)))
        if (!skills.length) return null
        return (
          <div key={g}>
            <div className="label text-accent! mb-1.5">{skills[0].groupLabel}{def.subclasses[g] ? ` — ${def.subclasses[g].passif}` : ''}</div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
              {skills.map(s => {
                const locked = s.unlockAt > c.level || (s.group !== 'base' && s.group !== c.subclass)
                const equipped = c.slots.includes(s.id)
                return (
                  <div key={s.id} className={`border p-2 text-sm ${locked ? 'border-line opacity-45' : equipped ? 'border-accent' : 'border-line'}`}>
                    <SkillInfo s={s} />
                    <div className="flex justify-between items-center mt-1">
                      <span className="label">{locked ? `🔒 Niveau ${s.unlockAt}` : `Rang ${s.level}`}</span>
                      {def.slotLimit > 0 && !locked && !ro && <Btn className="py-0!" on={equipped} onClick={() => dispatch({ type: 'toggleSlot', skillId: s.id })}>{equipped ? 'Retirer' : 'Équiper'}</Btn>}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/** Pastille « 3D » d'un objet porté visiblement par le personnage 3D. */
const Mark3D = ({ model }: { model?: string }) => itemModel(model)
  ? <span className="ml-1 align-middle font-mono text-[10px] leading-none px-1 py-px border border-accent/60 text-accent" title="Visible sur le personnage 3D" aria-label="Visible sur le personnage 3D" role="img">3D</span>
  : null

/** Dés et portée d'une arme, s'ils sont donnés. */
const weaponText = (i: Item) => [i.dice && `⚔ ${i.dice}`, i.range && `portée ${i.range === 1 ? 'contact' : `${i.range} cases`}`].filter(Boolean).join(', ')

function Inventaire({ c, ro }: { c: Character; ro: boolean }) {
  return (
    <div className="grid md:grid-cols-2 gap-4">
      <div>
        <div className="label mb-1.5">Équipement</div>
        <div className="grid grid-cols-2 gap-1.5">
          {(Object.keys(SLOTS) as Slot[]).map(slot => {
            const item = c.equipment[slot]
            return (
              <div key={slot} className={`border p-2 min-h-16 ${item ? 'border-accent/60' : 'border-line border-dashed'}`}>
                <div className="label">{SLOTS[slot]}</div>
                {item ? (
                  <div className="flex justify-between items-start gap-1">
                    <div className="min-w-0"><div className="font-semibold truncate">{item.name}<Mark3D model={item.model} /></div>{(item.desc || weaponText(item)) && <div className="text-xs text-dim">{[weaponText(item), item.desc].filter(Boolean).join(' · ')}</div>}</div>
                    {!ro && <Btn className="py-0! shrink-0" aria-label={`Retirer ${item.name}`} onClick={() => dispatch({ type: 'unequip', slot })}>Retirer</Btn>}
                  </div>
                ) : <div className="text-dim text-sm">— vide —</div>}
              </div>
            )
          })}
        </div>
      </div>
      <div>
        <div className="label mb-1.5 flex justify-between"><span>Inventaire dimensionnel</span><span className="text-gold">{c.gold} crédits</span></div>
        {c.inventory.length === 0 && <p className="text-dim text-sm border border-line border-dashed p-3">Inventaire vide. Le MJ attribue les objets et le butin.</p>}
        <ul className="space-y-1">
          {c.inventory.map(item => (
            <li key={item.id} className="border border-line p-2 flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <div className="font-semibold truncate">{item.name}{item.qty > 1 && <span className="font-mono text-dim"> ×{item.qty}</span>}<Mark3D model={item.model} /></div>
                <div className="text-xs text-dim">
                  {[item.slot && SLOTS[item.slot], weaponText(item), item.hp && `+${item.hp} PV`, item.mp && `+${item.mp} MP`, item.desc].filter(Boolean).join(' · ')}
                </div>
              </div>
              {!ro && (item.hp || item.mp) && <Btn onClick={() => dispatch({ type: 'useItem', itemId: item.id })}>Utiliser</Btn>}
              {!ro && item.slot && <Btn onClick={() => dispatch({ type: 'equip', itemId: item.id })}>Équiper</Btn>}
              {!ro && <Btn danger aria-label={`Jeter ${item.name}`} onClick={() => confirm(`Jeter ${item.name} ?`) && dispatch({ type: 'dropItem', itemId: item.id })}>✕</Btn>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

export function Sheet({ c, tab, setTab, onClose, changeClass, playerId, model, diceSkin, showLocked = false }: { c: Character; model?: string; diceSkin?: DiceSkin; showLocked?: boolean; tab: SheetTab; setTab: (t: SheetTab) => void; onClose: () => void; changeClass?: () => void; playerId?: string }) {
  // sans changeClass = fiche d'un autre (vue MJ) : lecture seule, les actions du moteur visent toujours le perso de l'émetteur
  const tabs: [SheetTab, string][] = [['profil', 'Profil'], ['competences', 'Compétences'], ['inventaire', 'Inventaire & équipement']]
  return (
    <Modal wide onClose={onClose} title={`Fiche — ${c.name} · ${CLASSES[c.classId].nom}`}>
      <div className="flex gap-1.5 mb-4" role="tablist">
        {tabs.map(([id, label]) => <Btn key={id} role="tab" aria-selected={tab === id} on={tab === id} onClick={() => setTab(id)}>{label}</Btn>)}
      </div>
      {tab === 'profil' && <Profil c={c} changeClass={changeClass} playerId={playerId} model={model} diceSkin={diceSkin} />}
      {tab === 'competences' && <Competences c={c} showLocked={showLocked} ro={!changeClass} />}
      {tab === 'inventaire' && <Inventaire c={c} ro={!changeClass} />}
    </Modal>
  )
}
