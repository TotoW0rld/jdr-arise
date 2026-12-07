import { useEffect, useRef, useState } from 'react'
import { activeTokenId, tokenHp, tokenName, type Action } from '../game/reducer'
import { ROLL_COOLDOWN_MS } from '../game/rules'
import { ATTRS, DICE_SKINS, type Attr, type GameState, type LogEntry, type Player } from '../game/types'
import { dispatch } from '../net/session'
import { diceAudio, setDiceAudio } from './diceSound'
import { DiceSkinPicker } from './DiceSkinPicker'
import { Btn, Win } from './kit'

const KIND: Record<LogEntry['kind'], string> = { roll: 'text-gold', skill: 'text-accent', system: 'text-dim', mj: 'text-fuchsia-300', hp: 'text-hp' }

export function Log({ log }: { log: LogEntry[] }) {
  const end = useRef<HTMLDivElement>(null)
  const last = log.at(-1)?.id
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [last])
  return (
    <Win title="Journal" className="flex flex-col min-h-0 flex-1">
      <div className="overflow-y-auto p-2 space-y-1 text-sm leading-snug" role="log" aria-live="off">
        {log.length === 0 && <p className="text-dim">— En attente d'actions —</p>}
        {log.map(l => <p key={l.id} className={`${KIND[l.kind]} ${l.hidden ? 'italic opacity-60' : ''}`} title={l.hidden ? 'Visible par le MJ uniquement' : undefined}>{l.text}</p>)}
        <div ref={end} />
      </div>
    </Win>
  )
}

type Adv = 'normal' | 'avantage' | 'desavantage'
const ADV: [Adv, string][] = [['normal', 'Normal'], ['avantage', 'Avantage'], ['desavantage', 'Désavantage']]

export function Dice({ me }: { me: Player }) {
  const [count, setCount] = useState(1)
  const [mod, setMod] = useState(0)
  const [hidden, setHidden] = useState(false) // MJ seulement : reste coché entre les lancers
  const [skinOpen, setSkinOpen] = useState(false)
  const [audio, setAudio] = useState(diceAudio) // réglage local (localStorage), jamais synchronisé
  const sound = (p: { volume?: number; muted?: boolean }) => { setDiceAudio(p); setAudio(diceAudio()) }
  const [adv, setAdv] = useState<Adv>('normal') // s'applique aux jets d'un seul d20
  // recharge locale après un lancer (l'hôte refuse aussi : « Attends avant de relancer ») ; `cooling` = n° du lancer, rejoue la jauge
  const [cooling, setCooling] = useState(0)
  const roll = (a: Omit<Extract<Action, { type: 'roll' }>, 'type' | 'hidden' | 'adv'>) => {
    dispatch({ type: 'roll', ...a, hidden, adv: adv === 'normal' || a.sides !== 20 || a.count !== 1 ? undefined : adv })
    const n = Date.now()
    setCooling(n)
    setTimeout(() => setCooling(c => c === n ? 0 : c), ROLL_COOLDOWN_MS)
  }
  const skin = me.diceSkin ?? 'classique'
  const c = me.character
  const advOn = adv !== 'normal' && count === 1 // d20 concerné
  return (
    <Win title="Dés">
      <div className="p-2 space-y-2">
        <div>
          <div className="grid grid-cols-3 gap-px" role="group" aria-label="Avantage">
            {ADV.map(([a, label]) => <Btn key={a} on={adv === a} aria-pressed={adv === a} className="px-0! text-[11px]!" onClick={() => setAdv(a)}>{label}</Btn>)}
          </div>
          {adv !== 'normal' && <p className={`text-[11px] mt-0.5 ${advOn ? 'text-dim' : 'text-gold'}`}>
            {advOn ? `2 d20, garde le ${adv === 'avantage' ? 'meilleur' : 'pire'} : d20 et jets d'attribut.` : "Nombre > 1 : s'applique seulement aux jets d'attribut."}
          </p>}
        </div>
        <div className="grid grid-cols-4 gap-1">
          {[4, 6, 8, 10, 12, 20, 100].map(sides => (
            <Btn key={sides} className="font-mono" on={sides === 20 && advOn} disabled={!!cooling}
              title={sides === 20 && advOn ? `d20 avec ${adv === 'avantage' ? 'avantage' : 'désavantage'}` : undefined}
              onClick={() => roll({ sides, count, mod })}>d{sides}{sides === 20 && advOn && <span aria-hidden>{adv === 'avantage' ? '▲' : '▼'}</span>}</Btn>
          ))}
        </div>
        {cooling > 0 && <div className="bg-black/50" role="status" aria-label="Recharge des dés"><div key={cooling} className="roll-cd" style={{ '--cd': `${ROLL_COOLDOWN_MS}ms` } as React.CSSProperties} /></div>}
        <div className="flex gap-2 items-end">
          <label className="flex-1"><span className="label">Nombre</span><input type="number" min={1} max={20} className="input" value={count} onChange={e => setCount(Math.min(20, Math.max(1, +e.target.value || 1)))} /></label>
          <label className="flex-1"><span className="label">Modificateur</span><input type="number" className="input" value={mod} onChange={e => setMod(+e.target.value || 0)} /></label>
        </div>
        {me.role === 'mj' && (
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" className="accent-accent" checked={hidden} onChange={e => setHidden(e.target.checked)} />
            <span className="label">Lancer caché</span>
          </label>
        )}
        {c && (
          <div>
            <div className="label mb-1">Jet d'attribut · d20 + 1 par tranche de 10</div>
            <div className="grid grid-cols-6 gap-1">
              {(Object.keys(ATTRS) as Attr[]).map(a => (
                <Btn key={a} className="px-0! text-xs uppercase" title={`${ATTRS[a]} ${c.attrs[a]}${adv !== 'normal' ? ` (${adv === 'avantage' ? 'avantage' : 'désavantage'})` : ''}`} disabled={!!cooling}
                  onClick={() => roll({ sides: 20, count: 1, mod: Math.floor(c.attrs[a] / 10) + mod, label: ATTRS[a] })}>{a}</Btn>
              ))}
            </div>
          </div>
        )}
        <Btn className="w-full text-left" aria-expanded={skinOpen} onClick={() => setSkinOpen(o => !o)}>
          Skin : <span className="text-accent">{DICE_SKINS[skin]}</span> <span className="float-right text-dim" aria-hidden>{skinOpen ? '▴' : '▾'}</span>
        </Btn>
        {skinOpen && (
          <div className="space-y-2">
            <DiceSkinPicker skin={skin} />
            <div className="flex items-center gap-2">
              <label className="flex-1 flex items-center gap-2"><span className="label">Volume</span>
                <input type="range" min={0} max={1} step={0.05} className="flex-1 accent-accent" value={audio.volume} disabled={audio.muted}
                  onChange={e => sound({ volume: +e.target.value })} />
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" className="accent-accent" checked={audio.muted} onChange={e => sound({ muted: e.target.checked })} />
                <span className="label">Couper le son</span>
              </label>
            </div>
          </div>
        )}
      </div>
    </Win>
  )
}

