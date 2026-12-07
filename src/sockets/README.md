# WebSocket layer (`src/sockets/`)

The base for real-time features: live notifications and chat. It is built on
[Socket.IO](https://socket.io) v4.

> **Status: in use.** `src/server.js` attaches it to the HTTP server. Features:
> room service (`room_service:*`), chat (`chat:*`), buffet alerts (`buffet:*`). See [Enabling it](#enabling-it).
>
> **Keep this file up to date.** Every change to the WebSocket layer (new events,
> handlers, rooms, wiring into services, config) must be recorded here, including
> an entry in the [Changelog](#changelog).

---

## Contents

- [Folder structure](#folder-structure)
- [Connection lifecycle](#connection-lifecycle)
- [Authentication](#authentication)
- [Rooms](#rooms)
- [Events](#events)
- [Writing event handlers](#writing-event-handlers)
- [Pushing events from services (emitter)](#pushing-events-from-services-emitter)
- [Configuration](#configuration)
- [Enabling it](#enabling-it)
- [Client usage](#client-usage)
- [Design decisions](#design-decisions)
- [Known limitations / future work](#known-limitations--future-work)
- [Changelog](#changelog)

---

## Folder structure

```
src/sockets/
  index.js              entry point: initSocket, getIO, closeSocket (+ re-exports)
  config.js             path / CORS settings read from environment variables
  auth.js               JWT handshake authentication + disconnect on token expiry
  rooms.js              room name helpers (user:<id>, role:<ROLE>)
  events.js             event name constants
  handler.js            on() helper: role check, zod validation, ack/error handling
  emitter.js            server-side API for pushing events (toUser, toRole, ...)
  handlers/
    index.js            list of feature handler modules, registered per connection
    system.handler.js   system:ping health check
    roomService.handler.js  room_service:request / room_service:resolve
    chat.handler.js     chat:send
    announcement.handler.js  buffet:announce
  README.md             this file
```

`index.js` exports:

| Export | Description |
| ------ | ----------- |
| `initSocket(httpServer)` | Creates the Socket.IO server on the given HTTP server and returns it. Calling it again returns the same instance. |
| `getIO()` | Returns the Socket.IO server. Throws if `initSocket` has not run. |
| `closeSocket()` | Disconnects all clients, closes Socket.IO **and the underlying HTTP server**, and detaches the emitter. Returns a Promise. |
| `emitter` | See [emitter](#pushing-events-from-services-emitter). |
| `rooms`, `events` | The name helpers and constants below. |

---

## Connection lifecycle

1. The client connects with an access token (see [Authentication](#authentication)).
2. `authenticateSocket` (handshake middleware) checks the token and loads the user.
   If this fails, the connection is refused and the client gets `connect_error`.
3. When the connection is accepted:
   - the socket joins `user:<userId>` and `role:<ROLE>`;
   - a timer is set to disconnect the socket when the access token expires;
   - every handler module in `handlers/` registers its events;
   - the server emits `system:ready` with `{ socketId, user: { id, name, role } }`.
4. The connection stays open until the client leaves, the token expires,
   `emitter.disconnectUser()` is called, or the server shuts down.

---

## Authentication

Implemented in [auth.js](auth.js).

- The token is the same **JWT access token** the REST API uses. It can be sent:
  - in `io(url, { auth: { token } })` (preferred; works in browsers), with or
    without the `Bearer ` prefix, or
  - as an `Authorization: Bearer <token>` header (non-browser clients only,
    because browsers cannot set headers on WebSocket requests).
- The rules match the HTTP `authenticate` middleware: the token must be valid and
  of type `access`, the user must exist and be active, and a temporary `CLIENT`
  account must not be past its `expiresAt` (shared `assertAccountUsable` check).
- The user is stored in `socket.data.user` (public fields, no password) and the
  token expiry in `socket.data.tokenExp`.
- If the handshake fails, `connect_error` carries `err.message` and
  `err.data.statusCode` (401 or 403).
- **Session expiry:** when the access token expires, the server emits
  `system:session_expired` and disconnects the socket. The client should refresh
  its token over REST (`POST /api/auth/refresh`) and reconnect.

---

## Rooms

Defined in [rooms.js](rooms.js). Always build room names with these helpers,
never with hard-coded strings.

| Helper | Room | Joined |
| ------ | ---- | ------ |
| `rooms.user(userId)` | `user:<userId>` | automatically on connect; holds all of a user's tabs and devices |
| `rooms.role(role)` | `role:<ROLE>` | automatically on connect (`ADMIN`, `MANAGER`, `STAFF`, `CLIENT`) |

Future features add their rooms here (for example `branch(id)` for branch-wide
notifications or `chat(id)` for conversations).

---

## Events

Defined in [events.js](events.js). Names use the `<domain>:<action>` format.

| Constant | Name | Direction | Payload |
| -------- | ---- | --------- | ------- |
| `PING` | `system:ping` | client → server | none; ack `{ success, data: { pong, serverTime } }` |
| `READY` | `system:ready` | server → client | `{ socketId, user: { id, name, role } }` |
| `ERROR` | `system:error` | server → client | `{ event, success: false, message, details? }`, sent when a handler fails and the client gave no ack callback |
| `SESSION_EXPIRED` | `system:session_expired` | server → client | `{ message }`, sent just before disconnecting |
| `FORCE_DISCONNECT` | `system:force_disconnect` | server → client | `{ message }`, sent by `emitter.disconnectUser()` |
| `ROOM_SERVICE_REQUEST` | `room_service:request` | guest (`CLIENT`) → server | `{ message }`; ack: the request notification |
| `ROOM_SERVICE_REQUESTED` | `room_service:requested` | server → staff | room service notification (below) |
| `ROOM_SERVICE_RESOLVE` | `room_service:resolve` | staff → server | `{ requestId, note? }`; ack: the resolved notification |
| `ROOM_SERVICE_RESOLVED` | `room_service:resolved` | server → the guest + staff | room service notification |

| `CHAT_SEND` | `chat:send` | staff or guest → server | `{ conversationId, body }`; only the conversation's participants; ack: the message |
| `CHAT_STARTED` | `chat:started` | server → guest | the conversation a staff member just started with them |
| `CHAT_MESSAGE` | `chat:message` | server → both participants | `{ id, conversationId, senderType, sender, body, createdAt }` |

| `BUFFET_ANNOUNCE` | `buffet:announce` | staff → server | `{ branchId?, message? }` (payload optional); ack: `{ ...notification, audience, recipients }` |
| `BUFFET_OPEN` | `buffet:open` | server → guests | `{ message, branch, announcedBy, at }`; all guests (`role:CLIENT`) or, with `branchId`, the `user:` rooms of guests staying at that branch |

Conversations are started over REST (`POST /api/chats`); logic in
`src/services/chat.service.js`.

Room service notification: `{ id, status, message, client: { id, name }, room, branch, resolvedBy,
resolutionNote, resolvedAt, createdAt }`. The logic lives in `src/services/roomService.service.js`,
which the REST endpoints (`/api/room-service`) use too.

---

## Writing event handlers

Use the `on()` helper from [handler.js](handler.js) instead of `socket.on`. It
gives socket events the same guarantees as the HTTP layer:

```js
// handlers/chat.handler.js (example)
const { z } = require('zod');
const { on } = require('../handler');

const sendSchema = z.object({ conversationId: z.string().uuid(), text: z.string().min(1) });

module.exports = (socket, io) => {
  on(socket, 'chat:send', { schema: sendSchema, roles: ['ADMIN', 'MANAGER'] }, async (payload, socket) => {
    // business logic goes in a service; the handler just calls it
    return chatService.send(socket.data.user, payload); // becomes the ack data
  });
};
```

Then add the module to the list in [handlers/index.js](handlers/index.js).

What `on(socket, event, options?, handler)` does:

- **Role check:** with `roles` set, other users get a 403 error.
- **Validation:** with `schema` (zod) set, the first argument is parsed with it.
  If parsing fails, the error has `message: 'Validation failed'` and
  `details: [{ path, message }]`.
- **Ack:** if the client passes a callback, it receives `{ success: true, data }`
  (the handler's return value, or `null`) or `{ success: false, message, details? }`.
- **No ack:** errors are emitted to the client as `system:error`.
- **Errors:** `AppError` keeps its status code and message. Unexpected errors are
  logged and their message is hidden in production, the same as the HTTP error handler.

---

## Pushing events from services (emitter)

[emitter.js](emitter.js) is the only way the rest of the app should send events.
Services must not import `socket.io` or call `getIO()` directly.

A service that a socket handler imports must require `../sockets/emitter` (and
`../sockets/events`) directly instead of `../sockets`, to avoid a circular import.

```js
const { emitter } = require('../sockets');

emitter.toUser(userId, 'notification:new', notification);
emitter.toRole('MANAGER', 'reservation:created', reservation);
```

| Method | Description |
| ------ | ----------- |
| `toUser(userId, event, payload)` | Sends to all of a user's sockets |
| `toRole(role, event, payload)` | Sends to every connected user with that role |
| `toRoles(roles, event, payload)` | Sends to every connected user with any of the roles (once per socket) |
| `toStaff(event, payload)` | Sends to every connected `ADMIN`, `MANAGER` and `STAFF` user |
| `toRoom(room, event, payload)` | Sends to any room or array of rooms (use `rooms.*` for the names) |
| `broadcast(event, payload)` | Sends to every connected socket |
| `disconnectUser(userId, reason?)` | Emits `system:force_disconnect`, then closes all of the user's sockets |
| `isUserOnline(userId)` | `Promise<boolean>` |
| `isReady()` | Whether the socket server is running |

Every method is a **safe no-op** (it returns `false`) until `initSocket` has run,
so services can call it in scripts and tests that don't start the server.

---

## Configuration

Read in [config.js](config.js):

| Variable | Default | Description |
| -------- | ------- | ----------- |
| `SOCKET_PATH` | `/socket.io` | URL path for Socket.IO requests |
| `SOCKET_CORS_ORIGIN` | `*` | Comma-separated list of allowed origins, or `*` for any |

The JWT secret comes from the shared `src/config/env.js` through `src/utils/jwt.js`.

---

## Enabling it

Done in `src/server.js`: Express and Socket.IO share an explicit `http` server
(same port):

```js
const http = require('http');
const { initSocket, closeSocket } = require('./sockets');

const server = http.createServer(app);
initSocket(server);
server.listen(env.port, () => { /* ... */ });

const shutdown = async (signal) => {
  await closeSocket();        // also closes the HTTP server
  await prisma.$disconnect();
  process.exit(0);
};
```

`SOCKET_PATH` / `SOCKET_CORS_ORIGIN` are in `.env.example`, and the root README
documents the socket features.

---

## Client usage

```js
import { io } from 'socket.io-client';

const socket = io('http://localhost:3000', { auth: { token: accessToken } });

socket.on('connect_error', (err) => console.log(err.message, err.data?.statusCode));
socket.on('system:ready', ({ user }) => console.log('connected as', user.name));
socket.on('system:session_expired', async () => {
  socket.auth.token = await refreshAccessToken(); // POST /api/auth/refresh
  socket.connect();
});

const res = await socket.emitWithAck('system:ping'); // { success: true, data: { pong: true, ... } }
```

---

## Design decisions

- **Socket.IO instead of raw `ws`.** Notifications and chat need rooms,
  acknowledgements, automatic client reconnection and a fallback when WebSockets
  are blocked. Socket.IO provides all of these. With `ws` we would have to build
  them ourselves.
- **Self-contained and unused for now.** The layer was added as a base only. It
  doesn't change any existing file (it has its own `config.js` and its own copy of
  the token→user check) and nothing calls it. Each feature that needs it will wire
  it in when it's built.
- **Same auth as REST.** Sockets reuse the JWT access token and the same checks
  (valid token, existing and active user), so there is only one way to log in.
  The token goes in the handshake `auth` field because browsers can't send custom
  headers on WebSocket requests.
- **Connections end when the token expires.** Without this, a socket opened with a
  15-minute token could stay open for days, even after the user was deactivated or
  their role changed. Reconnecting with a refreshed token re-runs every check.
- **Rooms per user and per role, joined automatically.** Most notifications target
  "this user" or "all managers". The user room also covers several tabs and devices
  at once, so there's no socket-id bookkeeping.
- **The `on()` helper mirrors the HTTP layer.** Role check, zod validation and one
  error/ack format (`{ success, data | message, details }`) match the REST
  responses and the `authorize`/`validate` middlewares. Handlers stay thin and put
  their logic in services, as controllers do.
- **The emitter sits between services and Socket.IO.** Services depend on a small
  API instead of the Socket.IO server. It is a no-op before init, so there are no
  import-order or circular-dependency problems, and code that sends events still
  works when the server isn't running (seeds, scripts, tests).
- **Names in one place.** Constants in `rooms.js` and `events.js` keep the joining,
  emitting and client code from drifting apart.

---

## Known limitations / future work

- **Single process only.** Rooms live in memory. To run more than one instance,
  add a Socket.IO adapter (for example `@socket.io/redis-adapter`) in `initSocket`.
  The emitter API stays the same.
- **No re-check during a connection.** Deactivation or a role change made while a
  socket is open only takes effect when the token expires, unless the code that
  makes the change calls `emitter.disconnectUser()`.
- **No rate limiting** on incoming events yet. Add it before opening chat to clients.
- **Missed events are lost.** Socket.IO doesn't store events for offline users.
  Notifications that must arrive should be saved in the database and sent again
  (or fetched over REST) when the user reconnects.

---

## Changelog

Add an entry for every change to the WebSocket layer (newest first).

### 2026-12-08: Buffet alerts
- Added `buffet:announce` (staff → server) and `buffet:open` (server → guests)
  with `handlers/announcement.handler.js`. Branch-scoped alerts target the
  guests staying at the branch, looked up when the alert is sent.

### 2026-12-08: Chat
- Added `chat:send` (client → server), `chat:started` and `chat:message`
  (server → client) with `handlers/chat.handler.js`; messages go to both
  participants' `user:` rooms.

### 2026-12-08: Room service (wired into the app)
- `src/server.js` now creates an explicit HTTP server shared by Express and
  Socket.IO, calls `initSocket`, and `closeSocket()` on shutdown.
- Added `room_service:request` / `room_service:resolve` (client → server) and
  `room_service:requested` / `room_service:resolved` (server → client) with
  `handlers/roomService.handler.js`.
- Emitter: `toRoom` accepts an array of rooms; added `toRoles` and `toStaff`.
- Services that socket handlers import must require `sockets/emitter` and
  `sockets/events` directly (not `src/sockets`) to avoid a circular import.

### 2026-12-08: Expired accounts
- The handshake uses the shared `assertAccountUsable` check
  (`src/utils/account.js`): temporary `CLIENT` accounts past their `expiresAt`
  are refused (403), like deactivated ones.
- Guest accounts (`CLIENT` role) can connect and join `role:CLIENT`.

### 2026-12-08: Base architecture
- Added Socket.IO v4 (`socket.io` dependency).
- Added `initSocket` / `getIO` / `closeSocket`, JWT handshake auth, disconnect on
  token expiry, automatic `user:` / `role:` rooms, the `on()` handler helper, the
  emitter, and the `system:*` events (`ping`, `ready`, `error`,
  `session_expired`, `force_disconnect`).
- Not wired into `src/server.js` or any service yet.
