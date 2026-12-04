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

## Management portal

All portal endpoints require authentication. List endpoints accept `page` and `limit` (max 100)
and respond with `{ success, data, meta: { page, limit, total, totalPages } }`.

### Data model

| Entity | Fields |
| ------ | ------ |
| Branch | `id`, `name`, `location`, has many rooms and reservations |
| Client | `id`, `name`, `phone` (unique, `+XX N...`), `email` (unique), has many reservations |
| Room | `id`, `roomNumber` (unique), `branchId`, `type` (`studio`/`double`/`king`/`penthouse`), `price`, `reservationId` (nullable, one reservation per room) |
| Reservation | `id`, `dateFrom`, `dateTo`, `discount` (1-100 %, optional), `clientId`, `branchId`, optional room |

### Endpoints

| Method | Path | Access | Notes |
| ------ | ---- | ------ | ----- |
| GET | `/api/branches` | any role | `?search=` |
| GET | `/api/branches/:id` | any role | includes rooms |
| POST | `/api/branches` | ADMIN, MANAGER | `{ name, location }` |
| PATCH | `/api/branches/:id` | ADMIN, MANAGER | |
| DELETE | `/api/branches/:id` | ADMIN, MANAGER | only when it has no rooms/reservations |
| GET | `/api/rooms` | any role | `?branchId=&type=&available=true\|false` |
| GET | `/api/rooms/:id` | any role | |
| POST | `/api/rooms` | ADMIN, MANAGER | `{ roomNumber, branchId, type, price, reservationId? }` |
| PATCH | `/api/rooms/:id` | any role | `reservationId` can be set, or `null` to free the room |
| DELETE | `/api/rooms/:id` | ADMIN, MANAGER | |
| GET | `/api/reservations` | any role | `?branchId=&clientId=` |
| GET | `/api/reservations/:id` | any role | |
| POST | `/api/reservations` | any role | see below |
| PATCH | `/api/reservations/:id` | any role | `roomId: null` unassigns the room, `discount: null` removes the discount |
| DELETE | `/api/reservations/:id` | any role | see below |
| GET | `/api/clients` | any role | `?search=` (name, email, phone) |
| GET | `/api/clients/:id` | any role | includes reservations |
| PATCH | `/api/clients/:id` | any role | `{ name?, phone?, email? }` |

### Business rules

- **Creating a reservation** — send either `clientId` (existing client) or `client: { name, phone, email }`;
  without a `clientId` a new client is created (409 if the email/phone is already used).
  The room is optional (`roomId` or `roomNumber`); `branchId` may be omitted when a room is given.
  The room must belong to the reservation's branch and must not already hold a reservation.

  ```json
  {
    "dateFrom": "2026-12-10",
    "dateTo": "2026-12-12",
    "discount": 10,
    "roomNumber": "101",
    "client": { "name": "Ali", "phone": "+20 1012345678", "email": "ali@example.com" }
  }
  ```

- **Deleting a reservation** frees its room; if the client has no reservations left, the client is deleted too.
- **Clients** are only read and updated directly — they are created/deleted through reservations.
- **Rooms** can be updated to set `reservationId` (same branch, not held by another room) or to `null`.
