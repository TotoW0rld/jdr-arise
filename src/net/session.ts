// Session temps réel. L'hôte (créateur) détient l'état, applique les actions et diffuse ;
// les joueurs le rejoignent en WebRTC via le relais de signalisation PeerJS, avec le seul code de partie.
import Peer, { type DataConnection } from 'peerjs'
import { useSyncExternalStore } from 'react'
import { initialState, reduce, viewFor, type Action } from '../game/reducer'
import { uid } from '../game/rules'
import type { GameState, Role } from '../game/types'
import { saveGame, type Save } from './storage'

const PREFIX = 'jdr-arise-v1-'
const MAX_ASSET = 8_000_000 // caractères d'une data URL

type Msg =
  | { t: 'hello'; name: string; role: Role }
  | { t: 'action'; action: Action }
  | { t: 'state'; state: GameState }
  | { t: 'asset'; id: string; data: string }
  | { t: 'error'; text: string }

export interface Session {
  status: 'idle' | 'connecting' | 'online' | 'lost' | 'error'
  error?: string
  isHost: boolean
  me: string // identifiant du joueur = pseudo normalisé, ce qui permet de reprendre sa fiche après reconnexion
  state: GameState | null
  assets: Record<string, string> // images de carte (data URL), hors état pour ne pas les rediffuser à chaque action
}

let session: Session = { status: 'idle', isHost: false, me: '', state: null, assets: {} }
const listeners = new Set<() => void>()
const set = (patch: Partial<Session>) => { session = { ...session, ...patch }; listeners.forEach(l => l()) }
export const useSession = () => useSyncExternalStore(l => (listeners.add(l), () => listeners.delete(l)), () => session)

let peer: Peer | null = null
let hostConn: DataConnection | null = null // côté joueur
const conns = new Map<DataConnection, string>() // côté hôte : connexion → joueur
let retry: ReturnType<typeof setTimeout> | undefined
let saveTimer: ReturnType<typeof setTimeout> | undefined

const playerIdOf = (name: string) => name.trim().toLowerCase().slice(0, 24)
const isImage = (id: unknown, data: unknown): data is string =>
  typeof id === 'string' && id.length <= 40 && typeof data === 'string' && data.startsWith('data:image/') && data.length <= MAX_ASSET
export const newCode = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('')

export function currentSave(): Save {
  const state = session.state!
  const used = new Set(state.maps.map(m => m.imageId))
  return { state, assets: Object.fromEntries(Object.entries(session.assets).filter(([id]) => used.has(id))), savedAt: Date.now() }
}

// ─── hôte ───
function apply(action: Action, actorId: string) {
  if (!session.state) return // événement tardif après fermeture de la session
  let next: GameState
  // une action mal formée venue d'un client ne doit jamais faire tomber l'hôte
  try { next = reduce(session.state!, action, actorId) } catch (e) { console.warn('action rejetée', action, e); return }
  if (next === session.state) return
  set({ state: next })
  for (const [conn, pid] of conns) conn.send({ t: 'state', state: viewFor(next, pid) } satisfies Msg)
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => saveGame(currentSave()).catch(e => console.error('sauvegarde impossible', e)), 800)
}

