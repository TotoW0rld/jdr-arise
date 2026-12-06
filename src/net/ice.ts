// Serveurs ICE communs à l'hôte et aux joueurs. STUN seul suffit sur la plupart des box ; derrière un NAT
// symétrique (4G, réseau d'entreprise), la connexion directe échoue et il faut un relais TURN.
// TURN optionnel, lu au build depuis VITE_TURN_URLS (séparées par des virgules), VITE_TURN_USERNAME, VITE_TURN_CREDENTIAL.
// shortcut: identifiants TURN visibles dans le bundle (site statique), passer à des identifiants temporaires servis par une fonction si abus
const env = import.meta.env
const turnUrls = String(env.VITE_TURN_URLS ?? '').split(',').map(u => u.trim()).filter(Boolean)

export const ICE_SERVERS: RTCIceServer[] = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  ...(turnUrls.length ? [{ urls: turnUrls, username: env.VITE_TURN_USERNAME, credential: env.VITE_TURN_CREDENTIAL }] : []),
]

/** Config RTC des deux Peer. `?relay` dans l'URL force le passage par TURN (test du relais en local). */
export const rtcConfig = (): RTCConfiguration => ({
  iceServers: ICE_SERVERS,
  ...(typeof location !== 'undefined' && new URLSearchParams(location.search).has('relay') ? { iceTransportPolicy: 'relay' as const } : {}),
})
export const hasTurn = turnUrls.length > 0
