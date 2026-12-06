// Sons des dés : fichiers de public/sounds/dice/, décodés une fois (AudioBuffer) au premier jet. Fichier manquant ou navigateur sans son = silence, jamais d'erreur.
import type { DiceSkin } from '../game/types'

export type DiceSound = 'lancer' | 'rebond' | 'critique' | 'echec' | 'systeme'

// Réglage par skin : hauteur de lecture (rate) et volume ; pas de fichier par skin.
const SKIN: Record<DiceSkin, { rate: number; vol: number }> = {
  classique: { rate: 1, vol: 1 }, acier: { rate: 1.15, vol: 1 }, obsidienne: { rate: 0.85, vol: 1 }, cristal: { rate: 1.3, vol: 0.8 },
  systeme: { rate: 1.1, vol: 0.8 }, monarque: { rate: 0.75, vol: 0.9 }, or: { rate: 1.2, vol: 0.9 }, givre: { rate: 1.25, vol: 0.8 }, flamme: { rate: 0.9, vol: 1 },
}
const LANCER_S = 1.8, LANCER_FADE = 0.5 // lancer.mp3 dure 16 s : on n'en joue que le début, avec un fondu
const REBOND_GAP = 0.08 // au plus ~12 rebonds par seconde, tous dés confondus

const store = typeof localStorage === 'undefined' ? null : localStorage
let volume = Math.min(1, Math.max(0, Number(store?.getItem('arise.diceVolume') ?? 0.7) || 0))
let muted = store?.getItem('arise.diceMute') === '1'

export const diceAudio = () => ({ volume, muted })
export function setDiceAudio(p: { volume?: number; muted?: boolean }) {
  if (p.volume !== undefined) { volume = Math.min(1, Math.max(0, p.volume)); store?.setItem('arise.diceVolume', String(volume)) }
  if (p.muted !== undefined) { muted = p.muted; store?.setItem('arise.diceMute', muted ? '1' : '0') }
}

let ctx: AudioContext | null = null
let master: GainNode | null = null // sortie commune : branchée sur les haut-parleurs (et sur l'enregistreur en démo)
function audio() {
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.connect(ctx.destination)
  }
  return ctx
}
const buffers = new Map<DiceSound, Promise<AudioBuffer | null>>()
let lastRebond = 0

function load(name: DiceSound) {
  let b = buffers.get(name)
  if (!b) {
    b = fetch(`${import.meta.env.BASE_URL}sounds/dice/${name}.mp3`)
      .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.statusText))))
      .then(a => ctx!.decodeAudioData(a))
      .catch(() => null) // manquant ou illisible : silence
    buffers.set(name, b)
  }
  return b
}

/** Joue un son de dé avec le réglage du skin. `delay` en secondes (rebonds programmés). */
export function playDice(name: DiceSound, skin: DiceSkin = 'classique', delay = 0) {
  if (muted || volume <= 0) return
  let c: AudioContext
  try { c = audio() } catch { return } // pas de Web Audio
  if (c.state === 'suspended') c.resume().catch(() => {})
  const s = SKIN[skin] ?? SKIN.classique
  let rate = s.rate, vol = s.vol * volume
  if (name === 'rebond') {
    const at = c.currentTime + delay
    if (Math.abs(at - lastRebond) < REBOND_GAP) return
    lastRebond = at
    rate *= 0.9 + Math.random() * 0.2; vol *= 0.5 + Math.random() * 0.4
  }
  if (name === 'critique' || name === 'echec' || name === 'systeme') rate = 1 // résultats : sons tels quels
  const start = c.currentTime + delay
  load(name).then(buf => {
    if (!buf || muted) return
    const src = c.createBufferSource(), gain = c.createGain()
    src.buffer = buf; src.playbackRate.value = rate
    const t = Math.max(c.currentTime, start)
    gain.gain.setValueAtTime(vol, t)
    src.connect(gain).connect(master!)
    src.start(t)
    if (name === 'lancer') {
      gain.gain.setValueAtTime(vol, t + LANCER_S - LANCER_FADE)
      gain.gain.linearRampToValueAtTime(0, t + LANCER_S)
      src.stop(t + LANCER_S)
    }
  })
}

/** Charge les sons à l'avance (au premier jet) : le premier rebond ne part pas en retard. */
export function preloadDice() {
  if (muted) return
  try { audio() } catch { return }
  for (const n of ['lancer', 'rebond', 'critique', 'echec', 'systeme'] as const) load(n)
}

// Démo (dev seulement) : flux audio des dés, pour enregistrer une vidéo avec MediaRecorder.
if (import.meta.env.DEV && typeof window !== 'undefined')
  (window as unknown as { __diceAudioStream: () => MediaStream }).__diceAudioStream = () => {
    const c = audio(), dest = c.createMediaStreamDestination()
    master!.connect(dest)
    return dest.stream
  }
