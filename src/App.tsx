import { useSession } from './net/session'
import { Game } from './ui/Game'
import { Lobby } from './ui/Lobby'

export default function App() {
  const session = useSession()
  const { state, status } = session
  const inGame = state && (status === 'online' || status === 'lost') && state.players[session.me]
  return inGame ? <Game session={{ ...session, state }} /> : <Lobby />
}
