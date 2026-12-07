/**
 * Base email layer (nodemailer). Not used anywhere yet. See README.md.
 *
 *   const mail = require('../mail');
 *   await mail.sendTemplate('basic', { subject, title, paragraphs }, { to });
 *   await mail.sendMail({ to, subject, html });
 */
const { sendMail, sendTemplate } = require('./mailer');
const { verifyConnection, closeTransport } = require('./transport');
const templates = require('./templates');

module.exports = { sendMail, sendTemplate, verifyConnection, closeTransport, templates };