export function hostGame(name: string, role: Role, save?: Save) {
  leaveGame()
  const me = playerIdOf(name)
  const code = save?.state.code ?? newCode()
  const state = save ? structuredClone(save.state) : initialState(code, me)
  state.hostId = me
  for (const p of Object.values(state.players)) p.connected = false
  set({ status: 'connecting', isHost: true, me, state, assets: { ...save?.assets }, error: undefined })

  const p = peer = new Peer(PREFIX + code)
  // 'open' est réémis après une reconnexion au relais : on ne rejoint qu'une fois
  p.on('open', () => { if (peer === p && session.status === 'connecting') { set({ status: 'online' }); apply({ type: 'join', playerId: me, name, role }, me) } })
  p.on('disconnected', () => { if (peer === p) p.reconnect() }) // perte du relais : les liens déjà établis survivent
  p.on('error', e => {
    if (peer !== p) return
    if (e.type === 'unavailable-id') set({ status: 'error', error: `Le code ${code} est déjà hébergé (autre onglet ?)` })
    else if (session.status === 'connecting') set({ status: 'error', error: `Relais injoignable : ${e.message}` })
  })
  p.on('connection', conn => {
    conn.on('data', raw => {
      const msg = raw as Msg
      const pid = conns.get(conn)
      if (msg?.t === 'hello' && !pid) {
        const id = playerIdOf(String(msg.name ?? ''))
        // shortcut: identité = pseudo, sans mot de passe ; ajouter un secret par joueur si la partie sort du cercle d'amis.
        if (!id || id === session.me) {
          conn.send({ t: 'error', text: 'Ce pseudo est déjà utilisé dans la partie' } satisfies Msg)
          return void setTimeout(() => conn.close(), 500)
        }
        // même pseudo déjà connecté = reconnexion (onglet fermé sans 'close' WebRTC) : la nouvelle connexion remplace l'ancienne
        for (const [old, oid] of conns) if (oid === id) { conns.delete(old); old.close() } // retiré avant close : pas de 'leave'
        conns.set(conn, id)
        // shortcut: toutes les images sont envoyées à la connexion ; n'envoyer que la carte active si les parties grossissent.
        for (const [aid, data] of Object.entries(currentSave().assets)) conn.send({ t: 'asset', id: aid, data } satisfies Msg)
        apply({ type: 'join', playerId: id, name: String(msg.name), role: msg.role }, session.me)
        conn.send({ t: 'state', state: viewFor(session.state!, id) } satisfies Msg) // même si rien n'a changé
      } else if (msg?.t === 'action' && pid) apply(msg.action, pid)
      else if (msg?.t === 'asset' && pid && session.state!.players[pid]?.role === 'mj' && isImage(msg.id, msg.data)) shareAsset(msg.id, msg.data, conn)
    })
    conn.on('close', () => {
      const pid = conns.get(conn)
      conns.delete(conn)
      if (pid) apply({ type: 'leave', playerId: pid }, session.me)
    })
  })
}

function shareAsset(id: string, data: string, except?: DataConnection) {
  set({ assets: { ...session.assets, [id]: data } })
  for (const conn of conns.keys()) if (conn !== except) conn.send({ t: 'asset', id, data } satisfies Msg)
}

// ─── joueur ───
export function joinGame(code: string, name: string, role: Role) {
  const wasOnline = session.status === 'lost'
  leaveGame(wasOnline)
  code = code.trim().toUpperCase()
  if (!wasOnline) set({ status: 'connecting', isHost: false, me: playerIdOf(name), state: null, assets: {}, error: undefined })
  // en cas de coupure on retente en boucle : l'hôte peut simplement être en train de relancer la partie
  const p = peer = new Peer()
  const lost = () => {
    if (peer !== p || !session.state) return // événement d'une tentative précédente
    set({ status: 'lost' })
    clearTimeout(retry)
    retry = setTimeout(() => joinGame(code, name, role), 3000)
  }
  p.on('error', e => {
    if (peer !== p) return
    if (session.state) lost()
    else set({ status: 'error', error: e.type === 'peer-unavailable' ? `Aucune partie ouverte avec le code ${code}` : `Connexion impossible : ${e.message}` })
  })
  p.on('open', () => {
    if (peer !== p) return
    const conn = hostConn = p.connect(PREFIX + code, { reliable: true })
    conn.on('open', () => conn.send({ t: 'hello', name, role } satisfies Msg))
    conn.on('data', raw => {
      const msg = raw as Msg
      if (peer !== p) return
      if (msg.t === 'state') set({ status: 'online', state: msg.state })
      else if (msg.t === 'asset' && isImage(msg.id, msg.data)) set({ assets: { ...session.assets, [msg.id]: msg.data } })
      else if (msg.t === 'error') { leaveGame(); set({ status: 'error', error: msg.text }) }
    })
    conn.on('close', lost)
  })
}

export function leaveGame(keepState = false) {
  clearTimeout(retry)
  peer?.destroy()
  peer = hostConn = null
  conns.clear()
  if (!keepState) set({ status: 'idle', state: null, assets: {}, error: undefined })
}

// onglet fermé : prévenir l'autre côté tout de suite (WebRTC ne signale pas toujours la fermeture)
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => peer?.destroy())

// ─── commun ───
export function dispatch(action: Action) {
  if (session.isHost) apply(action, session.me)
  else hostConn?.send({ t: 'action', action } satisfies Msg)
}

/** Enregistre une image de carte et la partage ; renvoie son identifiant. */
export function addAsset(data: string): string {
  if (!isImage('x', data)) throw new Error('Image trop lourde ou invalide')
  const id = uid()
  if (session.isHost) shareAsset(id, data)
  else { set({ assets: { ...session.assets, [id]: data } }); hostConn?.send({ t: 'asset', id, data } satisfies Msg) }
  return id
}

// en dev, un rechargement à chaud laisserait l'ancien Peer occuper le code de partie
import.meta.hot?.dispose(() => peer?.destroy())
