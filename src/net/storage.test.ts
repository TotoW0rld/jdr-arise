import { describe, expect, it } from 'vitest'
import { initialState } from '../game/reducer'
import type { Player } from '../game/types'
import { savedHost, type Save } from './storage'

const p = (id: string, role: Player['role']): Player => ({ id, name: id[0].toUpperCase() + id.slice(1), role, character: null, connected: false })
const save = (hostId: string, ...players: Player[]): Save => {
  const state = initialState('ABCDEF', hostId)
  for (const pl of players) state.players[pl.id] = pl
  return { state, assets: {}, savedAt: 0 }
}

describe('savedHost', () => {
  it("garde le MJ hôte enregistré, quel que soit le pseudo tapé", () => {
    expect(savedHost(save('thomas', p('thomas', 'mj'), p('aria', 'joueur')))?.id).toBe('thomas')
  })
  it("répare une sauvegarde où l'hôte avait pris l'identité d'un joueur", () => {
    expect(savedHost(save('aria', p('thomas', 'mj'), p('aria', 'joueur')))?.id).toBe('thomas')
  })
  it("hôte joueur sans MJ dans la partie : garde l'hôte", () => {
    expect(savedHost(save('thomas', p('thomas', 'joueur'), p('aria', 'joueur')))?.id).toBe('thomas')
  })
  it('sauvegarde sans joueur ou hôte inconnu', () => {
    expect(savedHost(save('thomas'))).toBeNull()
    expect(savedHost(save('ghost', p('aria', 'joueur')))).toBeNull()
  })
})
