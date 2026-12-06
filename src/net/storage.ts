// Sauvegardes de partie côté hôte, dans IndexedDB (les images de carte dépassent vite les 5 Mo du localStorage).
import type { GameState } from '../game/types'

export interface Save { state: GameState; assets: Record<string, string>; savedAt: number }

const open = () => new Promise<IDBDatabase>((resolve, reject) => {
  const req = indexedDB.open('jdr-arise', 1)
  req.onupgradeneeded = () => req.result.createObjectStore('saves')
  req.onsuccess = () => resolve(req.result)
  req.onerror = () => reject(req.error)
})
const run = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) => {
  const db = await open()
  return new Promise<T>((resolve, reject) => {
    const req = fn(db.transaction('saves', mode).objectStore('saves'))
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}
export const saveGame = (save: Save) => run('readwrite', s => s.put(save, save.state.code))
export const listSaves = () => run<Save[]>('readonly', s => s.getAll())
export const deleteSave = (code: string) => run('readwrite', s => s.delete(code))

/** Vérifie qu'un fichier importé ressemble à une sauvegarde avant de l'héberger. */
export function parseSave(text: string): Save {
  const save = JSON.parse(text) as Save
  const s = save?.state
  if (!s || typeof s.code !== 'string' || !/^[A-Z0-9]{4,8}$/.test(s.code) || !Array.isArray(s.maps) || !s.maps.some(m => m.id === s.activeMapId) || !Array.isArray(s.tokens) || typeof s.players !== 'object')
    throw new Error("Ce fichier n'est pas une sauvegarde de partie valide")
  return { state: s, assets: typeof save.assets === 'object' && save.assets ? save.assets : {}, savedAt: Number(save.savedAt) || Date.now() }
}

/** Joueur que l'hôte incarne en reprenant `save` : l'hôte enregistré s'il est MJ, sinon le MJ de la partie
 *  (répare une sauvegarde où l'hôte avait pris le pseudo d'un joueur), sinon l'hôte enregistré ; null = sauvegarde sans joueur. */
// shortcut: un hôte qui jouait en « joueur » avec un MJ distant reprend l'identité de ce MJ ; stocker l'hôte à part si ce cas sert.
export function savedHost(save: Save) {
  const players = Object.values(save.state.players ?? {})
  const host = save.state.players?.[save.state.hostId]
  return (host?.role === 'mj' ? host : players.find(p => p.role === 'mj') ?? host) ?? null
}
