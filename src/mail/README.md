# Email layer (`src/mail/`)

The base for sending email (reservation confirmations, password resets, staff
notifications, ...), built on [nodemailer](https://nodemailer.com) v6.

> **Status: in use.** `src/services/clientAccess.service.js` sends the
> `client-invite` template (guest account invitations).
>
> **Keep this file up to date.** Every change to the email layer (new templates,
> config, transports, wiring into services) must be recorded here, including an
> entry in the [Changelog](#changelog).

---

## Contents

- [Folder structure](#folder-structure)
- [How sending works](#how-sending-works)
- [API](#api)
- [Transports (modes)](#transports-modes)
- [Configuration](#configuration)
- [Templates](#templates)
- [Writing a new template](#writing-a-new-template)
- [Errors](#errors)
- [Using it from a service](#using-it-from-a-service)
- [Design decisions](#design-decisions)
- [Known limitations / future work](#known-limitations--future-work)
- [Changelog](#changelog)

---

## Folder structure

```
src/mail/
  index.js                    public API: sendMail, sendTemplate, verifyConnection, closeTransport, templates
  config.js                   settings read from environment variables
  transport.js                creates the nodemailer transporter (smtp / console / disabled), lazily
  mailer.js                   sendMail + sendTemplate: validation, defaults, error handling
  templates/
    index.js                  template registry (name -> { name, schema, render })
    layout.js                 shared HTML wrapper (header, body, footer)
    helpers.js                escapeHtml, htmlToText
    basic.template.js         general-purpose template + reference for new ones
    client-invite.template.js guest account invitation (one-time code + activation link)
  README.md                   this file
```

Always import from `src/mail` (`index.js`), not from the inner files.

---

## How sending works

```
sendTemplate(name, data, options)
  └─ validate data with the template's zod schema
  └─ template.render(data) -> { subject, html, text }
  └─ sendMail({ ...options, subject, html, text })
       └─ validate the message (zod)
       └─ apply defaults: from = MAIL_FROM, text = htmlToText(html) if missing
       └─ disabled? return { skipped: true }
       └─ getTransport()  (created on first use)
       └─ transport.sendMail(...)
       └─ console? log it, return { skipped: true }
       └─ smtp? return { messageId, accepted, rejected, skipped: false }
```

---

## API

### `sendMail(message)` → `Promise<Result>`

| Field | Type | Notes |
| ----- | ---- | ----- |
| `to` | email \| email[] | required |
| `cc`, `bcc` | email \| email[] | optional |
| `replyTo` | email | optional |
| `from` | string | optional; defaults to `MAIL_FROM` |
| `subject` | string | required |
| `html` / `text` | string | at least one is required; `text` is generated from `html` when missing |
| `attachments` | object[] | [nodemailer attachment objects](https://nodemailer.com/message/attachments/) |
| `headers` | `{ [name]: value }` | optional extra headers |

`Result`: `{ messageId, accepted: string[], rejected: string[], skipped: boolean }`.
`skipped` is `true` when nothing was really sent (`console` / `disabled` modes).
In `disabled` mode `messageId` is `null`.

### `sendTemplate(name, data, options)` → `Promise<Result>`

Renders template `name` with `data` (checked against the template's schema) and
sends it. `options` takes any `sendMail` field except `subject`, `html` and
`text`, which come from the template.

```js
await mail.sendTemplate(
  'basic',
  {
    subject: 'Your reservation is confirmed',
    title: 'Reservation confirmed',
    greeting: 'Hi Ali,',
    paragraphs: ['Your stay from 10 to 12 December is confirmed.'],
    action: { label: 'View reservation', url: 'https://hotel.example/reservations/123' },
  },
  { to: 'ali@example.com' },
);
```

### `verifyConnection()` → `Promise<true>`

Checks that the SMTP server is reachable and the credentials work. It throws if
not, and resolves `true` straight away in `console` / `disabled` modes. Useful as
a startup or health check.

### `closeTransport()`

Closes the pooled SMTP connections. Call it on graceful shutdown.

### `templates`

The registry object (`{ basic: { name, schema, render } }`), for example to list
the available templates or check data before sending.

---

## Transports (modes)

Set with `MAIL_TRANSPORT`:

| Mode | Sends? | Logs? | Default when |
| ---- | ------ | ----- | ------------ |
| `smtp` | yes, through `SMTP_*` | errors only | `NODE_ENV=production` |
| `console` | no | yes: recipients, subject and text body | any other `NODE_ENV` |
| `disabled` | no | no | never (set it explicitly, e.g. in tests) |

`console` and `disabled` still build the full message (nodemailer JSON
transport), so invalid input fails the same way it would in production.

---

## Configuration

Read in [config.js](config.js). Nothing is checked at import time. Missing SMTP
settings throw when the first email is sent.

| Variable | Default | Description |
| -------- | ------- | ----------- |
| `MAIL_TRANSPORT` | `smtp` in production, otherwise `console` | `smtp`, `console` or `disabled` |
| `MAIL_FROM` | `"Hotel" <no-reply@hotel.local>` | default sender |
| `MAIL_APP_NAME` | `Hotel` | name shown in the email header and footer |
| `SMTP_HOST` | none | required in `smtp` mode |
| `SMTP_PORT` | `587` | |
| `SMTP_SECURE` | `true` if port is 465, else `false` | `true` = implicit TLS; `false` = STARTTLS upgrade when the server supports it |
| `SMTP_USER` / `SMTP_PASS` | none | omit both for servers without authentication |

When the layer is wired in, add these to `.env.example`. For local SMTP testing,
a free [Ethereal](https://ethereal.email) account or a local Mailpit/MailHog
server works well.

---

## Templates

Templates are plain JavaScript modules, with no template-engine dependency:

```js
module.exports = {
  name: 'basic',            // key used in sendTemplate()
  schema: z.object({...}),  // zod schema for the data
  render: (data) => ({ subject, html, text }),
};
```

- [layout.js](templates/layout.js) wraps every body in the same header and footer.
  It uses inline styles and tables because many email clients strip `<style>`
  blocks and don't support flexbox or grid.
- [helpers.js](templates/helpers.js): `escapeHtml` must wrap **every** piece of
  data put into HTML (names, notes and so on), including inside attributes such
  as `href`. `htmlToText` is the fallback plain-text generator.

### `basic` template

| Field | Type | |
| ----- | ---- | - |
| `subject` | string | required |
| `title` | string | required, shown as the heading |
| `greeting` | string | optional, e.g. `"Hi Ali,"` |
| `paragraphs` | string[] | at least one |
| `action` | `{ label, url }` | optional button; `url` must be a valid URL |

### `client-invite` template

Sent by `POST /api/client-access/invitations`.

| Field | Type | |
| ----- | ---- | - |
| `clientName` | string | |
| `otp` | string | exactly 6 digits, shown large in the email |
| `activationUrl` | URL | guest portal link, already containing `?invite=&otp=` |
| `branchName` | string | |
| `dateFrom`, `dateTo` | string | preformatted stay dates |
| `expiresAt` | string | preformatted time the code stops working |

---

## Writing a new template

1. Create `templates/<name>.template.js`:

   ```js
   const { z } = require('zod');
   const layout = require('./layout');
   const { escapeHtml } = require('./helpers');

   const schema = z.object({ clientName: z.string(), dateFrom: z.string(), dateTo: z.string() });

   const render = ({ clientName, dateFrom, dateTo }) => ({
     subject: 'Reservation confirmed',
     html: layout({
       title: 'Reservation confirmed',
       bodyHtml: `<p>Hi ${escapeHtml(clientName)}, your stay from ${escapeHtml(dateFrom)} to ${escapeHtml(dateTo)} is confirmed.</p>`,
     }),
     text: `Hi ${clientName}, your stay from ${dateFrom} to ${dateTo} is confirmed.`,
   });

   module.exports = { name: 'reservation-confirmed', schema, render };
   ```

2. Add it to the list in [templates/index.js](templates/index.js).
3. Document it in the [Templates](#templates) section and the [Changelog](#changelog).

Write the `text` part yourself when you can. `htmlToText` is only a rough fallback.

---

## Errors

| Situation | Error |
| --------- | ----- |
| Invalid message (bad email, missing subject, no html/text) | `AppError` 400 `Invalid email message`, `details: [{ path, message }]` |
| Template data fails its schema | `AppError` 400 `Invalid data for email template "<name>"`, `details` |
| Unknown template name | `Error` (programming error) |
| Bad configuration (`SMTP_HOST` missing, unknown `MAIL_TRANSPORT`) | `Error` with a clear message (not wrapped) |
| SMTP server unreachable, auth failure or rejected message | `AppError` 502 `Failed to send email`; the original error is in `err.cause` and logged as `[mail] failed ...` |

The `AppError` shapes match the HTTP error handler, so if an email error reaches
a request it returns a sensible status. Usually, though, a failed email should
**not** fail the request that triggered it (see below).

---

## Using it from a service

```js
const mail = require('../mail');

// after the reservation is saved:
mail
  .sendTemplate('reservation-confirmed', data, { to: client.email })
  .catch((err) => console.error('Reservation email failed', err.message));
```

Guidelines:

- Send **after** the database work has committed, never inside a Prisma
  transaction. SMTP is slow, and the email can't be rolled back.
- Decide for each feature whether the request should wait for the email. For
  notifications, don't wait (fire and forget with `.catch`). For flows where the
  user needs to know it failed, `await` it.
- Put the template data together in the service. Templates only format data;
  they don't load it.
- On graceful shutdown, call `mail.closeTransport()`.

---

## Design decisions

- **nodemailer.** It is the standard Node mail library: SMTP with pooling and
  TLS, attachments, and a JSON transport for development, with no native
  dependencies. Services such as SES, SendGrid, Mailgun and Postmark all accept
  SMTP, so switching provider means changing env vars, not code.
- **Self-contained and unused for now.** It has its own `config.js` and no
  changes to existing files, the same approach as `src/sockets/`. Features wire
  it in when they're built.
- **`console` by default outside production.** Developers can run every flow
  without an SMTP server, and real guests can't be emailed by accident from a
  dev machine. Production defaults to `smtp`, so a missing `SMTP_HOST` shows up
  as a clear error instead of emails silently not being sent.
- **The transport is created on first use and config is checked then.** Importing
  `src/mail` never throws or opens connections. Scripts and tests that never send
  email don't need SMTP settings.
- **Pooled SMTP connections** (`pool: true`) reuse connections across messages
  instead of a new TLS handshake for every email.
- **Plain-JS templates with zod schemas** instead of a template engine
  (Handlebars, EJS, ...). There's no extra dependency, the data contract is
  checked like request bodies are, and escaping is explicit. Move to an engine or
  MJML only if the templates outgrow this.
- **Always send a text part.** Multipart (HTML + text) emails display in every
  client and are less likely to be marked as spam. `text` is generated from
  `html` when a caller leaves it out.
- **Errors use `AppError`** (400 for bad input, 502 for mail-server failures),
  consistent with the REST layer. Config errors are not wrapped, so they're easy
  to diagnose.

---

## Known limitations / future work

- **No queue or retries.** A send happens inside the caller's process. If SMTP
  is down, the email is lost unless the caller retries. For important emails,
  add a queue (e.g. a database-backed outbox table, or BullMQ with Redis) with
  retries and backoff.
- **No delivery tracking.** Bounces, complaints and opens need provider webhooks.
- **No rate limiting.** Large sends to many recipients should be batched, and
  will need a queue.
- **English only.** Add a `locale` field to template data if guests need other
  languages.
- **Config is read once at import.** Changing env vars at runtime has no effect
  until restart.

---

## Changelog

Add an entry for every change to the email layer (newest first).

### 2026-12-08: Guest account invitations
- Added the `client-invite` template.
- First use of the layer: `clientAccess.service` sends it (awaited, so a mail
  failure returns 502 to the staff member, who can resend).
- `.env.example` now lists the `MAIL_*` / `SMTP_*` variables.

### 2026-12-08: Base architecture
- Added nodemailer v6 (`nodemailer` dependency).
- Added `sendMail`, `sendTemplate`, `verifyConnection`, `closeTransport`.
- Added the `smtp` / `console` / `disabled` transports, configured with
  `MAIL_*` / `SMTP_*`.
- Added the template system (registry, shared layout, `escapeHtml` /
  `htmlToText`) and the `basic` template.
- Not used by any service yet.
