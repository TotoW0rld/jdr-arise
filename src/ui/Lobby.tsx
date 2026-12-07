import { useEffect, useRef, useState } from 'react'
import type { Role } from '../game/types'
import { hostGame, joinGame, useSession } from '../net/session'
import { deleteSave, listSaves, parseSave, savedHost, type Save } from '../net/storage'
import { Btn, Win, readFile } from './kit'

const RolePick = ({ role, set }: { role: Role; set: (r: Role) => void }) => (
  <div className="flex gap-2" role="radiogroup" aria-label="Rôle">
    {(['joueur', 'mj'] as const).map(r => (
      <Btn key={r} role="radio" aria-checked={role === r} on={role === r} className="flex-1" onClick={() => set(r)}>{r === 'mj' ? 'Maître du Jeu' : 'Joueur'}</Btn>
    ))}
  </div>
)

/** Particules qui montent (canvas 2D). Statique si mouvement réduit, arrêtée onglet caché, densité ≤ 150, DPR ≤ 2. */
function Particles() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const cv = ref.current, ctx = cv?.getContext('2d')
    if (!cv || !ctx) return
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const color = getComputedStyle(cv).getPropertyValue('--accent').trim() || '#7cc7ff'
    type P = { x: number; y: number; v: number; s: number; a: number }
    const ps: P[] = []
    let w = 0, h = 0, raf = 0, last = 0
    const spawn = (y: number): P => ({ x: Math.random() * w, y, v: 10 + Math.random() * 30, s: .8 + Math.random() * 1.6, a: .2 + Math.random() * .6 })
    const draw = (t: number) => {
      const dt = last ? Math.min((t - last) / 1000, .1) : 0
      last = t
      ctx.clearRect(0, 0, w, h)
      ctx.fillStyle = color
      for (const p of ps) {
        p.y -= p.v * dt
        if (p.y < -6) Object.assign(p, spawn(h + 6))
        ctx.globalAlpha = p.a * Math.max(0, Math.min(1, (p.y / h) * 1.6)) // s'éteignent en montant
        ctx.fillRect(p.x, p.y, p.s, p.s * 2.5)
      }
      if (!still && !document.hidden) raf = requestAnimationFrame(draw)
    }
    const resize = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2)
      w = cv.clientWidth; h = cv.clientHeight
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const n = Math.min(150, Math.round((w * h) / 9000))
      while (ps.length < n) ps.push(spawn(Math.random() * h))
      ps.length = n
      if (still) draw(0)
    }
    const onVis = () => { cancelAnimationFrame(raf); last = 0; if (!still && !document.hidden) raf = requestAnimationFrame(draw) }
    resize()
    onVis()
    addEventListener('resize', resize)
    document.addEventListener('visibilitychange', onVis)
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); document.removeEventListener('visibilitychange', onVis) }
  }, [])
  return <canvas ref={ref} className="inset-0 w-full h-full" />
}

