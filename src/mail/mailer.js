const { z } = require('zod');
const AppError = require('../utils/AppError');
const config = require('./config');
const { getTransport } = require('./transport');
const templates = require('./templates');
const { htmlToText } = require('./templates/helpers');

const recipients = z.union([z.string().email(), z.array(z.string().email()).min(1)]);

const messageSchema = z
  .object({
    to: recipients,
    cc: recipients.optional(),
    bcc: recipients.optional(),
    replyTo: z.string().email().optional(),
    from: z.string().min(1).optional(), // defaults to MAIL_FROM
    subject: z.string().min(1),
    html: z.string().optional(),
    text: z.string().optional(),
    attachments: z.array(z.record(z.string(), z.any())).optional(), // nodemailer attachment objects
    headers: z.record(z.string(), z.string()).optional(),
  })
  .refine((m) => m.html || m.text, { message: 'Either html or text is required', path: ['html'] });

const validationError = (err, message) =>
  AppError.badRequest(
    message,
    err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
  );

const describe = (m) => `to=${[].concat(m.to).join(',')} subject="${m.subject}"`;

/**
 * Sends one email.
 *
 * @returns {Promise<{ messageId: string|null, accepted: string[], rejected: string[], skipped: boolean }>}
 * @throws {AppError} 400 for an invalid message, 502 when the mail server fails
 */
const sendMail = async (message) => {
  const parsed = messageSchema.safeParse(message);
  if (!parsed.success) throw validationError(parsed.error, 'Invalid email message');

  const mail = { from: config.from, ...parsed.data };
  if (!mail.text) mail.text = htmlToText(mail.html);

  if (config.transport === 'disabled') {
    return { messageId: null, accepted: [], rejected: [], skipped: true };
  }

  // Outside the try: configuration errors (e.g. missing SMTP_HOST) surface as-is.
  const transport = getTransport();

  let info;
  try {
    info = await transport.sendMail(mail);
  } catch (err) {
    console.error(`[mail] failed ${describe(mail)}:`, err.message);
    const error = new AppError('Failed to send email', 502);
    error.cause = err;
    throw error;
  }

  if (config.transport === 'console') {
    console.log(`[mail] (console) ${describe(mail)}\n${mail.text}\n`);
    return { messageId: info.messageId, accepted: [], rejected: [], skipped: true };
  }

  return { messageId: info.messageId, accepted: info.accepted || [], rejected: info.rejected || [], skipped: false };
};

/**
 * Renders a registered template and sends it.
 *
 *   sendTemplate('basic', { subject, title, paragraphs }, { to: 'guest@example.com' })
 *
 * @param {string} name     template name (see templates/index.js)
 * @param {object} data     validated against the template's schema
 * @param {object} options  any sendMail field except subject/html/text (to, cc, attachments, ...)
 */
const sendTemplate = async (name, data, options = {}) => {
  const template = templates[name];
  if (!template) throw new Error(`Unknown email template "${name}"`);

  const parsed = template.schema.safeParse(data);
  if (!parsed.success) throw validationError(parsed.error, `Invalid data for email template "${name}"`);

  const { subject, html, text } = template.render(parsed.data);
  return sendMail({ ...options, subject, html, text });
};

module.exports = { sendMail, sendTemplate };
