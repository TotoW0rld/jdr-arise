import { useEffect, useMemo, useState } from 'react'
import { viewFor } from '../game/reducer'
import { rank, unlockedSkills } from '../game/rules'
import { CLASSES, MOVE_MODES, type GameState, type MoveMode, type Skill } from '../game/types'
import { dispatch, leaveGame, type Session } from '../net/session'
import { DiceTray } from './Dice3D'
import { GmPanel, InitiativeWin } from './GmPanel'
import { Hud, MoveBar } from './Hud'
import { Btn, Modal, Win } from './kit'
import type { Tool } from './map'
import { Map2D } from './Map2D'
import { Map3D } from './Map3D'
import { CharacterPicker, Sheet, SkillInfo, type SheetTab } from './Sheet'
import { Dice, Initiative, InitiativePrompt, Log, Toasts } from './Side'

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
  const [viewing, setViewing] = useState<string | null>(null) // MJ : fiche d'un autre joueur
  const [picking, setPicking] = useState(false)
  const [copied, setCopied] = useState(false)
  const [side, setSide] = useState(true)
  const [initHidden, setInitHidden] = useState(false) // MJ : fenêtre d'initiative fermée par ✕, rouverte depuis Combat
  const [rangePreview, setRangePreview] = useState<{ tokenId: string; range: number } | null>(null) // survol d'une action du HUD
  const [moveMode, setMoveMode] = useState<MoveMode>(() => { const m = localStorage.getItem('arise.moveMode'); return m && Object.hasOwn(MOVE_MODES, m) ? m as MoveMode : 'marche' })
  useEffect(() => localStorage.setItem('arise.moveMode', moveMode), [moveMode])
  // Démo (dev seulement, éliminée du build) : piloter la partie depuis la console pour enregistrer une vidéo.
  useEffect(() => {
    if (!import.meta.env.DEV) return
    Object.assign(window, { __game: { state: session.state, dispatch, select, setMoveMode } })
  }, [session.state])
  // touches 1/2/3 = Marche / Course / Marche silencieuse, sauf dans un champ ou avec un modificateur
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const m = (Object.keys(MOVE_MODES) as MoveMode[])[Number(e.key) - 1]
      if (!m || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"]')) return
      setMoveMode(m)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])
  // Échap = quitte l'outil carte du MJ, sauf dans un champ ou si une fenêtre modale est ouverte (elle gère Échap)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || (e.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"]') || document.querySelector('[role="dialog"]')) return
      setTool(t => t.kind === 'move' ? t : { kind: 'move' })
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  // montée de niveau du perso local : comparé au rendu précédent (pas au chargement / à la reconnexion, Game se remonte)
  const c = me.character
  const snap = c && { key: c.classId + c.name, level: c.level, skills: unlockedSkills(c) }
  const [seen, setSeen] = useState(snap)
  const [levelUp, setLevelUp] = useState<{ from: number; level: number; skills: Skill[] } | null>(null)
  if (snap?.key !== seen?.key || snap?.level !== seen?.level) {
    setSeen(snap)
    if (snap && seen && snap.key === seen.key && snap.level > seen.level) {
      const fresh = snap.skills.filter(s => !seen.skills.includes(s))
      // plusieurs montées avant fermeture : on cumule
      setLevelUp(l => ({ from: l?.from ?? seen.level, level: snap.level, skills: [...(l?.skills ?? []), ...fresh] }))
    }
  }

  const tool: Tool = isMj ? gmTool : { kind: 'move' }
  const players = Object.values(state.players)
  // vue 2D : canvas (image, ou sprites précalculés pour une carte en tuiles) ; vue 3D : three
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
      <MapView state={state} assets={session.assets} me={me} selected={selected} select={select} tool={tool} onCell={onCell} moveMode={moveMode} rangePreview={rangePreview} />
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
          {session.isHost && !isMj && <Btn title="L'hôte peut toujours reprendre le rôle de MJ" onClick={() => dispatch({ type: 'setRole', playerId: me.id, role: 'mj' })}>Redevenir MJ</Btn>}
          <a className="btn" href={`${import.meta.env.BASE_URL}guide.html`} target="_blank" rel="noopener" title="Guide du jeu (nouvel onglet)">Guide</a>
          <Btn danger onClick={quit}>Quitter</Btn>
        </Win>

        {(state.combat || state.quest || state.initiative) && (
          <div className="flex flex-col items-center gap-1.5 pointer-events-none! *:pointer-events-auto">
            <Initiative state={state} select={select} />
            <InitiativePrompt state={state} me={me} />
            {state.quest && <Win className="px-3 py-1 text-sm max-w-xl text-center"><span className="label text-accent! mr-2">Mission</span>{state.quest}</Win>}
          </div>
        )}

        <div className="flex-1 min-h-0 flex justify-between gap-2 pointer-events-none! *:pointer-events-auto">
          {isMj ? <GmPanel state={state} isHost={session.isHost} selected={selected} tool={tool} setTool={setTool} viewSheet={id => id === me.id ? setSheet('profil') : setViewing(id)} openInit={() => setInitHidden(false)} /> : <span />}
          {side && (
            <div className="w-72 flex flex-col gap-2 min-h-0">
              <Log log={state.log} />
              <Dice me={me} />
            </div>
          )}
        </div>

        {c ? <Hud me={me} state={state} selected={selected} openSheet={setSheet} moveMode={moveMode} setMoveMode={setMoveMode} preview={setRangePreview} />
          : isMj && <Win className="self-end w-56 p-2"><MoveBar me={me} state={state} mode={moveMode} setMode={setMoveMode} /></Win>}
      </div>

      {/* hors des panneaux : leur backdrop-filter piégerait la fenêtre (position fixed) */}
      {isMj && state.initiative && !initHidden && <InitiativeWin state={state} onClose={() => setInitHidden(true)} />}
      <Toasts log={state.log} me={me.id} muted={!!levelUp} />
      {levelUp && c && <LevelUp {...levelUp} subUnlock={Object.keys(CLASSES[c.classId].subclasses).length > 0 && levelUp.from < CLASSES[c.classId].subclassUnlockLevel && levelUp.level >= CLASSES[c.classId].subclassUnlockLevel} onClose={() => setLevelUp(null)} />}
      {c && sheet && !viewing && <Sheet c={c} model={me.model} diceSkin={me.diceSkin} showLocked={isMj} tab={sheet} setTab={setSheet} onClose={() => setSheet(null)} changeClass={() => { setSheet(null); setPicking(true) }} />}
      {viewing && state.players[viewing]?.character && <Sheet c={state.players[viewing].character!} playerId={viewing} showLocked tab={sheet ?? 'profil'} setTab={setSheet} onClose={() => { setViewing(null); setSheet(null) }} />}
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

