import { useEffect, useState } from 'react'
import './styles.css'

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000'
const sessionStorageKey = 'friends-cards.session-token'

function formatDateTime(value) {
  if (!value) return 'No disponible'
  return new Intl.DateTimeFormat('es-ES', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

async function getGames(token) {
  const res = await fetch(`${apiBaseUrl}/api/games`, {
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  })
  if (!res.ok) throw new Error(`Error ${res.status}`)
  return await res.json()
}

// ✅ Fix 1: token ahora se pasa como parámetro
async function createRoom(userId, gameTypeId) {
  const res = await fetch(`${apiBaseUrl}/api/room`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ user_id: userId, game_type_id: gameTypeId }),
  })
  if (!res.ok) throw new Error(`Error ${res.status}`)
  return await res.json()
}

export default function Home() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [games, setGames] = useState([])
  // ✅ Fix 2: estado para el juego seleccionado
  const [gameSelected, setGameSelected] = useState(null)
  // ✅ Fix 3: roomCode es null o string, no booleano
  const [roomCode, setRoomCode] = useState(null)
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    const token = window.localStorage.getItem(sessionStorageKey)
    if (!token) {
      setError('No hay sesión activa.')
      setLoading(false)
      return
    }

    async function loadData() {
      try {
        const sessionRes = await fetch(`${apiBaseUrl}/api/auth/session`, {
          headers: { Authorization: `Bearer ${token}` },
        })
        if (!sessionRes.ok) throw new Error(`Error ${sessionRes.status}`)
        const sessionData = await sessionRes.json()
        if (!sessionData.active || !sessionData.user) throw new Error('Sesión expirada')

        setUser(sessionData.user)
        const gamesData = await getGames(token)
        setGames(gamesData)
      } catch (err) {
        setError(err.message)
      } finally {
        setLoading(false)
      }
    }

    loadData()
  }, [])

  // ✅ Fix 4: handleCreateRoom lee el token y pasa todos los args correctamente
  async function handleCreateRoom() {
    const token = window.localStorage.getItem(sessionStorageKey)
    if (!token || !user || !gameSelected) return
    setCreating(true)
    try {
      const data = await createRoom(token, user.id, gameSelected.id)
      // ajusta según lo que devuelva tu API (data.code, data.room_code, etc.)
      setRoomCode(data.code ?? data.room_code ?? data.id)
    } catch (err) {
      setError(err.message)
    } finally {
      setCreating(false)
    }
  }

  if (loading) return <p>Cargando...</p>
  if (error) return <p>Error: {error}</p>

  return (
    <div>
      <div className="header">
        <h1>Empieza a jugar</h1>
      </div>

      <div className="game-selector">
        {games.map((game) => (
          <div
            key={game.id}
            className={`game-card ${gameSelected?.id === game.id ? 'selected' : ''}`}
            onClick={() => {
              setGameSelected(game)
              setRoomCode(null) // resetea sala si cambian de juego
            }}
          >
            <h2>{game.name}</h2>
            <p>{game.description}</p>
          </div>
        ))}
      </div>

      <div className="room">
        {roomCode ? (
          <div>
            <h2>¡Sala creada!</h2>
            <p>
              Comparte este código con tus amigos:{' '}
              <strong>{roomCode}</strong>
            </p>
          </div>
        ) : (
          <div>
            <h2>Crea una sala</h2>
            <button
              onClick={handleCreateRoom}
              disabled={!gameSelected || creating}
            >
              {creating ? 'Creando...' : 'Crear sala'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}