/** File d'initiative : le tour actif est surligné ici comme sur la carte. */
export function Initiative({ state, select }: { state: GameState; select: (id: string) => void }) {
  const cb = state.combat
  if (!cb) return null
  const active = activeTokenId(state)
  return (
    <Win className="px-2 py-1.5 flex flex-wrap items-center justify-center gap-2 max-w-3xl">
      <span className="label shrink-0">Round {cb.round}</span>
      {cb.order.map(o => {
        const t = state.tokens.find(t => t.id === o.tokenId)
        if (!t) return null
        const dead = tokenHp(state, t)[0] <= 0
        const on = o.tokenId === active
        return (
          <button key={o.tokenId} type="button" onClick={() => select(t.id)} aria-current={on || undefined}
            className={`shrink-0 px-2 py-0.5 border text-sm cursor-pointer transition-all ${on ? 'border-[#ffd166] text-[#ffd166] bg-[#ffd166]/10 shadow-[0_0_12px_#ffd16666]' : 'border-line'} ${dead ? 'line-through opacity-40' : ''}`}>
            <span className="font-semibold">{tokenName(state, t)}</span> <span className="font-mono text-xs text-dim">{o.init}</span>
          </button>
        )
      })}
    </Win>
  )
}

/** Préparation du combat : le joueur lance son initiative (son pion encore à null), puis voit sa valeur. */
export function InitiativePrompt({ state, me }: { state: GameState; me: Player }) {
  const entries = state.initiative?.entries
  const t = entries && state.tokens.find(t => t.playerId === me.id && t.id in entries)
  if (!t) return null
  const v = entries[t.id]
  return (
    <Win className="px-3 py-1.5 flex items-center gap-3 text-sm" >
      <span className="label text-accent!">Initiative</span>
      {v === null
        ? <><span>Lance ton initiative</span><Btn on onClick={() => dispatch({ type: 'rollInitiative' })}>🎲 Lancer</Btn></>
        : <><span className="font-mono text-lg text-accent">{v}</span><span className="text-dim">En attente du MJ</span></>}
    </Win>
  )
}

/** Notifications « Système » : les entrées de journal marquées toast, pendant quelques secondes. */
/** `muted` (popup LevelUp ouverte) : les notifications système sont consommées sans s'afficher, et ne reviennent pas. */
export function Toasts({ log, me, muted = false }: { log: LogEntry[]; me: string; muted?: boolean }) {
  const seen = useRef(log.at(-1)?.id ?? 0)
  const [toasts, setToasts] = useState<LogEntry[]>([])
  useEffect(() => {
    const fresh = log.filter(l => l.id > seen.current && l.toast && (!l.to || l.to === me) && !(muted && l.kind !== 'mj'))
    seen.current = log.at(-1)?.id ?? seen.current
    if (!fresh.length) return
    setToasts(t => [...t, ...fresh].slice(-4))
    // pas de clearTimeout au nettoyage : chaque lot doit disparaître même si d'autres entrées arrivent entre-temps
    setTimeout(() => setToasts(t => t.filter(x => !fresh.includes(x))), 5000)
  }, [log, me, muted])
  // ouverture de la popup : retire aussi celles déjà affichées (sauf messages du MJ)
  if (muted && toasts.some(t => t.kind !== 'mj')) setToasts(toasts.filter(t => t.kind === 'mj'))
  return (
    <div className="fixed top-32 left-1/2 -translate-x-1/2 z-50 space-y-2 w-[min(90vw,26rem)] pointer-events-none" role="status" aria-live="polite">
      {toasts.map(t => (
        <div key={t.id} className="sys px-4 py-2 text-center">
          <div className="label text-accent!">{t.kind === 'mj' ? 'Message du Maître du Jeu' : 'Notification système'}</div>
          <div className="font-semibold">{t.text}</div>
        </div>
      ))}
    </div>
  )
}
