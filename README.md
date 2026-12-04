# Hotel Management System – Back End

Node.js + Express REST API.

## Architecture

```
src/
  config/        environment & shared clients
  models/        data models (Prisma model access)
  routes/        express routers (URL -> controller)
  controllers/   HTTP layer: read request, call service, send response
  services/      business logic
  validators/    zod schemas
  middlewares/   auth, validation, error handling
  utils/         helpers
```

## Getting started

```bash
npm install
cp .env.example .env
npm run dev
```

## Database (Prisma + SQLite)

The schema lives in `prisma/schema.prisma` and the connection string in `DATABASE_URL` (`.env`).

```bash
npm run prisma:migrate    # create/apply migrations in development
npm run prisma:generate   # regenerate the Prisma client
npm run prisma:studio     # browse the data
```

## Authentication (JWT)

- Access token (short lived) sent as `Authorization: Bearer <token>`.
- Refresh token (long lived) stored hashed in the DB, rotated on every refresh, revoked on logout.
- Roles: `ADMIN`, `MANAGER`, `STAFF`. Create the first admin with `npm run db:seed` (see `SEED_ADMIN_*` in `.env`).

| Method | Path | Access | Description |
| ------ | ---- | ------ | ----------- |
| POST | `/api/auth/login` | public | `{ email, password }` → user + tokens |
| POST | `/api/auth/refresh` | public | `{ refreshToken }` → new token pair |
| POST | `/api/auth/logout` | public | `{ refreshToken }` → revokes the token |
| GET | `/api/auth/me` | authenticated | current user |
| POST | `/api/users/register` | public (role assignment: ADMIN) | `{ name, email, password, role? }` |
| GET | `/api/users/:id` | ADMIN | get a user |
| PATCH | `/api/users/:id/activate` | ADMIN | activate a user |
| PATCH | `/api/users/:id/deactivate` | ADMIN | deactivate a user (revokes their sessions) |

## Validation

Requests are validated with [zod](https://zod.dev) through the `validate({ body, params, query })`
middleware (`src/middlewares/validate.js`); schemas live in `src/validators/`. Invalid requests get:

```json
{ "success": false, "message": "Validation failed", "details": [{ "location": "body", "path": "email", "message": "..." }] }
```
