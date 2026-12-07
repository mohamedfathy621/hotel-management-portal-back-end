const config = require('../config');
const { escapeHtml } = require('./helpers');

/**
 * Shared HTML wrapper for every email. Inline styles and a table layout are used
 * on purpose: many email clients ignore <style> blocks and modern CSS layout.
 *
 * @param {object} opts
 * @param {string} opts.title       plain text, escaped here
 * @param {string} opts.bodyHtml    already-safe HTML (escape user data before passing it)
 * @param {string} [opts.preheader] plain text preview shown by inbox lists
 */
const layout = ({ title, bodyHtml, preheader = '' }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:#f4f5f7;font-family:Arial,Helvetica,sans-serif;color:#1f2933;">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</span>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f7;padding:24px 0;">
  <tr><td align="center">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:8px;">
      <tr><td style="padding:24px 32px;border-bottom:1px solid #e4e7eb;font-size:18px;font-weight:bold;">${escapeHtml(config.appName)}</td></tr>
      <tr><td style="padding:32px;font-size:15px;line-height:1.6;">
        <h1 style="margin:0 0 16px;font-size:20px;">${escapeHtml(title)}</h1>
        ${bodyHtml}
      </td></tr>
      <tr><td style="padding:16px 32px;border-top:1px solid #e4e7eb;font-size:12px;color:#7b8794;">
        This is an automated message from ${escapeHtml(config.appName)}. Please do not reply.
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;

module.exports = layout;
