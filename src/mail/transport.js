const nodemailer = require('nodemailer');
const config = require('./config');

const TRANSPORTS = ['smtp', 'console', 'disabled'];

let transporter = null;

const createSmtpTransport = () => {
  const { host, port, secure, user, pass } = config.smtp;
  if (!host) throw new Error('SMTP_HOST is required when MAIL_TRANSPORT=smtp');

  return nodemailer.createTransport({
    host,
    port,
    secure,
    ...(user && { auth: { user, pass } }),
    // Reuse connections instead of opening one per message.
    pool: true,
  });
};

/**
 * Returns the nodemailer transporter for the configured MAIL_TRANSPORT, creating
 * it on first use. `console` and `disabled` use nodemailer's JSON transport,
 * which builds the message without sending it anywhere.
 */
const getTransport = () => {
  if (transporter) return transporter;

  if (!TRANSPORTS.includes(config.transport)) {
    throw new Error(`Invalid MAIL_TRANSPORT "${config.transport}" (expected ${TRANSPORTS.join(', ')})`);
  }
  transporter =
    config.transport === 'smtp' ? createSmtpTransport() : nodemailer.createTransport({ jsonTransport: true });
  return transporter;
};

// Checks the SMTP connection and credentials. Resolves true for console/disabled.
const verifyConnection = async () => {
  if (config.transport !== 'smtp') return true;
  return getTransport().verify();
};

// Closes pooled SMTP connections (call on shutdown).
const closeTransport = () => {
  if (transporter) transporter.close();
  transporter = null;
};

module.exports = { getTransport, verifyConnection, closeTransport };
