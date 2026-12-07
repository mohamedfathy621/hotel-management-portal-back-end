// Mail settings. Read here (not in src/config/env.js) so the mail layer stays
// self-contained until it is wired into the app. Missing SMTP settings are only
// reported when the transport is first created, so importing this never throws.
const nodeEnv = process.env.NODE_ENV || 'development';

const toBool = (value, fallback) =>
  value === undefined || value === '' ? fallback : ['true', '1', 'yes'].includes(value.toLowerCase());

const smtpPort = Number(process.env.SMTP_PORT) || 587;

const config = {
  // smtp     – send through the SMTP server below
  // console  – don't send; log each message (default outside production)
  // disabled – don't send and don't log (e.g. tests)
  transport: (process.env.MAIL_TRANSPORT || (nodeEnv === 'production' ? 'smtp' : 'console')).toLowerCase(),
  from: process.env.MAIL_FROM || '"Hotel" <no-reply@hotel.local>',
  appName: process.env.MAIL_APP_NAME || 'Hotel',
  smtp: {
    host: process.env.SMTP_HOST,
    port: smtpPort,
    // Implicit TLS on 465; other ports upgrade with STARTTLS.
    secure: toBool(process.env.SMTP_SECURE, smtpPort === 465),
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
};

module.exports = config;
