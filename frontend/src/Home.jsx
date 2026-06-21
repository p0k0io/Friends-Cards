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
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
  })

  if (!res.ok) {
    throw new Error(`Error ${res.status}`)
  }

  return await res.json()
}

export default function Home() {
  const [user, setUser] = useState(null)
  const [sessionExpiresAt, setSessionExpiresAt] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [games, setGames] = useState([])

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

      if (!sessionData.active || !sessionData.user) {
        throw new Error('Sesión expirada')
      }

      setUser(sessionData.user)
      setSessionExpiresAt(sessionData.expires_at)

      // 👇 aquí traes los juegos
      const gamesData = await getGames(token)
      console.log('Games:', gamesData)
      setGames(gamesData)

    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  loadData()
}, [])

  if (loading) return <p>Cargando...</p>
  if (error) return <p>Error: {error}</p>

  return (
    <div>
    <div className="header">
        <h1>Hora de empezar a jugar</h1>
    </div>
    
    <div className='game-selector'>
        <div>
            {games.map((game) => (
                <div key={game.id}>
                    <h2>{game.name}</h2>
                    <p>{game.description}</p>
                </div>
            ))}
        </div>
    </div>

    </div>
  )
}
