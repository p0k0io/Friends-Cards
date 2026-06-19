import { useEffect, useState } from 'react'

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000'
const sessionStorageKey = 'friends-cards.session-token'

function formatDateTime(value) {
  if (!value) return 'No disponible'
  return new Intl.DateTimeFormat('es-ES', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

export default function Home() {
  const [user, setUser] = useState(null)
  const [sessionExpiresAt, setSessionExpiresAt] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    const token = window.localStorage.getItem(sessionStorageKey)

    if (!token) {
      setError('No hay sesión activa.')
      setLoading(false)
      return
    }

    fetch(`${apiBaseUrl}/api/auth/session`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => {
        if (!res.ok) throw new Error(`Error ${res.status}`)
        return res.json()
      })
      .then((data) => {
        if (!data.active || !data.user) throw new Error('Sesión expirada')
        setUser(data.user)
        setSessionExpiresAt(data.expires_at)
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <p>Cargando...</p>
  if (error) return <p>Error: {error}</p>

  return (
    <div>
      <h1>Perfil de usuario</h1>
      <p><strong>ID:</strong> {user.id}</p>
      <p><strong>Usuario:</strong> {user.username}</p>
      <p><strong>Correo:</strong> {user.email ?? '—'}</p>
      <p><strong>Estado:</strong> {user.status}</p>
      <p><strong>Tipo:</strong> {user.is_guest ? 'Invitado' : 'Registrado'}</p>
      <p><strong>Creado:</strong> {formatDateTime(user.created_at)}</p>
      <p><strong>Sesión expira:</strong> {formatDateTime(sessionExpiresAt)}</p>
    </div>
  )
}