/** Popup « Niveau supérieur ! » puis compétences débloquées. Échap ou bouton pour fermer. */
function LevelUp({ from, level, skills, subUnlock, onClose }: { from: number; level: number; skills: Skill[]; subUnlock: boolean; onClose: () => void }) {
  const [step, setStep] = useState(0)
  const last = step > 0 || !skills.length
  const next = last ? onClose : () => setStep(1)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [onClose])
  const r = rank(level), changed = rank(from).letter !== r.letter
  return (
    <Modal title={step ? (skills.length > 1 ? 'Compétences débloquées' : 'Compétence débloquée') : 'Niveau supérieur !'} onClose={onClose}>
      {step === 0 ? (
        <div className="text-center space-y-2">
          <div className="text-4xl font-bold text-accent font-mono">Niveau {level}</div>
          {changed && <div className="font-bold" style={{ color: r.color }}>Rang {r.letter} — {r.title}</div>}
          <p className="text-sm">+{(level - from) * 2} points d'évolution · PV et MP restaurés</p>
          {subUnlock && <p className="text-sm text-gold">Tu peux désormais choisir ta spécialisation dans ta Fiche (onglet Profil), une fois que le MJ l'aura autorisée.</p>}
        </div>
      ) : (
        <div className="space-y-2">{skills.map(s => <div key={s.id} className="border border-accent p-2 text-sm"><SkillInfo s={s} /></div>)}</div>
      )}
      <div className="flex justify-end mt-4"><Btn autoFocus key={step} onClick={next}>{last ? 'Fermer' : 'Voir les compétences'}</Btn></div>
    </Modal>
  )
}
