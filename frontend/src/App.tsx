import { FormEvent, useEffect, useMemo, useState } from 'react'

type AuthMode = 'login' | 'register'

type HealthState = {
  status: 'idle' | 'loading' | 'ready' | 'error'
  message: string
}

type AppUser = {
  id: string
  username: string
  email: string | null
  avatar_url: string | null
  status: 'online' | 'away' | 'offline'
  is_guest: boolean
  created_at: string
}

type AuthResponse = {
  access_token: string
  token_type: string
  expires_at: string
  user: AppUser
}

type SessionResponse = {
  active: boolean
  expires_at: string | null
  user: AppUser | null
}

type DebugEvent = {
  id: string
  scope: string
  message: string
  details?: string
  at: string
}

type FormState = {
  username: string
  email: string
  identifier: string
  password: string
  confirmPassword: string
}

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000'
const sessionStorageKey = 'friends-cards.session-token'
const registerPasswordMinLength = 8

const emptyFormState: FormState = {
  username: '',
  email: '',
  identifier: '',
  password: '',
  confirmPassword: '',
}

function createDebugId() {
  return `${Date.now().toString(36)}-${Math.random().toString(16).slice(2, 8)}`
}

function formatDateTime(value: string | null) {
  if (!value) return 'No disponible'

  return new Intl.DateTimeFormat('es-ES', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

export default function App() {
  const [mode, setMode] = useState<AuthMode>('login')
  const [form, setForm] = useState<FormState>(emptyFormState)
  const [isHydrating, setIsHydrating] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [authMessage, setAuthMessage] = useState('')
  const [currentUser, setCurrentUser] = useState<AppUser | null>(null)
  const [sessionToken, setSessionToken] = useState<string | null>(null)
  const [sessionExpiresAt, setSessionExpiresAt] = useState<string | null>(null)
  const [debugEvents, setDebugEvents] = useState<DebugEvent[]>([])
  const [apiHealth, setApiHealth] = useState<HealthState>({
    status: 'idle',
    message: 'Sin comprobar',
  })
  const [dbHealth, setDbHealth] = useState<HealthState>({
    status: 'idle',
    message: 'Sin comprobar',
  })

  const isAuthenticated = currentUser !== null

  const pushDebugEvent = (scope: string, message: string, details?: string) => {
    const nextEvent: DebugEvent = {
      id: createDebugId(),
      scope,
      message,
      details,
      at: new Date().toLocaleTimeString('es-ES', { hour12: false }),
    }

    setDebugEvents((current) => [nextEvent, ...current].slice(0, 12))
    if (details) {
      console.info(`[${scope}] ${message}`, details)
    } else {
      console.info(`[${scope}] ${message}`)
    }
  }

  const statusLabel = useMemo(() => {
    if (isHydrating) {
      return 'Verificando sesión...'
    }

    if (isAuthenticated) {
      return `Sesión activa para ${currentUser.username}`
    }

    return 'Listo para entrar'
  }, [currentUser, isAuthenticated, isHydrating])

  const saveSession = (token: string, payload: SessionResponse | AuthResponse) => {
    const user = payload.user
    if (!user) {
      pushDebugEvent('session', 'No se pudo guardar la sesión porque falta el usuario')
      return
    }

    window.localStorage.setItem(sessionStorageKey, token)
    setSessionToken(token)
    setCurrentUser(user)
    setSessionExpiresAt(payload.expires_at)
    pushDebugEvent('session', `Sesión guardada para ${user.username}`, `token=${token.slice(0, 8)}...`)
  }

  const clearSession = () => {
    window.localStorage.removeItem(sessionStorageKey)
    setSessionToken(null)
    setCurrentUser(null)
    setSessionExpiresAt(null)
    pushDebugEvent('session', 'Sesión limpiada')
  }

  const loadSystemHealth = async () => {
    pushDebugEvent('health', 'Consultando salud de API y DB')
    setApiHealth({ status: 'loading', message: 'Verificando API...' })
    setDbHealth({ status: 'loading', message: 'Verificando base de datos...' })

    try {
      const [apiResponse, dbResponse] = await Promise.all([
        fetch(`${apiBaseUrl}/api/health`),
        fetch(`${apiBaseUrl}/api/db-health`),
      ])

      if (!apiResponse.ok) {
        throw new Error('No se pudo leer el estado de la API')
      }

      if (!dbResponse.ok) {
        const errorPayload = await dbResponse.json().catch(() => null)
        throw new Error(errorPayload?.detail ?? 'La base de datos no responde')
      }

      const apiData = await apiResponse.json()
      const dbData = await dbResponse.json()
      const apiRequestId = apiResponse.headers.get('x-request-id') ?? 'sin-request-id'
      const dbRequestId = dbResponse.headers.get('x-request-id') ?? 'sin-request-id'

      setApiHealth({
        status: 'ready',
        message: `API lista: ${apiData.status}`,
      })
      setDbHealth({
        status: 'ready',
        message: `DB conectada en ${dbData.host}:${dbData.port}`,
      })
      pushDebugEvent('health', 'Salud confirmada', `api=${apiRequestId} db=${dbRequestId}`)
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Error inesperado'
      setApiHealth({ status: 'error', message: 'No se pudo confirmar la API' })
      setDbHealth({ status: 'error', message })
      pushDebugEvent('health', 'Salud fallida', message)
    }
  }

  const restoreSession = async () => {
    const storedToken = window.localStorage.getItem(sessionStorageKey)

    if (!storedToken) {
      pushDebugEvent('session', 'No hay token guardado para restaurar')
      setIsHydrating(false)
      return
    }

    pushDebugEvent('session', 'Restaurando token guardado', `token=${storedToken.slice(0, 8)}...`)

    try {
      const response = await fetch(`${apiBaseUrl}/api/auth/session`, {
        headers: {
          Authorization: `Bearer ${storedToken}`,
        },
      })

      if (!response.ok) {
        const errorPayload = await response.json().catch(() => null)
        throw new Error(errorPayload?.detail ?? `Sesión no válida (${response.status})`)
      }

      const data: SessionResponse = await response.json()
      if (!data.active || !data.user) {
        throw new Error('Sesión no válida')
      }

      saveSession(storedToken, data)
      pushDebugEvent('session', 'Sesión restaurada correctamente')
    } catch {
      clearSession()
      pushDebugEvent('session', 'No se pudo restaurar la sesión')
    } finally {
      setIsHydrating(false)
    }
  }

  useEffect(() => {
    void loadSystemHealth()
    void restoreSession()
  }, [])

  const updateField = (field: keyof FormState, value: string) => {
    setForm((current) => ({
      ...current,
      [field]: value,
    }))
  }

  const submitAuth = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setAuthMessage('')

    if (mode === 'register' && form.password !== form.confirmPassword) {
      setAuthMessage('Las contraseñas no coinciden')
      return
    }

    if (mode === 'register' && form.password.length < registerPasswordMinLength) {
      setAuthMessage(`La contraseña debe tener al menos ${registerPasswordMinLength} caracteres`)
      return
    }

    setIsSubmitting(true)
    pushDebugEvent('auth', `Enviando ${mode === 'register' ? 'registro' : 'login'}`)

    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login'
      const payload =
        mode === 'register'
          ? {
              username: form.username.trim(),
              email: form.email.trim(),
              password: form.password,
            }
          : {
              identifier: form.identifier.trim(),
              password: form.password,
            }

      const response = await fetch(`${apiBaseUrl}${endpoint}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      })

      const requestId = response.headers.get('x-request-id') ?? 'sin-request-id'

      if (!response.ok) {
        const errorPayload = await response.json().catch(() => null)
        const message = errorPayload?.detail ?? `No se pudo completar la autenticación (${response.status})`
        pushDebugEvent('auth', 'Respuesta de error del backend', `status=${response.status} request=${requestId} detail=${message}`)
        throw new Error(message)
      }

      const data: AuthResponse = await response.json()
      saveSession(data.access_token, data)
      setAuthMessage(mode === 'register' ? 'Cuenta creada y sesión activa' : 'Sesión iniciada correctamente')
      pushDebugEvent('auth', 'Autenticación correcta', `status=${response.status} request=${requestId} user=${data.user.username}`)
      setForm(emptyFormState)
      setMode('login')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Error inesperado'
      setAuthMessage(message)
      pushDebugEvent('auth', 'Autenticación fallida', message)
    } finally {
      setIsSubmitting(false)
    }
  }

  const logout = async () => {
    if (!sessionToken) {
      clearSession()
      return
    }

    pushDebugEvent('session', 'Cerrando sesión', `token=${sessionToken.slice(0, 8)}...`)
    try {
      const response = await fetch(`${apiBaseUrl}/api/auth/logout`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${sessionToken}`,
        },
      })

      const requestId = response.headers.get('x-request-id') ?? 'sin-request-id'
      if (!response.ok) {
        const errorPayload = await response.json().catch(() => null)
        pushDebugEvent('session', 'Logout rechazado', `status=${response.status} request=${requestId} detail=${errorPayload?.detail ?? 'sin detalle'}`)
      } else {
        pushDebugEvent('session', 'Logout correcto', `status=${response.status} request=${requestId}`)
      }
    } finally {
      clearSession()
    }
  }

  return (
    <main className="auth-shell">
      <section className="ambient ambient-one" />
      <section className="ambient ambient-two" />

      <section className="hero-panel">
        <p className="eyebrow">Friends & Cards</p>
        <h1>Acceso limpio, responsivo y con sesión persistente.</h1>
        <p className="lede">
          Inicia sesión, crea cuenta nueva y valida automáticamente si la sesión sigue activa
          al recargar. El backend confirma tanto la autenticación como el estado real de la base.
        </p>

        <div className="hero-metrics">
          <article className={`metric ${apiHealth.status}`}>
            <span>API</span>
            <strong>{apiHealth.message}</strong>
          </article>
          <article className={`metric ${dbHealth.status}`}>
            <span>DB</span>
            <strong>{dbHealth.message}</strong>
          </article>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-topbar">
          <span className={`session-pill ${isAuthenticated ? 'active' : ''}`}>{statusLabel}</span>
          <button type="button" className="ghost-button" onClick={() => void loadSystemHealth()}>
            Revalidar sistema
          </button>
        </div>

        {isAuthenticated && currentUser ? (
          <div className="dashboard-card">
            <div className="dashboard-header">
              <div>
                <p className="section-label">Sesión activa</p>
                <h2>{currentUser.username}</h2>
                <p className="subtle-text">
                  {currentUser.email ?? 'Sin correo registrado'} · Estado {currentUser.status}
                </p>
              </div>

              <button type="button" onClick={() => void logout()}>
                Cerrar sesión
              </button>
            </div>

            <div className="session-grid">
              <article className="info-card">
                <span>Usuario</span>
                <strong>{currentUser.username}</strong>
              </article>
              <article className="info-card">
                <span>Tipo</span>
                <strong>{currentUser.is_guest ? 'Invitado' : 'Registrado'}</strong>
              </article>
              <article className="info-card">
                <span>Expira</span>
                <strong>{formatDateTime(sessionExpiresAt)}</strong>
              </article>
              <article className="info-card">
                <span>Creado</span>
                <strong>{formatDateTime(currentUser.created_at)}</strong>
              </article>
            </div>
          </div>
        ) : (
          <div className="auth-card">
            <div className="mode-switch">
              <button
                type="button"
                className={mode === 'login' ? 'mode-button active' : 'mode-button'}
                onClick={() => setMode('login')}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                className={mode === 'register' ? 'mode-button active' : 'mode-button'}
                onClick={() => setMode('register')}
              >
                Crear cuenta
              </button>
            </div>

            <form className="auth-form" onSubmit={submitAuth}>
              {mode === 'register' ? (
                <div className="field-grid">
                  <label>
                    <span>Usuario</span>
                    <input
                      type="text"
                      autoComplete="username"
                      placeholder="tu_usuario"
                      value={form.username}
                      onChange={(event) => updateField('username', event.target.value)}
                      required
                    />
                  </label>
                  <label>
                    <span>Correo</span>
                    <input
                      type="email"
                      autoComplete="email"
                      placeholder="correo@dominio.com"
                      value={form.email}
                      onChange={(event) => updateField('email', event.target.value)}
                      required
                    />
                  </label>
                </div>
              ) : (
                <label>
                  <span>Usuario o correo</span>
                  <input
                    type="text"
                    autoComplete="username"
                    placeholder="tu_usuario o correo@dominio.com"
                    value={form.identifier}
                    onChange={(event) => updateField('identifier', event.target.value)}
                    required
                  />
                </label>
              )}

              <label>
                <span>Contraseña</span>
                <input
                  type="password"
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  minLength={mode === 'register' ? registerPasswordMinLength : undefined}
                  placeholder="••••••••"
                  value={form.password}
                  onChange={(event) => updateField('password', event.target.value)}
                  required
                />
              </label>

              {mode === 'register' ? (
                <label>
                  <span>Confirmar contraseña</span>
                  <input
                    type="password"
                    autoComplete="new-password"
                    minLength={registerPasswordMinLength}
                    placeholder="••••••••"
                    value={form.confirmPassword}
                    onChange={(event) => updateField('confirmPassword', event.target.value)}
                    required
                  />
                </label>
              ) : null}

              {authMessage ? <p className="feedback">{authMessage}</p> : null}

              <button type="submit" disabled={isSubmitting}>
                {isSubmitting ? 'Procesando...' : mode === 'register' ? 'Crear cuenta' : 'Entrar'}
              </button>
            </form>
          </div>
        )}

        <section className="debug-panel">
          <div className="debug-header">
            <div>
              <p className="section-label">Debug</p>
              <h3>Traza de frontend</h3>
            </div>
            <button type="button" className="ghost-button" onClick={() => setDebugEvents([])}>
              Limpiar logs
            </button>
          </div>

          <div className="debug-list" role="log" aria-live="polite">
            {debugEvents.length === 0 ? (
              <p className="debug-empty">Todavía no hay eventos. Inicia sesión, registra una cuenta o revalida la sesión.</p>
            ) : (
              debugEvents.map((event) => (
                <article key={event.id} className="debug-item">
                  <div className="debug-item-top">
                    <span className="debug-pill">{event.scope}</span>
                    <time>{event.at}</time>
                  </div>
                  <strong>{event.message}</strong>
                  {event.details ? <p>{event.details}</p> : null}
                </article>
              ))
            )}
          </div>
        </section>
      </section>
    </main>
  )
}
