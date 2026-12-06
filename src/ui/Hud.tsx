import { activeTokenId, tokenName } from '../game/reducer'
import { actionBar, defense, maxHp, maxMp, maxPm, mpRegen, PM_BASE, power, rank, skillEffect, xpNeeded } from '../game/rules'
import { CLASSES, MOVE_MODES, type GameState, type MoveMode, type Player, type Skill } from '../game/types'
import { dispatch } from '../net/session'
import { Bar, Btn, Win } from './kit'

function SkillButton({ skill, mp, cd, onUse }: { skill: Skill; mp: number; cd: number; onUse: () => void }) {
  const noMana = mp < skill.cost
  const auto = skillEffect(skill)
  return (
    <div className="group relative shrink-0">
      <button
        type="button" onClick={onUse} aria-disabled={cd > 0 || noMana}
        aria-label={`${skill.name}, ${skill.cost} mana${cd > 0 ? `, recharge ${cd} tours` : ''}`}
        className={`relative w-[68px] h-[68px] border flex flex-col items-center justify-between py-1 cursor-pointer transition-colors
          ${cd > 0 || noMana ? 'border-line opacity-60' : 'border-accent/40 hover:border-accent hover:bg-accent/10'}`}
      >
        <span className="text-xl leading-none">{skill.icon}</span>
        <span className="text-[10px] leading-tight px-0.5 text-center line-clamp-2">{skill.name}</span>
        <span className={`absolute top-0 right-0 px-1 font-mono text-[10px] ${noMana ? 'text-hp' : 'text-mp'} bg-black/70`}>{skill.cost}</span>
        {cd > 0 && <span className="absolute inset-0 grid place-items-center bg-black/75 font-mono text-xl text-gold">{cd}<span className="sr-only"> tours</span></span>}
      </button>
      <div role="tooltip" className="sys hidden group-hover:block group-focus-within:block absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-64 p-2 z-30 text-sm pointer-events-none">
        <div className="font-bold text-accent">{skill.icon} {skill.name}</div>
        <div className="label mb-1">{skill.groupLabel} · niv. {skill.level} · {skill.cost} MP · recharge {skill.cd}T</div>
        {skill.dmg && <div><span className="text-dim">Dégâts </span><span className="font-mono text-hp">{skill.dmg}</span></div>}
        {skill.heal && <div><span className="text-dim">Soin </span><span className="font-mono text-emerald-400">{skill.heal}</span></div>}
        {skill.effect && <div><span className="text-dim">Effet </span>{skill.effect}</div>}
        <p className="text-dim mt-1 leading-snug">{skill.desc}</p>
        {!auto && <p className="text-xs text-gold mt-1">Effet à arbitrer par le MJ (pas d'application automatique).</p>}
      </div>
    </div>
  )
}

const MODE_ICON: Record<MoveMode, string> = { marche: '🚶', course: '🏃', silence: '🤫' }
const MODE_SHORT: Record<MoveMode, string> = { marche: 'Marche', course: 'Course', silence: 'Silence' }
const MODE_TIP: Record<MoveMode, string> = {
  marche: '1 PM par case en combat.',
  course: 'Même coût que la marche (1 PM par case en combat).',
  silence: 'Plus lente, accroupi. Le MJ est prévenu.',
}

/** Mode de déplacement (local au client, touches 1/2/3) et PM restants du token dont c'est le tour : le sien (joueur) ou n'importe lequel (MJ). */
export function MoveBar({ me, state, mode, setMode }: { me: Player; state: GameState; mode: MoveMode; setMode: (m: MoveMode) => void }) {
  const t = state.tokens.find(t => t.id === activeTokenId(state))
  const pc = t?.playerId ? state.players[t.playerId]?.character : null
  const max = pc ? maxPm(pc) : PM_BASE
  const left = t && (me.role === 'mj' || t.playerId === me.id) ? state.combat?.pm?.[t.id] ?? max : null
  return (
    <div className="space-y-1">
      <div className="flex justify-between items-baseline leading-none">
        <span className="label">Déplacement</span>
        {left !== null && t && (
          <span className="font-mono text-sm" title={me.role === 'mj' ? `Points de mouvement de ${tokenName(state, t)}` : 'Points de mouvement restants ce tour'}>
            <span className="label text-accent!">PM </span><span className={left ? '' : 'text-hp'}>{left}</span><span className="text-dim"> / {max}</span>
          </span>
        )}
      </div>
      <div className="grid grid-cols-3 gap-px" role="group" aria-label="Mode de déplacement">
        {(Object.keys(MOVE_MODES) as MoveMode[]).map((m, i) => (
          <Btn key={m} on={m === mode} aria-pressed={m === mode} aria-label={MOVE_MODES[m]} className="px-0! text-[11px]!" title={`${MOVE_MODES[m]} (touche ${i + 1}) : ${MODE_TIP[m]}`} onClick={() => setMode(m)}>
            <span aria-hidden>{MODE_ICON[m]}</span> {MODE_SHORT[m]}
          </Btn>
        ))}
      </div>
    </div>
  )
}

export function Hud({ me, state, selected, openSheet, moveMode, setMoveMode }: { me: Player; state: GameState; selected: string | null; openSheet: (tab: 'profil' | 'competences' | 'inventaire') => void; moveMode: MoveMode; setMoveMode: (m: MoveMode) => void }) {
  const c = me.character!
  const def = CLASSES[c.classId]
  const r = rank(c.level)
  const myToken = state.tokens.find(t => t.playerId === me.id)
  const target = state.tokens.find(t => t.id === selected && t.mapId === state.activeMapId)
  const myTurn = !!state.combat && activeTokenId(state) === myToken?.id
  const need = xpNeeded(c.level)

  return (
    <div className="flex items-end gap-2 w-full">
      <Win className="w-72 shrink-0 p-2.5">
        <div className="flex items-center gap-2 mb-2">
          <div className="w-10 h-10 grid place-items-center border-2 text-xl font-bold shrink-0" style={{ borderColor: r.color, color: r.color }} title={`Rang ${r.letter} — ${r.title}`}>{r.letter}</div>
          <div className="min-w-0 flex-1">
            <div className="font-bold text-lg leading-none truncate">{c.name}</div>
            <div className="label text-accent!">{def.nom}{c.subclass ? ` · ${def.subclasses[c.subclass].name}` : ''}</div>
          </div>
          <div className="text-right leading-none">
            <div className="label">Niveau</div>
            <div className="font-mono text-2xl text-accent">{c.level}</div>
          </div>
        </div>
        <div className="space-y-1.5">
          <Bar label="PV" value={c.hp} max={maxHp(c)} color="var(--color-hp)" />
          <Bar label="MP" value={c.mp} max={maxMp(c)} color="var(--color-mp)" />
          <div>
            <Bar label="XP" slim value={c.xp} max={need ?? c.xp} color="var(--accent)" />
            <div className="flex justify-between font-mono text-[11px] text-dim mt-0.5">
              <span>XP {c.xp} / {need ?? 'MAX'}</span>
              <span>DEF {defense(c)} · +{mpRegen(c)} MP/tour{power(c) ? ` · +${power(c)} dégâts` : ''}</span>
            </div>
          </div>
        </div>
        {c.bonusPoints > 0 && <button className="mt-1.5 w-full text-xs text-gold border border-gold/40 py-0.5 cursor-pointer hover:bg-gold/10" onClick={() => openSheet('profil')}>{c.bonusPoints} point(s) d'évolution à répartir</button>}
      </Win>

      <Win className="flex-1 min-w-0" title={
        <span>Actions <span className="text-dim normal-case tracking-normal font-normal ml-2">{target ? `Cible : ${tokenName(state, target)}` : 'Aucune cible — cliquez un token sur la carte'}</span></span>
      } right={myTurn ? <span className="text-gold animate-pulse">À vous de jouer</span> : undefined}>
        <div className="flex gap-1.5 p-2 overflow-x-auto">
          <div className="shrink-0">
            <button type="button" className="w-[68px] h-[68px] border border-accent/40 hover:border-accent hover:bg-accent/10 flex flex-col items-center justify-between py-1 cursor-pointer"
              onClick={() => dispatch({ type: 'useSkill', skillId: null, targetId: target?.id })} title={`Attaque de base : ${c.atk}`}>
              <span className="text-xl leading-none">⚔️</span>
              <span className="text-[10px]">Attaque</span>
              <span className="font-mono text-[10px] text-dim">{c.atk}</span>
            </button>
          </div>
          {actionBar(c).map(s => (
            <SkillButton key={s.id} skill={s} mp={c.mp} cd={c.cooldowns[s.id] ?? 0} onUse={() => dispatch({ type: 'useSkill', skillId: s.id, targetId: target?.id })} />
          ))}
        </div>
      </Win>

      <Win className="shrink-0 p-2 grid grid-cols-2 gap-1.5 w-56">
        <div className="col-span-2"><MoveBar me={me} state={state} mode={moveMode} setMode={setMoveMode} /></div>
        <Btn className="col-span-2 py-1.5" on={myTurn} disabled={!!state.combat && !myTurn} onClick={() => dispatch({ type: 'endTurn' })}>⏳ Fin du tour</Btn>
        <Btn onClick={() => openSheet('profil')}>Fiche</Btn>
        <Btn onClick={() => openSheet('inventaire')}>Inventaire</Btn>
        <Btn onClick={() => openSheet('competences')}>Compétences</Btn>
        <Btn on={!!myToken?.light} disabled={!myToken} onClick={() => myToken && dispatch({ type: 'setLight', tokenId: myToken.id, on: !myToken.light })}>🔥 Torche</Btn>
      </Win>
    </div>
  )
}
