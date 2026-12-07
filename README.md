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
  mail/          email layer (nodemailer) – see src/mail/README.md
  sockets/       WebSocket layer (Socket.IO) – see src/sockets/README.md
  tasks/         background tasks + scheduler – see src/tasks/README.md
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
- Roles: `ADMIN`, `MANAGER`, `STAFF` (hotel staff) and `CLIENT` (temporary guest accounts, see
  [Guest accounts](#guest-accounts-temporary-client-login)). Create the first admin with `npm run db:seed`
  (see `SEED_ADMIN_*` in `.env`).
- An account can't log in, refresh or use its token when it is deactivated or past its `expiresAt`.

| Method | Path | Access | Description |
| ------ | ---- | ------ | ----------- |
| POST | `/api/auth/login` | public | `{ email, password }` → user + tokens |
| POST | `/api/auth/refresh` | public | `{ refreshToken }` → new token pair |
| POST | `/api/auth/logout` | public | `{ refreshToken }` → revokes the token |
| GET | `/api/auth/me` | authenticated | current user |
| POST | `/api/users/register` | public (role assignment: ADMIN) | `{ name, email, password, role? }`; `role` is a staff role (`CLIENT` accounts come from invitations) |
| GET | `/api/users/:id` | ADMIN | get a user |
| PATCH | `/api/users/:id/activate` | ADMIN | activate a user |
| PATCH | `/api/users/:id/deactivate` | ADMIN | deactivate a user (revokes their sessions) |

## Validation

Requests are validated with [zod](https://zod.dev) through the `validate({ body, params, query })`
middleware (`src/middlewares/validate.js`); schemas live in `src/validators/`. Invalid requests get:

```json
{ "success": false, "message": "Validation failed", "details": [{ "location": "body", "path": "email", "message": "..." }] }
```

## Guest accounts (temporary client login)

Guests (clients) can get a temporary login for the duration of a reservation:

1. A staff member calls `POST /api/client-access/invitations` with `{ reservationId }`.
2. The client receives an email (template `client-invite`) with a 6-digit one-time code and a link to
   the guest portal: `CLIENT_ACTIVATION_URL?invite=<inviteId>&otp=<code>`.
3. The portal page asks for a password and calls `POST /api/client-access/activate` with
   `{ inviteId, otp, password }`. A `CLIENT` user is created (or its password reset) and the response
   contains `{ user, accessToken, refreshToken }`. From then on the client logs in with
   `POST /api/auth/login` using their email and this password.
4. The account expires at the reservation's `dateTo`: from that moment it can't log in, refresh or use
   its tokens, and it is deleted by the `clientAccount.expire` background task (scheduled at that time)
   with an every-15-minutes `clientAccount.purgeExpired` sweep as a safety net. Open sockets are closed.

| Method | Path | Access | Notes |
| ------ | ---- | ------ | ----- |
| POST | `/api/client-access/invitations` | staff | `{ reservationId }`; emails the code; 201 `{ inviteId, reservationId, clientId, email, expiresAt }` |
| POST | `/api/client-access/activate` | public | `{ inviteId, otp, password }`; 201 `{ user, accessToken, refreshToken }` |

Rules:

- The code is stored only as a bcrypt hash, works once, and expires after `CLIENT_INVITE_TTL_HOURS`
  (default 48) or at the end of the stay, whichever is first. Sending a new invitation for the same
  reservation cancels the previous one.
- After `CLIENT_INVITE_MAX_ATTEMPTS` (default 5) wrong codes the invitation is locked (403); a wrong
  code returns 400 with `details.attemptsLeft`.
- Invitations are refused for reservations that already ended (400) and when the client's email
  belongs to a staff account (409).
- Activating again (new invitation) resets the password, ends the account's other sessions and keeps
  the later of the two expiry dates.
- Updating a client's name/email also updates their account; deleting the client (last reservation
  removed) deletes the account.
- `CLIENT` accounts can't use the management portal endpoints (403).

## Management portal

All portal endpoints require authentication with a **staff** role (`ADMIN`, `MANAGER`, `STAFF`);
"any role" below means any staff role. List endpoints accept `page` and `limit` (max 100)
and respond with `{ success, data, meta: { page, limit, total, totalPages } }`.

### Data model

| Entity | Fields |
| ------ | ------ |
| Branch | `id`, `name`, `location`, has many rooms, reservations and attractions |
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

## Activities

Bookable activities (diving, tours, spa, ...) and their bookings by clients. Staff only.

| Entity | Fields |
| ------ | ------ |
| Activity | `id`, `name`, `description`, `price` (decimal **string** per person, e.g. `"150.00"`; numbers are accepted and converted) |
| ActivityReservation | `id`, `date`, `clientId`, `activityId`, `totalPersons` (≥ 1), `price` (number, total before discount), `discount` (1-100 %, optional) |

`activityId` was added to the activity reservation (not in the original spec) so a booking knows which
activity it is for.

| Method | Path | Access | Notes |
| ------ | ---- | ------ | ----- |
| GET | `/api/activities` | any role | `?search=` (name, description) |
| GET | `/api/activities/:id` | any role | includes `_count.reservations` |
| POST | `/api/activities` | ADMIN, MANAGER | `{ name, description, price }` |
| PATCH | `/api/activities/:id` | ADMIN, MANAGER | |
| DELETE | `/api/activities/:id` | ADMIN, MANAGER | 409 while it has bookings |
| GET | `/api/activity-reservations` | any role | `?activityId=&clientId=&from=&to=` (date range) |
| GET | `/api/activity-reservations/:id` | any role | includes client and activity |
| POST | `/api/activity-reservations` | any role | `{ activityId, clientId, date, totalPersons, price?, discount? }` |
| PATCH | `/api/activity-reservations/:id` | any role | `discount: null` removes the discount |
| DELETE | `/api/activity-reservations/:id` | any role | |

Rules:

- When `price` is omitted it is computed as activity price × `totalPersons` (rounded to cents). On
  update it is recomputed when the activity or `totalPersons` changes and no `price` is sent.
- When a client is deleted (their last room reservation was removed) their activity bookings are
  deleted with them.

## Attractions

Places near a branch that guests may want to visit.

| Entity | Fields |
| ------ | ------ |
| Attraction | `id`, `name`, `description`, `location`, `distance` (free text, e.g. `"2 km"`), `branchId` |

| Method | Path | Access | Notes |
| ------ | ---- | ------ | ----- |
| GET | `/api/attractions` | any authenticated user (guests included) | `?branchId=&search=` (name, description, location) |
| GET | `/api/attractions/:id` | any authenticated user | includes the branch |
| POST | `/api/attractions` | ADMIN, MANAGER | `{ name, description, location, distance, branchId }` |
| PATCH | `/api/attractions/:id` | ADMIN, MANAGER | |
| DELETE | `/api/attractions/:id` | ADMIN, MANAGER | |

Attractions are deleted together with their branch, so they don't block deleting it.

## Dynamic forms

Forms are built from questions; each time a form is answered, a **folder** is created for a
**target** (any id, e.g. a reservation id) and holds one **answer** per question. Loading the folders
of a target (`?targetId=`) gives every form answered about it.

| Entity | Fields |
| ------ | ------ |
| Form | `id`, `name`, has many questions and folders |
| Question | `id`, `formId`, `label`, `type` (`text` / `number` / `select` / `multiple_choices`), `options` (string array or null), `position` |
| Folder | `id`, `formId`, `targetId`, `createdAt`, has many answers |
| Answer | `id`, `questionId`, `folderId`, `value` (JSON, nullable), `createdAt` |

Additions to the original spec, needed by its relations: `Question.formId` (a form has many
questions), `Question.label` (the question text), `Question.position` (order) and `Folder.formId`
(which form the folder answers). Options and values are stored as JSON columns.

| Method | Path | Access | Notes |
| ------ | ---- | ------ | ----- |
| GET | `/api/forms` | any staff role | `?search=` (name) |
| GET | `/api/forms/:id` | any staff role | includes ordered questions |
| POST | `/api/forms` | ADMIN, MANAGER | `{ name, questions: [{ label, type, options? }] }` |
| PATCH | `/api/forms/:id` | ADMIN, MANAGER | `{ name?, questions? }`; `questions` replaces all of them |
| DELETE | `/api/forms/:id` | ADMIN, MANAGER | 409 once the form has submissions |
| POST | `/api/forms/:id/submissions` | any staff role | `{ targetId, answers: [{ questionId, value }] }` → the folder with its answers |
| GET | `/api/form-submissions` | any staff role | `?targetId=&formId=` |
| GET | `/api/form-submissions/:id` | any staff role | |
| DELETE | `/api/form-submissions/:id` | ADMIN, MANAGER | deletes the folder and its answers |

Rules:

- `select` and `multiple_choices` questions need at least one option (unique strings); `text` and
  `number` questions can't have options.
- Answer values by question type: `text` → string, `number` → number, `select` → option index
  (0-based), `multiple_choices` → non-empty array of unique option indexes. `null` (or leaving the
  question out) means unanswered; every question still gets an answer row.
- Unknown or repeated `questionId`s are rejected (400 with `details` per answer).
- Once a form has submissions its questions can't be changed and it can't be deleted (409),
  because answers refer to questions and option indexes. Renaming is always allowed.

### Guest forms (PR, staff review, branch review)

Three forms built on the dynamic form tables and filled in by guests. Their definitions (with **stub
questions** covering every question type) are in `src/config/clientForms.js`; they are created by
`npm run db:seed` and, if missing, on first use.

| Key | Form name |
| --- | --------- |
| `pr` | PR form |
| `staff-review` | Staff review form |
| `branch-review` | Branch review form |

| Method | Path | Access | Notes |
| ------ | ---- | ------ | ----- |
| GET | `/api/client-forms` | staff, CLIENT | `{ forms }`; guests also get `reservations` (possible targets) and their `submissions` |
| POST | `/api/client-forms/:key/submissions` | CLIENT | `{ reservationId?, answers: [{ questionId, value }] }` → the folder |

Rules:

- The folder's `targetId` is the guest's reservation: `reservationId` (must be theirs, 404 otherwise),
  else their stay in progress, else their most recent reservation.
- Each form can be submitted once per reservation (409). Answers are validated like any form.
- Staff load everything a guest filled in for a reservation with
  `GET /api/form-submissions?targetId=<reservationId>`.
- These forms can't be renamed or deleted (409). Admins can replace the stub questions with real
  ones (`PATCH /api/forms/:id` `{ questions }`) as long as the form has no submissions yet.

## Real-time (WebSocket)

Socket.IO runs on the same port as the API (path `/socket.io`). Connect with the same JWT access token:
`io(URL, { auth: { token: accessToken } })`. Staff and guest (`CLIENT`) accounts can connect. Event
details, rooms and client usage: [src/sockets/README.md](src/sockets/README.md).

### Room service

1. A guest requests room service: socket `room_service:request` `{ message }` (or `POST /api/room-service`).
   The request is saved against their stay in progress (and its room); 400 if no stay is in progress.
2. Every connected staff member (`ADMIN`, `MANAGER`, `STAFF`) receives `room_service:requested`.
3. A staff member resolves it: socket `room_service:resolve` `{ requestId, note? }` (or
   `PATCH /api/room-service/:id/resolve` `{ note? }`). The guest receives `room_service:resolved`
   (other staff too, so their lists update). Resolving twice returns 409.

Notification payload: `{ id, status, message, client: { id, name }, room: { id, roomNumber } | null,
branch: { id, name } | null, resolvedBy, resolutionNote, resolvedAt, createdAt }`.

| Method | Path | Access | Notes |
| ------ | ---- | ------ | ----- |
| POST | `/api/room-service` | CLIENT | `{ message }` |
| GET | `/api/room-service` | staff, CLIENT | `?status=PENDING\|RESOLVED&clientId=`; guests only see their own |
| PATCH | `/api/room-service/:id/resolve` | staff | `{ note? }` |

Requests are kept in the database (`RoomServiceRequest`), so staff who connect later can load pending
ones with `GET /api/room-service?status=PENDING`.

### Chat (staff ↔ guests)

- A staff member starts a chat with **some clients**: `POST /api/chats` `{ clientIds: [...], message? }`
  creates one conversation per client (or reuses the existing one for that staff member + client) and,
  with `message`, sends it as the opening message. Each client must have an active guest account
  (400 otherwise). Each guest receives `chat:started` with the conversation.
- Only staff can start conversations; both participants can then send messages, over the socket
  (`chat:send` `{ conversationId, body }`, ack = the saved message) or REST. Both participants (all
  their tabs) receive `chat:message` `{ id, conversationId, senderType: STAFF|CLIENT, sender, body, createdAt }`.
- A conversation is visible only to its two participants (404 for anyone else, including other staff).
- Messages are kept when a guest account expires (their `sender` becomes `null`); deleting the client
  deletes their conversations.

| Method | Path | Access | Notes |
| ------ | ---- | ------ | ----- |
| POST | `/api/chats` | staff | `{ clientIds, message? }` → conversations |
| GET | `/api/chats` | staff, CLIENT | own conversations, most recent activity first, with the last message |
| GET | `/api/chats/:id/messages` | participants | newest first, paginated |
| POST | `/api/chats/:id/messages` | participants | `{ body }` |

### Buffet open alert

A staff member announces that the buffet is open and guests get a live `buffet:open` notification
`{ message, branch: { id, name } | null, announcedBy: { id, name }, at }`:

- REST `POST /api/announcements/buffet-open` `{ branchId?, message? }` (staff), or socket
  `buffet:announce` with the same optional payload (ack = the result).
- Without `branchId` every connected guest receives it; with `branchId` only guests whose stay is in
  progress at that branch (404 for an unknown branch). Default message: "The buffet is now open.
  Enjoy your meal!".
- Response: the notification plus `audience` (`all` / `branch`) and `recipients` (number of guest
  accounts targeted for a branch, `null` for all).
- Announcements are not stored: guests who are offline at that moment don't receive them.

## Configuration

See `.env.example`. Besides the database and JWT settings:

| Variable | Default | Description |
| -------- | ------- | ----------- |
| `CLIENT_ACTIVATION_URL` | `http://localhost:5173/activate` | guest portal page linked from the invitation email |
| `CLIENT_INVITE_TTL_HOURS` | `48` | how long an invitation code works (never past the stay) |
| `CLIENT_INVITE_MAX_ATTEMPTS` | `5` | wrong codes before an invitation is locked |
| `MAIL_*`, `SMTP_*` | | email settings, see [src/mail/README.md](src/mail/README.md) (emails are only logged outside production) |
| `SOCKET_PATH`, `SOCKET_CORS_ORIGIN` | | WebSocket settings, see [src/sockets/README.md](src/sockets/README.md) |
| `TASKS_*` | | background tasks, see [src/tasks/README.md](src/tasks/README.md); use `TASKS_BROKER=prisma` so scheduled jobs survive restarts |

## Background tasks

The server starts the background worker and scheduler on startup (`src/tasks`). Current tasks:

| Task | When |
| ---- | ---- |
| `clientAccount.expire` | at a guest account's expiry (reservation end) |
| `clientAccount.purgeExpired` | every 15 minutes and on startup |
