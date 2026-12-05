import { useMemo, useState } from 'react'
import { viewFor } from '../game/reducer'
import { CLASSES, type GameState } from '../game/types'
import { dispatch, leaveGame, type Session } from '../net/session'
import { DiceTray } from './Dice3D'
import { GmPanel } from './GmPanel'
import { Hud } from './Hud'
import { Btn, Win } from './kit'
import type { Tool } from './map'
import { Map2D } from './Map2D'
import { Map3D } from './Map3D'
import { CharacterPicker, Sheet, type SheetTab } from './Sheet'
import { Dice, Initiative, Log, Toasts } from './Side'

export function Game({ session }: { session: Session & { state: GameState } }) {
  // l'hôte détient l'état complet : on lui applique le même filtre qu'aux autres (messages privés, notes MJ)
  const state = useMemo(() => viewFor(session.state, session.me), [session.state, session.me])
  const me = state.players[session.me]
  const isMj = me.role === 'mj'
  // état d'interface local, non synchronisé
  const [selected, select] = useState<string | null>(null)
  const [view, setView] = useState<'2d' | '3d'>('2d')
  const [gmTool, setTool] = useState<Tool>({ kind: 'move' })
  const [sheet, setSheet] = useState<SheetTab | null>(null)
  const [picking, setPicking] = useState(false)
  const [copied, setCopied] = useState(false)
  const [side, setSide] = useState(true)

  const tool: Tool = isMj ? gmTool : { kind: 'move' }
  const c = me.character
  const players = Object.values(state.players)
  const MapView = view === '2d' ? Map2D : Map3D

  const onCell = (x: number, y: number) => {
    if (tool.kind === 'light') dispatch({ type: 'toggleLight', x, y })
    if (tool.kind === 'monster') dispatch({ type: 'addMonster', monster: tool.monster, x, y })
  }
  const quit = () => {
    if (confirm(session.isHost ? 'Fermer la partie ? Les joueurs seront déconnectés ; la sauvegarde reste dans ce navigateur.' : 'Quitter la partie ?')) leaveGame()
  }

  return (
    <div className="h-full relative overflow-hidden" style={c ? ({ '--accent': CLASSES[c.classId].accent } as React.CSSProperties) : undefined}>
      <MapView state={state} assets={session.assets} me={me} selected={selected} select={select} tool={tool} onCell={onCell} />
      <DiceTray log={state.log} />

      {/* calque d'interface : seuls les panneaux captent la souris, la carte reste jouable entre eux */}
      <div className="absolute inset-0 p-2 flex flex-col gap-2 pointer-events-none *:pointer-events-auto">
        <Win className="px-2 py-1.5 flex items-center gap-3 flex-wrap">
          <span className="font-bold tracking-[.3em] text-accent">SYSTÈME</span>
          <button type="button" className="font-mono text-lg tracking-[.25em] border border-line px-2 cursor-pointer hover:border-accent" title="Copier le code de partie"
            onClick={() => navigator.clipboard?.writeText(state.code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) })}>
            {state.code}<span className="label ml-2">{copied ? 'copié' : 'code'}</span>
          </button>
          <span className="label">{isMj ? 'Maître du Jeu' : 'Joueur'}{session.isHost && ' · hôte'}</span>
          <ul className="flex gap-2 text-sm flex-1 min-w-0 overflow-hidden">
            {players.map(p => (
              <li key={p.id} className={`flex items-center gap-1 whitespace-nowrap ${p.connected ? '' : 'opacity-40'}`} title={p.connected ? 'Connecté' : 'Hors ligne'}>
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: p.character ? CLASSES[p.character.classId].accent : p.role === 'mj' ? '#f0abfc' : '#7b8798' }} />
                {p.character?.name ?? p.name}{p.role === 'mj' && <span className="label">MJ</span>}
              </li>
            ))}
          </ul>
          <div className="flex gap-1" role="group" aria-label="Vue de la carte">
            <Btn on={view === '2d'} aria-pressed={view === '2d'} onClick={() => setView('2d')}>2D</Btn>
            <Btn on={view === '3d'} aria-pressed={view === '3d'} onClick={() => setView('3d')}>3D</Btn>
          </div>
          <Btn on={side} aria-pressed={side} onClick={() => setSide(!side)}>Journal</Btn>
          {!c && <Btn onClick={() => setPicking(true)}>Créer ma fiche</Btn>}
          <Btn danger onClick={quit}>Quitter</Btn>
        </Win>

        {(state.combat || state.quest) && (
          <div className="flex flex-col items-center gap-1.5 pointer-events-none! *:pointer-events-auto">
            <Initiative state={state} select={select} />
            {state.quest && <Win className="px-3 py-1 text-sm max-w-xl text-center"><span className="label text-accent! mr-2">Mission</span>{state.quest}</Win>}
          </div>
        )}

        <div className="flex-1 min-h-0 flex justify-between gap-2 pointer-events-none! *:pointer-events-auto">
          {isMj ? <GmPanel state={state} isHost={session.isHost} selected={selected} tool={tool} setTool={setTool} /> : <span />}
          {side && (
            <div className="w-72 flex flex-col gap-2 min-h-0">
              <Log log={state.log} />
              <Dice me={me} />
            </div>
          )}
        </div>

        {c && <Hud me={me} state={state} selected={selected} openSheet={setSheet} />}
      </div>

      <Toasts log={state.log} />
      {c && sheet && <Sheet c={c} tab={sheet} setTab={setSheet} onClose={() => setSheet(null)} changeClass={() => { setSheet(null); setPicking(true) }} />}
      {/* un joueur sans fiche doit en choisir une ; le MJ peut s'en passer */}
      {(picking || (!c && !isMj)) && <CharacterPicker playerName={me.name} onClose={c || isMj ? () => setPicking(false) : undefined} />}

      {session.status === 'lost' && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70" role="alert">
          <Win className="p-5 text-center space-y-3">
            <div className="text-accent font-bold tracking-widest uppercase">Connexion à l'hôte perdue</div>
            <p className="text-dim text-sm">Nouvelle tentative toutes les 3 secondes…</p>
            <Btn onClick={() => leaveGame()}>Retour à l'accueil</Btn>
          </Win>
        </div>
      )}
    </div>
  )
}
