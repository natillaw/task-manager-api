# Task Manager API

[![CI](https://github.com/natillaw/task-manager-api/actions/workflows/ci.yml/badge.svg)](https://github.com/natillaw/task-manager-api/actions/workflows/ci.yml)
![Node](https://img.shields.io/badge/node-%E2%89%A520-339933)
![License](https://img.shields.io/badge/license-MIT-blue)

API REST **multi-organización** para gestionar proyectos y tareas, construida con **Express 5, Prisma 7 y PostgreSQL**.
Autenticación con JWT, roles por organización, validación estricta de entrada, documentación OpenAPI y una batería de
tests de integración contra una base de datos real.

## Qué incluye

- **Multi-tenant de verdad:** un usuario puede pertenecer a varias organizaciones; proyectos y tareas están aislados por
  organización y cada consulta lo verifica (hay tests que intentan acceder desde otra organización).
- **Auth con JWT + bcrypt:** registro, login (con selección de organización), `/auth/me`. El token solo lleva
  `userId` y `organizationId`; **el rol se lee de la base de datos en cada petición**, así que quitar a alguien o
  cambiarle el rol surte efecto al instante, aunque su token no haya expirado.
- **Roles `ADMIN` / `MEMBER`:** administrar miembros y borrar proyectos es solo de ADMIN; la organización nunca puede
  quedarse sin administradores.
- **Proyectos y tareas** con estado, prioridad, fecha límite y asignación (solo a miembros de la organización).
  Filtros (`status`, `priority`, `assignedTo`, `overdue`, búsqueda por título), orden y **paginación estable**.
- **Validación con zod** en body, query y params; errores con un formato único y códigos estables.
- **Seguridad:** `helmet`, CORS configurable, límite de intentos en login/registro, tope de tamaño de body,
  verificación de algoritmo JWT (`HS256`), respuesta idéntica para usuario inexistente o contraseña errónea, y
  **los logs nunca incluyen tokens**.
- **Operación:** configuración validada al arrancar (falla rápido si falta `JWT_SECRET`), `/health` que comprueba la
  base de datos, logs JSON con `pino`, cierre ordenado con `SIGTERM`, Dockerfile y `docker-compose`.
- **Docs interactivas:** Swagger UI en `/docs` y la especificación en `/openapi.json`.

## Empezar

### Opción A: todo con Docker

```bash
docker compose up --build
```

La API queda en <http://localhost:3000> y la documentación en <http://localhost:3000/docs>. Las migraciones se
aplican solas al arrancar. Define `JWT_SECRET` en tu entorno para no usar el valor de desarrollo.

### Opción B: base de datos en Docker, API en tu máquina

```bash
cp .env.example .env            # y ajusta JWT_SECRET
docker compose up -d db
npm install
npm run db:migrate              # aplica las migraciones
npm run db:seed                 # (opcional) datos de demo
npm run dev
```

Con los datos de demo puedes entrar con `admin@demo.test` o `member@demo.test` (contraseña `demo12345`).

## Probarla en 30 segundos

```bash
# 1. Registro: crea tu usuario y tu organización (quedas como ADMIN)
curl -s -X POST localhost:3000/auth/register -H 'content-type: application/json' \
  -d '{"email":"ana@example.com","password":"password123","name":"Ana","organizationName":"Acme"}'

# 2. Guarda el token de la respuesta
TOKEN=...

# 3. Crea un proyecto y una tarea
curl -s -X POST localhost:3000/projects -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"name":"Lanzamiento"}'
curl -s -X POST localhost:3000/projects/<projectId>/tasks -H "Authorization: Bearer $TOKEN" -H 'content-type: application/json' \
  -d '{"title":"Escribir el README","priority":"HIGH","dueDate":"2026-12-31"}'

# 4. Tareas vencidas y sin terminar, ordenadas por fecha
curl -s "localhost:3000/projects/<projectId>/tasks?overdue=true&sort=dueDate&order=asc" -H "Authorization: Bearer $TOKEN"
```

## Endpoints

Todas las rutas, salvo `/`, `/health`, `/docs`, `/auth/register` y `/auth/login`, requieren `Authorization: Bearer <token>`.
El detalle completo (esquemas, parámetros y respuestas) está en `/docs`.

| Método | Ruta | Descripción | Rol |
|---|---|---|---|
| GET | `/health` | Estado del servicio y de la base de datos | — |
| POST | `/auth/register` | Crea usuario y organización | — |
| POST | `/auth/login` | Inicia sesión (opcional `organizationId`) | — |
| GET | `/auth/me` | Usuario actual y sus organizaciones | cualquiera |
| GET | `/organization` | Resumen de la organización actual | cualquiera |
| GET | `/organization/members` | Lista de miembros | cualquiera |
| POST | `/organization/members` | Añade a un usuario registrado por email | ADMIN |
| PATCH | `/organization/members/:userId` | Cambia el rol de un miembro | ADMIN |
| DELETE | `/organization/members/:userId` | Quita a un miembro (sus tareas quedan sin asignar) | ADMIN |
| GET / POST | `/projects` | Listar (búsqueda y paginación) / crear | cualquiera |
| GET / PATCH | `/projects/:id` | Detalle con conteo de tareas por estado / renombrar | cualquiera |
| DELETE | `/projects/:id` | Borra el proyecto y sus tareas | ADMIN |
| GET / POST | `/projects/:projectId/tasks` | Listar con filtros / crear | cualquiera |
| GET | `/tasks/mine` | Mis tareas en la organización actual | cualquiera |
| GET / PATCH / DELETE | `/tasks/:id` | Detalle / actualizar / borrar | cualquiera |

**Formato de errores** (siempre igual):

```json
{ "error": { "code": "BAD_REQUEST", "message": "Datos inválidos",
             "details": [{ "in": "body", "path": "email", "message": "Email inválido" }] } }
```

Códigos: `BAD_REQUEST` (400), `UNAUTHORIZED` (401), `FORBIDDEN` (403), `NOT_FOUND` (404), `CONFLICT` (409),
`PAYLOAD_TOO_LARGE` (413), `RATE_LIMITED` (429), `INTERNAL` (500).

**Listados paginados:** `{ "data": [...], "meta": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 } }`
(`limit` máximo 100).

## Modelo de datos

```mermaid
erDiagram
    User ||--o{ Membership : "pertenece"
    Organization ||--o{ Membership : "tiene"
    Organization ||--o{ Project : "tiene"
    Project ||--o{ Task : "contiene"
    User |o--o{ Task : "asignada a"
    Membership {
        string role "ADMIN o MEMBER"
    }
    Task {
        string status "PENDING, IN_PROGRESS o DONE"
        string priority "LOW, MEDIUM o HIGH"
    }
```

Borrados: eliminar una organización o un proyecto elimina lo que cuelga de él (cascada); eliminar un usuario deja sus tareas
sin asignar. Hay índices en `organizationId`, `(projectId, status)` y `assignedTo`.

## Decisiones de diseño

- **Rol desde la base de datos, no desde el token.** Cuesta una consulta por petición, pero evita que un token
  viejo conserve permisos tras un cambio de rol o una expulsión.
- **Aislamiento por organización en la consulta, no después.** Los controladores filtran por `organizationId` en el
  `where`, de modo que acceder a un recurso ajeno es un 404 (no se revela que exista).
- **`req.valid` en vez de reasignar `req.query`:** en Express 5 `req.query` es de solo lectura.
- **Paginación con desempate por `id`** para que el orden sea determinista entre páginas.
- **Hash de relleno en el login** para que tarde parecido exista o no el usuario.
- **Sin refresh tokens (todavía):** el token dura 2 h (configurable). Está en la hoja de ruta.

## Tests

Son **tests de integración contra PostgreSQL real** (supertest + Jest): 54 tests en 6 suites que cubren auth, permisos,
aislamiento entre organizaciones, validación, filtros/paginación y que cada ruta documentada en OpenAPI exista.

```bash
docker compose up -d db     # solo la primera vez / si no está corriendo
npm test                    # crea la base `taskmanager_test` y aplica las migraciones solo
npm run test:coverage
npm run lint
```

Los tests **se niegan a correr** contra una base cuyo nombre no contenga `test`, porque vacían las tablas. Para usar
otro servidor define `TEST_DATABASE_URL`.

## Configuración

| Variable | Por defecto | Descripción |
|---|---|---|
| `DATABASE_URL` | — (obligatoria) | Cadena de conexión a PostgreSQL |
| `JWT_SECRET` | — (obligatoria) | Secreto para firmar tokens, mínimo 16 caracteres |
| `JWT_EXPIRES_IN` | `2h` | Duración del token |
| `PORT` | `3000` | Puerto HTTP |
| `CORS_ORIGINS` | `*` | Orígenes permitidos separados por comas (usa valores concretos en producción) |
| `RATE_LIMIT_AUTH_MAX` | `20` | Intentos de login/registro por IP cada 15 min |
| `BCRYPT_ROUNDS` | `10` | Coste del hash de contraseñas |
| `LOG_LEVEL` | `info` | `fatal` … `trace`, `silent` |

## Estructura

```
src/
  app.js            Express: middleware, rutas y manejo de errores (sin listen, para poder testearlo)
  server.js         Arranque y cierre ordenado
  config/           Validación del entorno (zod) y cliente de Prisma
  routes/           Una definición de rutas por recurso
  controllers/      Lógica de cada endpoint
  schemas/          Validación de entrada (zod)
  middleware/       Auth/roles, validación, errores, rate limiting
  docs/openapi.js   Especificación OpenAPI
prisma/             Schema, migraciones y seed
tests/              Suites de integración
```

## Hoja de ruta

- Refresh tokens y revocación
- Invitaciones por correo (hoy se añade a usuarios ya registrados)
- Comentarios y etiquetas en tareas
- Despliegue de ejemplo (Render / Fly.io)

## Licencia

[MIT](LICENSE)
