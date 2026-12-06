import { useEffect, useState } from 'react'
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
    <main className="min-h-full grid place-items-center p-6">
      <div className="w-full max-w-3xl">
        <h1 className="text-center text-4xl font-bold tracking-[.35em] text-accent">SYSTÈME</h1>
        <p className="text-center label mt-1">Jeu de rôle en ligne · interface de session</p>
        <p className="text-center mt-2 mb-6"><a className="btn" href={`${import.meta.env.BASE_URL}guide.html`} target="_blank" rel="noopener">Guide du jeu</a></p>

        <Win title="Identité" className="mb-4">
          <label className="block p-3">
            <span className="label">Pseudo (il sert aussi à retrouver votre fiche en cas de reconnexion)</span>
            <input className="input mt-1" value={name} maxLength={24} onChange={e => setName(e.target.value)} placeholder="Nom de l'élu…" autoFocus />
          </label>
        </Win>

        <div className="grid md:grid-cols-2 gap-4">
          <Win title="Créer une partie">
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

          <Win title="Rejoindre une partie">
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
