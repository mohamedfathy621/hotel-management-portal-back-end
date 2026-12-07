# Hotel Management System – Back End

REST + real-time API for running hotel branches: rooms, reservations, clients, activities,
restaurants, attractions and dynamic forms for staff, plus a temporary guest portal (room service,
chat, alerts, review forms) for clients during their stay.

**Version 1.0.0** · Node.js ≥ 18 · Express 5 · Prisma (SQLite) · JWT · zod · Socket.IO · nodemailer

---

## Contents

- [Features](#features)
- [Getting started](#getting-started)
- [Scripts](#scripts)
- [Project structure](#project-structure)
- [Configuration](#configuration)
- [Conventions (responses, errors, pagination, validation)](#conventions)
- [Roles and access](#roles-and-access)
- [Data model](#data-model)
- [API](#api)
  - [Authentication and users](#authentication-and-users)
  - [Guest accounts (temporary client login)](#guest-accounts-temporary-client-login)
  - [Management portal](#management-portal)
  - [Activities](#activities)
  - [Attractions](#attractions)
  - [Restaurants](#restaurants)
  - [Dynamic forms](#dynamic-forms)
  - [Guest forms (PR, staff review, branch review)](#guest-forms-pr-staff-review-branch-review)
  - [Room service](#room-service)
  - [Chat (staff ↔ guests)](#chat-staff--guests)
  - [Buffet open alert](#buffet-open-alert)
- [Real-time (WebSocket)](#real-time-websocket)
- [Background tasks](#background-tasks)
- [Email](#email)
- [Versions](#versions)

---

## Features

| Area | What it does |
| ---- | ------------ |
| Auth | JWT access + rotating refresh tokens, roles `ADMIN` / `MANAGER` / `STAFF` / `CLIENT` |
| Management portal | Branches, rooms, reservations, clients (clients are created and deleted through reservations) |
| Guest accounts | Staff invite a reservation's client by email (one-time code); the account expires at the end of the stay |
| Activities | Activities and activity bookings, with automatic pricing |
| Attractions | Places near each branch |
| Restaurants | Restaurants, menu items, orders |
| Dynamic forms | Forms with typed questions, answered per target (e.g. a reservation) |
| Guest forms | PR, staff review and branch review forms filled in by guests |
| Room service | Guests request it, staff are notified live, guests are notified when it's resolved |
| Chat | Staff start conversations with selected guests; live messages |
| Buffet alert | Staff broadcast "buffet is open" to all guests or one branch's guests |

---

## Getting started

```bash
npm install                 # also generates the Prisma client
cp .env.example .env        # then adjust the values
npm run prisma:migrate      # create the SQLite database and apply migrations
npm run db:seed             # first ADMIN account + the guest forms
npm run dev                 # http://localhost:3000/api/health
```

Log in as the seeded admin (`SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`, by default
`admin@hotel.local` / `Admin@12345`) with `POST /api/auth/login`.

In production, use `npm run prisma:deploy` (applies migrations without prompting) and `npm start`.
On startup the server also starts Socket.IO (same port) and the background worker and scheduler.

---

## Scripts

| Script | Description |
| ------ | ----------- |
| `npm run dev` | Start with nodemon (restarts on changes) |
| `npm start` | Start the server |
| `npm run prisma:migrate` | Create/apply migrations in development (`prisma migrate dev`) |
| `npm run prisma:deploy` | Apply pending migrations (production) |
| `npm run prisma:generate` | Regenerate the Prisma client (runs automatically after `npm install`) |
| `npm run prisma:studio` | Browse the database |
| `npm run db:seed` | Create the initial admin and the guest forms (safe to run again) |

---

## Project structure

Model + routes + controller architecture with a service layer for business logic:

```
prisma/
  schema.prisma        data models
  migrations/          SQL migrations
  seed.js              initial admin + guest forms
src/
  server.js            HTTP server + Socket.IO + background tasks, graceful shutdown
  app.js               Express app (middlewares, /api routes, error handling)
  config/              env settings, Prisma client, guest form definitions
  routes/              express routers (URL -> middlewares -> controller)
  controllers/         HTTP layer: read request, call service, send response
  services/            business logic
  models/              data access (Prisma queries)
  validators/          zod schemas
  middlewares/         authenticate / authorize, validate, error handling
  utils/               AppError, JWT, passwords, pagination, roles, account checks
  mail/                email layer (nodemailer)           – see src/mail/README.md
  sockets/             WebSocket layer (Socket.IO)        – see src/sockets/README.md
  tasks/               background tasks + scheduler       – see src/tasks/README.md
```

A request flows `route → authenticate/authorize → validate → controller → service → model`.
Services throw `AppError`s, which the error handler turns into JSON responses.

---

## Configuration

All settings come from environment variables (`.env`; see `.env.example`).

| Variable | Default | Description |
| -------- | ------- | ----------- |
| `NODE_ENV` | `development` | `production` hides internal error messages and switches email to SMTP |
| `PORT` | `3000` | HTTP + WebSocket port |
| `DATABASE_URL` | – | SQLite connection string, e.g. `file:./dev.db` (relative to `prisma/`) |
| `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` | dev fallbacks | **Required in production** |
| `JWT_ACCESS_EXPIRES_IN` / `JWT_REFRESH_EXPIRES_IN` | `15m` / `7d` | Token lifetimes |
| `BCRYPT_SALT_ROUNDS` | `10` | Password hashing cost |
| `SEED_ADMIN_NAME` / `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | `Administrator` / `admin@hotel.local` / `Admin@12345` | Account created by `npm run db:seed` |
| `CLIENT_ACTIVATION_URL` | `http://localhost:5173/activate` | Guest portal page linked from the invitation email |
| `CLIENT_INVITE_TTL_HOURS` | `48` | How long an invitation code works (never past the stay) |
| `CLIENT_INVITE_MAX_ATTEMPTS` | `5` | Wrong codes before an invitation is locked |
| `MAIL_TRANSPORT`, `MAIL_FROM`, `MAIL_APP_NAME`, `SMTP_*` | `console` outside production | Email, see [src/mail/README.md](src/mail/README.md). Outside production emails are only logged |
| `SOCKET_PATH`, `SOCKET_CORS_ORIGIN` | `/socket.io`, `*` | WebSocket, see [src/sockets/README.md](src/sockets/README.md) |
| `TASKS_BROKER` | `memory` | Use **`prisma`** so scheduled jobs survive restarts; see [src/tasks/README.md](src/tasks/README.md) for all `TASKS_*` settings |

---

## Conventions

**Responses.** Success: `{ "success": true, "data": ... }` (sometimes with a `message`). Lists add
`meta: { page, limit, total, totalPages }` and accept `?page=` (default 1) and `?limit=` (default 20,
max 100).

**Errors.** `{ "success": false, "message": "...", "details"?: ... }`

| Status | When |
| ------ | ---- |
| 400 | Validation failed, malformed JSON, or a business rule (e.g. dates, invalid answers) |
| 401 | Missing/invalid/expired token or bad credentials |
| 403 | Role not allowed, account deactivated or expired |
| 404 | Resource or route not found (also returned for resources you may not see) |
| 409 | Unique value already used, or the record is still referenced (e.g. branch with rooms) |
| 502 | Email could not be sent |

**Validation.** Requests are validated with [zod](https://zod.dev) by the
`validate({ body, params, query })` middleware; schemas live in `src/validators/`. Failures return:

```json
{ "success": false, "message": "Validation failed", "details": [{ "location": "body", "path": "email", "message": "..." }] }
```

**Formats.** Ids are UUIDs. Dates are ISO strings (`2026-12-10` or full timestamps). Phones use
`+XX N...` (e.g. `+20 1012345678`). Discounts are whole percentages 1-100. Prices of activities and
menu items are decimal strings (`"150.00"`; numbers are accepted and converted).

---

## Roles and access

| Role | Who | Can use |
| ---- | --- | ------- |
| `ADMIN` | Hotel admin | Everything, including user management |
| `MANAGER` | Branch/hotel manager | All staff features + creating/editing/deleting catalog data (branches, rooms, activities, attractions, restaurants, menus, forms) |
| `STAFF` | Employee | Day-to-day work: reservations, clients, bookings, orders, guest invitations, room service, chat, alerts |
| `CLIENT` | Guest, temporary | Guest features only: room service, chat, guest forms, reading attractions and restaurant menus |

"Staff" below means `ADMIN`, `MANAGER` or `STAFF`. `CLIENT` accounts get 403 on every staff endpoint.
An account can't log in, refresh or use its token when it is deactivated or past its `expiresAt`.

---

## Data model

Full schema: `prisma/schema.prisma`.

| Entity | Fields |
| ------ | ------ |
| User | `id`, `name`, `email` (unique), `role`, `isActive`, `clientId` (CLIENT only), `expiresAt` (CLIENT only) |
| Branch | `id`, `name`, `location`; has rooms, reservations, attractions, restaurants |
| Client | `id`, `name`, `phone` (unique), `email` (unique); has reservations, an optional guest account |
| Room | `id`, `roomNumber` (unique), `branchId`, `type` (`studio` / `double` / `king` / `penthouse`), `price`, `reservationId` (nullable, one reservation per room) |
| Reservation | `id`, `dateFrom`, `dateTo`, `discount?`, `clientId`, `branchId`, optional room |
| ClientInvite | `id`, `reservationId`, `otpHash`, `attempts`, `expiresAt`, `usedAt` |
| Activity | `id`, `name`, `description`, `price` (string, per person) |
| ActivityReservation | `id`, `date`, `clientId`, `activityId`, `totalPersons`, `price` (number), `discount?` |
| Attraction | `id`, `name`, `description`, `location`, `distance` (free text), `branchId` |
| Restaurant | `id`, `name`, `branchId`; has items (its menu) and orders |
| Item | `id`, `name`, `description`, `price` (string), `restaurantId` (the spec's `menu`) |
| Order | `id`, `totalPrice`, `date`, `createdAt`, `items` (array of item ids), `restaurantId` |
| Form / Question | form `id`, `name`; question `id`, `formId`, `label`, `type`, `options?`, `position` |
| Folder / Answer | folder `id`, `formId`, `targetId`, `createdAt`; answer `id`, `questionId`, `folderId`, `value?`, `createdAt` |
| RoomServiceRequest | `id`, `clientId`, `reservationId?`, `roomId?`, `message`, `status` (`PENDING` / `RESOLVED`), `resolvedById?`, `resolutionNote?`, `resolvedAt?` |
| Conversation / ChatMessage | conversation `id`, `clientId`, `staffId`, `lastMessageAt`; message `id`, `conversationId`, `senderId?`, `senderType`, `body` |
| TaskJob | background job storage (`TASKS_BROKER=prisma`) |

Fields added beyond the original spec, because a relation needs them: `ActivityReservation.activityId`,
`Question.formId` / `label` / `position`, `Folder.formId`.

Deletion rules:

- Deleting a reservation frees its room; when a client has no reservations left, the client is deleted
  together with their guest account, activity bookings, room service requests and conversations.
- A branch can't be deleted while it has rooms, reservations or restaurants (attractions are deleted
  with it). An activity can't be deleted while it has bookings, a restaurant while it has orders
  (its menu items are deleted with it), and a form once it has submissions.

---

## API

Base path `/api`. `GET /api/health` → `{ success: true, status: "ok" }`.

### Authentication and users

- The access token (short lived) is sent as `Authorization: Bearer <token>`.
- The refresh token (long lived) is stored hashed, rotated on every refresh and revoked on logout.
  Reusing a revoked refresh token revokes all of that user's sessions.

| Method | Path | Access | Notes |
| ------ | ---- | ------ | ----- |
| POST | `/api/auth/login` | public | `{ email, password }` → `{ user, accessToken, refreshToken }` |
| POST | `/api/auth/refresh` | public | `{ refreshToken }` → new token pair |
| POST | `/api/auth/logout` | public | `{ refreshToken }` → revokes the token |
| GET | `/api/auth/me` | authenticated | current user |
| POST | `/api/users/register` | public (role assignment: ADMIN) | `{ name, email, password, role? }`; `role` is a staff role (`CLIENT` accounts only come from invitations) |
| GET | `/api/users/:id` | ADMIN | |
| PATCH | `/api/users/:id/activate` | ADMIN | |
| PATCH | `/api/users/:id/deactivate` | ADMIN | revokes their sessions |

Passwords: 8-128 characters with at least one letter and one number.

### Guest accounts (temporary client login)

Guests get a login for the duration of a reservation:

1. A staff member calls `POST /api/client-access/invitations` with `{ reservationId }`.
2. The client receives an email with a 6-digit one-time code and a link to the guest portal:
   `CLIENT_ACTIVATION_URL?invite=<inviteId>&otp=<code>`.
3. The portal page asks for a password and calls `POST /api/client-access/activate` with
   `{ inviteId, otp, password }`. A `CLIENT` user is created (or its password reset) and the response
   contains `{ user, accessToken, refreshToken }`. After that the client logs in with
   `POST /api/auth/login` using their email and this password.
4. The account expires at the reservation's `dateTo`. From that moment it can't log in, refresh or use
   its tokens. It is deleted by the `clientAccount.expire` task (scheduled for that time), with a
   `clientAccount.purgeExpired` sweep every 15 minutes as a safety net. Open sockets are closed.

| Method | Path | Access | Notes |
| ------ | ---- | ------ | ----- |
| POST | `/api/client-access/invitations` | staff | `{ reservationId }` → 201 `{ inviteId, reservationId, clientId, email, expiresAt }` |
| POST | `/api/client-access/activate` | public | `{ inviteId, otp, password }` → 201 `{ user, accessToken, refreshToken }` |

Rules:

- The code is stored only as a bcrypt hash, works once, and expires after `CLIENT_INVITE_TTL_HOURS`
  or at the end of the stay, whichever comes first. A new invitation for the same reservation cancels
  the previous one.
- A wrong code returns 400 with `details.attemptsLeft`; after `CLIENT_INVITE_MAX_ATTEMPTS` wrong codes
  the invitation is locked (403).
- Invitations are refused for reservations that already ended (400) and when the client's email
  belongs to a staff account (409). If the email can't be sent the call returns 502; send a new one.
- Activating again resets the password, ends the account's other sessions and keeps the later expiry.
- Updating a client's name/email also updates their account.

### Management portal

Staff only.

| Method | Path | Access | Notes |
| ------ | ---- | ------ | ----- |
| GET | `/api/branches` | staff | `?search=` |
| GET | `/api/branches/:id` | staff | includes rooms and counts |
| POST | `/api/branches` | ADMIN, MANAGER | `{ name, location }` |
| PATCH | `/api/branches/:id` | ADMIN, MANAGER | |
| DELETE | `/api/branches/:id` | ADMIN, MANAGER | only without rooms, reservations or restaurants |
| GET | `/api/rooms` | staff | `?branchId=&type=&available=true\|false` |
| GET | `/api/rooms/:id` | staff | |
| POST | `/api/rooms` | ADMIN, MANAGER | `{ roomNumber, branchId, type, price, reservationId? }` |
| PATCH | `/api/rooms/:id` | staff | `reservationId` can be set, or `null` to free the room |
| DELETE | `/api/rooms/:id` | ADMIN, MANAGER | |
| GET | `/api/reservations` | staff | `?branchId=&clientId=` |
| GET | `/api/reservations/:id` | staff | |
| POST | `/api/reservations` | staff | see below |
| PATCH | `/api/reservations/:id` | staff | `roomId: null` unassigns the room, `discount: null` removes the discount |
| DELETE | `/api/reservations/:id` | staff | frees the room; deletes the client if it was their last reservation |
| GET | `/api/clients` | staff | `?search=` (name, email, phone) |
| GET | `/api/clients/:id` | staff | includes reservations |
| PATCH | `/api/clients/:id` | staff | `{ name?, phone?, email? }` |

Rules:

- **Creating a reservation:** send either `clientId` (existing client) or `client: { name, phone, email }`,
  which creates a new client (409 if the email/phone is already used). The room is optional (`roomId`
  or `roomNumber`); `branchId` may be omitted when a room is given. The room must belong to the
  reservation's branch and must not already hold a reservation.

  ```json
  {
    "dateFrom": "2026-12-10",
    "dateTo": "2026-12-12",
    "discount": 10,
    "roomNumber": "101",
    "client": { "name": "Ali", "phone": "+20 1012345678", "email": "ali@example.com" }
  }
  ```

- **Clients** are only read and updated directly; they are created and deleted through reservations.
- **Rooms** can be updated to set `reservationId` (same branch, not held by another room) or `null`.

### Activities

Staff only.

| Method | Path | Access | Notes |
| ------ | ---- | ------ | ----- |
| GET | `/api/activities` | staff | `?search=` (name, description) |
| GET | `/api/activities/:id` | staff | includes `_count.reservations` |
| POST | `/api/activities` | ADMIN, MANAGER | `{ name, description, price }` (price per person) |
| PATCH | `/api/activities/:id` | ADMIN, MANAGER | |
| DELETE | `/api/activities/:id` | ADMIN, MANAGER | 409 while it has bookings |
| GET | `/api/activity-reservations` | staff | `?activityId=&clientId=&from=&to=` |
| GET | `/api/activity-reservations/:id` | staff | includes client and activity |
| POST | `/api/activity-reservations` | staff | `{ activityId, clientId, date, totalPersons, price?, discount? }` |
| PATCH | `/api/activity-reservations/:id` | staff | `discount: null` removes the discount |
| DELETE | `/api/activity-reservations/:id` | staff | |

When `price` is omitted it is computed as activity price × `totalPersons` (rounded to cents). On
update it is recomputed when the activity or `totalPersons` changes and no `price` is sent.

### Attractions

| Method | Path | Access | Notes |
| ------ | ---- | ------ | ----- |
| GET | `/api/attractions` | authenticated (guests included) | `?branchId=&search=` (name, description, location) |
| GET | `/api/attractions/:id` | authenticated | includes the branch |
| POST | `/api/attractions` | ADMIN, MANAGER | `{ name, description, location, distance, branchId }` |
| PATCH | `/api/attractions/:id` | ADMIN, MANAGER | |
| DELETE | `/api/attractions/:id` | ADMIN, MANAGER | |

### Restaurants

| Method | Path | Access | Notes |
| ------ | ---- | ------ | ----- |
| GET | `/api/restaurants` | authenticated (guests included) | `?branchId=&search=` |
| GET | `/api/restaurants/:id` | authenticated | includes the menu (items) |
| POST | `/api/restaurants` | ADMIN, MANAGER | `{ name, branchId }` |
| PATCH | `/api/restaurants/:id` | ADMIN, MANAGER | |
| DELETE | `/api/restaurants/:id` | ADMIN, MANAGER | 409 if it has orders; its items are deleted with it |
| GET | `/api/menu-items` | authenticated | `?restaurantId=&search=` |
| GET | `/api/menu-items/:id` | authenticated | |
| POST | `/api/menu-items` | ADMIN, MANAGER | `{ name, description, price, restaurantId }` |
| PATCH | `/api/menu-items/:id` | ADMIN, MANAGER | |
| DELETE | `/api/menu-items/:id` | ADMIN, MANAGER | |
| GET | `/api/orders` | staff | `?restaurantId=&from=&to=` |
| GET | `/api/orders/:id` | staff | |
| POST | `/api/orders` | staff | `{ restaurantId, items: [itemId, ...], totalPrice?, date? }` |
| PATCH | `/api/orders/:id` | staff | |
| DELETE | `/api/orders/:id` | staff | |

Rules:

- `items` lists item ids; repeat an id to order it more than once. Every item must be on the order's
  restaurant menu (400 with `details.items` listing the invalid ids).
- `totalPrice` defaults to the sum of the item prices; on update it is recomputed when `items` or
  `restaurantId` change and no `totalPrice` is sent. `date` defaults to now.
- Order responses include `itemDetails` (`{ id, name, price, restaurantId }` per entry in `items`);
  an item deleted since shows as `null` (the order keeps its id and total).

### Dynamic forms

A form has questions. Each time a form is answered, a **folder** is created for a **target** (any id,
e.g. a reservation id) holding one **answer** per question. Loading the folders of a target
(`?targetId=`) gives every form answered about it.

| Method | Path | Access | Notes |
| ------ | ---- | ------ | ----- |
| GET | `/api/forms` | staff | `?search=` (name) |
| GET | `/api/forms/:id` | staff | includes ordered questions |
| POST | `/api/forms` | ADMIN, MANAGER | `{ name, questions: [{ label, type, options? }] }` |
| PATCH | `/api/forms/:id` | ADMIN, MANAGER | `{ name?, questions? }`; `questions` replaces all of them |
| DELETE | `/api/forms/:id` | ADMIN, MANAGER | 409 once it has submissions |
| POST | `/api/forms/:id/submissions` | staff | `{ targetId, answers: [{ questionId, value }] }` → the folder with its answers |
| GET | `/api/form-submissions` | staff | `?targetId=&formId=` |
| GET | `/api/form-submissions/:id` | staff | |
| DELETE | `/api/form-submissions/:id` | ADMIN, MANAGER | deletes the folder and its answers |

Rules:

- Question types: `text`, `number`, `select`, `multiple_choices`. `select` and `multiple_choices`
  need at least one option (unique strings); `text` and `number` can't have options.
- Answer values: `text` → string, `number` → number, `select` → option index (0-based),
  `multiple_choices` → non-empty array of unique option indexes. `null` (or leaving the question out)
  means unanswered; every question still gets an answer row.
- Unknown or repeated `questionId`s are rejected (400 with `details` per answer).
- Once a form has submissions its questions can't change and it can't be deleted (409), because
  answers refer to questions and option indexes. Renaming is always allowed.

### Guest forms (PR, staff review, branch review)

Three forms on the dynamic form tables, filled in by guests. Their definitions (with **stub
questions** covering every type) are in `src/config/clientForms.js`; they are created by
`npm run db:seed` and, if missing, on first use.

| Key | Form name |
| --- | --------- |
| `pr` | PR form |
| `staff-review` | Staff review form |
| `branch-review` | Branch review form |

| Method | Path | Access | Notes |
| ------ | ---- | ------ | ----- |
| GET | `/api/client-forms` | staff, CLIENT | `{ forms }`; guests also get their `reservations` (possible targets) and `submissions` |
| POST | `/api/client-forms/:key/submissions` | CLIENT | `{ reservationId?, answers: [{ questionId, value }] }` → the folder |

Rules:

- The folder's `targetId` is the guest's reservation: `reservationId` (must be theirs, 404 otherwise),
  else their stay in progress, else their most recent reservation.
- Each form can be submitted once per reservation (409).
- Staff see everything a guest filled in with `GET /api/form-submissions?targetId=<reservationId>`.
- These forms can't be renamed or deleted (409). Admins can replace the stub questions
  (`PATCH /api/forms/:id` `{ questions }`) as long as the form has no submissions yet.

### Room service

1. A guest requests room service: socket `room_service:request` `{ message }` or
   `POST /api/room-service`. It is saved against their stay in progress (and its room); 400 if none.
2. Every connected staff member receives `room_service:requested`.
3. A staff member resolves it: socket `room_service:resolve` `{ requestId, note? }` or
   `PATCH /api/room-service/:id/resolve` `{ note? }`. The guest (and other staff) receive
   `room_service:resolved`. Resolving twice returns 409.

| Method | Path | Access | Notes |
| ------ | ---- | ------ | ----- |
| POST | `/api/room-service` | CLIENT | `{ message }` |
| GET | `/api/room-service` | staff, CLIENT | `?status=PENDING\|RESOLVED&clientId=`; guests only see their own |
| PATCH | `/api/room-service/:id/resolve` | staff | `{ note? }` |

Notification payload: `{ id, status, message, client: { id, name }, room: { id, roomNumber } | null,
branch: { id, name } | null, resolvedBy, resolutionNote, resolvedAt, createdAt }`. Requests are stored,
so staff who connect later load pending ones with `GET /api/room-service?status=PENDING`.

### Chat (staff ↔ guests)

| Method | Path | Access | Notes |
| ------ | ---- | ------ | ----- |
| POST | `/api/chats` | staff | `{ clientIds: [...], message? }` → one conversation per client |
| GET | `/api/chats` | staff, CLIENT | own conversations, most recent activity first, with the last message |
| GET | `/api/chats/:id/messages` | participants | newest first, paginated |
| POST | `/api/chats/:id/messages` | participants | `{ body }` |

- Only staff start conversations, with one or more selected clients. The conversation for a staff
  member + client is reused if it exists; `message` is sent as the opening message. Each client needs
  an active guest account (400 otherwise) and receives `chat:started`.
- Both participants send messages over the socket (`chat:send` `{ conversationId, body }`) or REST,
  and both (all their tabs) receive `chat:message`
  `{ id, conversationId, senderType: STAFF|CLIENT, sender, body, createdAt }`.
- A conversation is visible only to its two participants (404 for anyone else, other staff included).
- Messages are kept when a guest account expires (their `sender` becomes `null`).

### Buffet open alert

| Method | Path | Access | Notes |
| ------ | ---- | ------ | ----- |
| POST | `/api/announcements/buffet-open` | staff | `{ branchId?, message? }` |

Also available as socket `buffet:announce` with the same optional payload. Guests receive
`buffet:open` `{ message, branch: { id, name } | null, announcedBy: { id, name }, at }`:

- Without `branchId`, every connected guest; with `branchId`, only guests whose stay is in progress
  at that branch (404 for an unknown branch). Default message: "The buffet is now open. Enjoy your meal!".
- The response adds `audience` (`all` / `branch`) and `recipients` (guest accounts targeted for a
  branch, `null` for all).
- Alerts are not stored: guests who are offline at that moment don't receive them.

---

## Real-time (WebSocket)

Socket.IO runs on the same port as the API (path `SOCKET_PATH`, default `/socket.io`). Staff and guest
accounts connect with their access token:

```js
const socket = io('http://localhost:3000', { auth: { token: accessToken } });
socket.on('system:ready', (info) => {});
socket.emit('room_service:request', { message: 'Two towels please' }, (ack) => {
  // ack: { success: true, data } or { success: false, message, details? }
});
```

| Event | Direction | Payload |
| ----- | --------- | ------- |
| `room_service:request` | guest → server | `{ message }` |
| `room_service:requested` | server → staff | room service notification |
| `room_service:resolve` | staff → server | `{ requestId, note? }` |
| `room_service:resolved` | server → guest + staff | room service notification |
| `chat:send` | participant → server | `{ conversationId, body }` |
| `chat:started` | server → guest | conversation |
| `chat:message` | server → both participants | message |
| `buffet:announce` | staff → server | `{ branchId?, message? }` (optional) |
| `buffet:open` | server → guests | buffet notification |

Sockets are disconnected when the access token expires (`system:session_expired`) or the guest
account expires; reconnect with a refreshed token. System events, rooms and the emitter API:
[src/sockets/README.md](src/sockets/README.md).

---

## Background tasks

`src/tasks` is a small Celery-style queue (tasks, worker, cron/interval scheduler) started with the
server. Set `TASKS_BROKER=prisma` so jobs are stored in the database and reloaded after a restart.

| Task | When |
| ---- | ---- |
| `clientAccount.expire` | at a guest account's expiry (reservation end) |
| `clientAccount.purgeExpired` | every 15 minutes and on startup |

Details: [src/tasks/README.md](src/tasks/README.md).

---

## Email

`src/mail` sends email with nodemailer. Outside production it only logs messages
(`MAIL_TRANSPORT=console`); in production it uses SMTP (`SMTP_*`). Templates: `basic`,
`client-invite` (guest invitation). Details: [src/mail/README.md](src/mail/README.md).

---

## Versions

- **V 0.0**: project setup, Prisma, JWT auth with roles, validation, management portal (branches,
  rooms, reservations, clients).
- **V 1.0.0**: temporary guest login via emailed OTP, activities and activity reservations, dynamic
  forms, live room service, staff ↔ guest chat, buffet alerts, attractions, guest forms (PR / staff
  review / branch review), restaurants, menu items and orders.
