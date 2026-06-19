# Friends & Cards

Proyecto full stack con React en el frontend y FastAPI en el backend, conectado a PostgreSQL local.

## Estructura

- `frontend/`: app React con Vite
- `backend/`: API FastAPI, autenticacion y test de conexion a la base de datos
- `backend/sql/001_auth_sessions.sql`: tabla auxiliar para sesiones persistentes

## Requisitos

- Node.js 18 o superior
- Python 3.14 con el entorno virtual ya creado en `.venv`
- PostgreSQL local en `localhost:5433`

## Variables de conexion

El backend usa estos valores por defecto:

- Host: `localhost`
- Puerto: `5433`
- Base de datos: `postgres`
- Usuario: `postgres`
- Contraseña: `admin`

Puedes sobrescribirlos con variables de entorno `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` y `DB_PASSWORD`.

Tambien puedes ajustar `SESSION_TTL_HOURS` para cambiar la duracion de la sesion.

## Arranque del backend

```powershell
cd backend
python -m pip install -r requirements.txt
uvicorn app.main:app --reload
```

## Test de conexion

```powershell
cd backend
pytest
```

## Arranque del frontend

```powershell
cd frontend
npm install
npm run dev
```

## API

- `GET /api/health`: estado general
- `GET /api/db-health`: prueba real de conexion a PostgreSQL
- `POST /api/auth/register`: crea usuario y abre sesion
- `POST /api/auth/login`: inicia sesion con usuario o correo
- `GET /api/auth/session`: valida la sesion activa usando el bearer token
- `POST /api/auth/logout`: revoca la sesion actual

## Debug

- El backend emite `request-id` y logs por cada llamada HTTP y cada operacion de auth.
- El frontend muestra una traza de depuracion con el resultado de health, register, login, restore y logout.
- Si una peticion falla, revisa el `request-id` que aparece en la traza del frontend y en los logs del backend.
