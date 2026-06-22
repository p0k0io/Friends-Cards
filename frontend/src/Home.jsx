
import { useEffect, useState } from 'react'
import './styles.css'

const apiBaseUrl =
  import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000'

const sessionStorageKey = 'friends-cards.session-token'

async function getGames(token) {
  const res = await fetch(`${apiBaseUrl}/api/games`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (!res.ok) {
    throw new Error(`Error ${res.status}`)
  }

  return await res.json()
}

async function getSession(token) {
  const res = await fetch(`${apiBaseUrl}/api/auth/session`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  })

  if (!res.ok) {
    throw new Error(`Error ${res.status}`)
  }

  return await res.json()
}

async function createRoom(userId, gameTypeId, token) {
  const res = await fetch(
    `${apiBaseUrl}/api/rooms/create?user_id=${userId}&game_type_id=${gameTypeId}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  )

  if (!res.ok) {
    throw new Error(`Error ${res.status}`)
  }

  return await res.json()
}

export default function Home() {
  const [user, setUser] = useState(null)
  const [games, setGames] = useState([])

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [selectedGame, setSelectedGame] = useState(null)

  const [creatingRoom, setCreatingRoom] = useState(false)
  const [room, setRoom] = useState(null)

  useEffect(() => {
    const token = localStorage.getItem(sessionStorageKey)

    if (!token) {
      setError('No hay sesión activa')
      setLoading(false)
      return
    }

    async function loadData() {
      try {
        const session = await getSession(token)

        if (!session.active || !session.user) {
          throw new Error('Sesión expirada')
        }

        setUser(session.user)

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

  async function handleCreateRoom() {
    if (!selectedGame) {
      setError('Selecciona un juego')
      return
    }

    if (!user) {
      setError('Usuario no cargado')
      return
    }

    const token = localStorage.getItem(sessionStorageKey)

    if (!token) {
      setError('Sesión no encontrada')
      return
    }

    try {
      setCreatingRoom(true)
      setError(null)

      const roomData = await createRoom(
        user.id,
        selectedGame.id,
        token
      )

      setRoom(roomData)
    } catch (err) {
      setError(err.message)
    } finally {
      setCreatingRoom(false)
    }
  }

  if (loading) {
    return <p>Cargando...</p>
  }

  if (error) {
    return <p>Error: {error}</p>
  }

  return (
    <div className="home-container">
      <div className="header">
        <h1>Empieza a jugar</h1>

        {user && (
          <p>
            Bienvenido <strong>{user.username}</strong>
          </p>
        )}
      </div>

      <div className="game-selector">
        <h2>Selecciona un juego</h2>

        <div className="games-grid">
          {games.map((game) => (
            <div
              key={game.id}
              className={`game-card ${
                selectedGame?.id === game.id
                  ? 'selected'
                  : ''
              }`}
              onClick={() => {
                setSelectedGame(game)
                setRoom(null)
              }}
            >
              <h3>{game.name}</h3>

              <p>{game.description}</p>
            </div>
          ))}
        </div>
      </div>

      {selectedGame && (
        <div className="selected-game">
          <p>
            Juego seleccionado:{' '}
            <strong>{selectedGame.name}</strong>
          </p>
        </div>
      )}

      <div className="room-section">
        {!room ? (
          <button
            onClick={handleCreateRoom}
            disabled={!selectedGame || creatingRoom}
          >
            {creatingRoom
              ? 'Creando sala...'
              : 'Crear sala'}
          </button>
        ) : (
          <div className="room-created">
            <h2>¡Sala creada!</h2>

            <p>
              Código de invitación:
              <strong> {room.code}</strong>
            </p>

            <p>
              Comparte este código con tus amigos para
              que puedan unirse.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