export function Lobby() {
  const { status, error } = useSession()
  const [name, setName] = useState(localStorage.getItem('arise.name') ?? '')
  const [code, setCode] = useState(localStorage.getItem('arise.code') ?? '')
  const [hostRole, setHostRole] = useState<Role>('mj')
  const [joinRole, setJoinRole] = useState<Role>('joueur')
  const [saves, setSaves] = useState<Save[]>([])
  const [fileError, setFileError] = useState('')
  const refresh = () => listSaves().then(s => setSaves(s.sort((a, b) => b.savedAt - a.savedAt))).catch(() => {})
  useEffect(() => { refresh() }, [])

  const busy = status === 'connecting'
  const ready = name.trim().length > 0 && !busy
  const remember = () => { localStorage.setItem('arise.name', name.trim()); localStorage.setItem('arise.code', code.trim().toUpperCase()) }
  const host = (save?: Save) => { remember(); hostGame(name, hostRole, save) }

  return (
    <main className="relative min-h-full grid place-items-center p-4 sm:p-6">
      <div className="sys-bg" aria-hidden="true">
        <div className="sys-glow" />
        <div className="sys-floor" />
        <Particles />
        <div className="sys-scanlines" />
      </div>
      <div className="relative w-full max-w-3xl">
        <p className="sys-in [--d:.1s] text-center font-mono text-xs tracking-[.3em] text-accent sys-caret">[ CONNEXION AU SYSTÈME ÉTABLIE ]</p>
        <h1 className="sys-glitch text-center text-5xl sm:text-6xl font-bold tracking-[.3em] pl-[.3em] text-accent mt-2">
          <span className="sr-only">SYSTÈME</span>
          {[...'SYSTÈME'].map((ch, i) => <span key={i} aria-hidden="true" className="sys-letter" style={{ '--d': `${.25 + i * .08}s` } as React.CSSProperties}>{ch}</span>)}
        </h1>
        <p className="sys-in [--d:.9s] text-center label mt-2">Jeu de rôle en ligne · interface de session</p>
        <p className="sys-in [--d:1s] text-center mt-3 mb-6"><a className="btn" href={`${import.meta.env.BASE_URL}guide.html`} target="_blank" rel="noopener">Guide du jeu</a></p>

        <Win title="Identité" className="sys-in [--d:1.1s] mb-4">
          <i className="sys-scan" />
          <label className="block p-3">
            <span className="label">Pseudo (il sert aussi à retrouver votre fiche en cas de reconnexion)</span>
            <input className="input mt-1" value={name} maxLength={24} onChange={e => setName(e.target.value)} placeholder="Nom de l'élu…" autoFocus />
          </label>
        </Win>

        <div className="grid md:grid-cols-2 gap-4">
          <Win title="Créer une partie" className="sys-in [--d:1.25s]">
            <i className="sys-scan" />
            <div className="p-3 space-y-3">
              <p className="text-sm text-dim">Votre navigateur héberge la session et la sauvegarde. Les autres vous rejoignent avec le code généré.</p>
              <RolePick role={hostRole} set={setHostRole} />
              <Btn className="w-full py-2" on disabled={!ready} onClick={() => host()}>Créer et obtenir un code</Btn>
              {saves.length > 0 && (
                <div>
                  <div className="label mb-1">Reprendre une session</div>
                  <ul className="space-y-1 max-h-40 overflow-y-auto">
                    {saves.map(s => (
                      <li key={s.state.code} className="flex items-center gap-2 text-sm">
                        <span className="font-mono text-accent">{s.state.code}</span>
                        <span className="text-dim flex-1 truncate">{new Date(s.savedAt).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })} · {Object.keys(s.state.players).length} joueur(s) · vous : {savedHost(s)?.name ?? name.trim()}</span>
                        <Btn disabled={!ready} onClick={() => host(s)}>Reprendre</Btn>
                        <Btn danger aria-label={`Supprimer la sauvegarde ${s.state.code}`} onClick={() => confirm(`Supprimer définitivement la sauvegarde ${s.state.code} ?`) && deleteSave(s.state.code).then(refresh)}>✕</Btn>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <label className={`btn w-full ${ready ? '' : 'opacity-40 pointer-events-none'}`}>
                Importer une sauvegarde (.json)
                <input type="file" accept="application/json,.json" className="sr-only" disabled={!ready} onChange={async e => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (!file) return
                  try { host(parseSave(await readFile(file, 'text'))) } catch (err) { setFileError((err as Error).message) }
                }} />
              </label>
              {fileError && <p role="alert" className="text-sm text-hp">{fileError}</p>}
            </div>
          </Win>

          <Win title="Rejoindre une partie" className="sys-in [--d:1.4s]">
            <i className="sys-scan" />
            <form className="p-3 space-y-3" onSubmit={e => { e.preventDefault(); remember(); joinGame(code, name, joinRole) }}>
              <label className="block">
                <span className="label">Code de partie</span>
                <input className="input mt-1 text-center text-2xl tracking-[.4em] uppercase" value={code} maxLength={8} onChange={e => setCode(e.target.value.replace(/[^a-z0-9]/gi, ''))} placeholder="······" />
              </label>
              <RolePick role={joinRole} set={setJoinRole} />
              <p className="text-xs text-dim">Le rôle de MJ n'est accordé que si la partie n'en a pas encore.</p>
              <button className="btn btn-on w-full py-2" disabled={!ready || code.trim().length < 4}>Rejoindre</button>
            </form>
          </Win>
        </div>

        <p role="status" className="text-center mt-4 h-5 text-sm">
          {busy && <span className="text-accent">Connexion au relais…</span>}
          {status === 'error' && <span className="text-hp">{error}</span>}
        </p>
      </div>
    </main>
  )
}
