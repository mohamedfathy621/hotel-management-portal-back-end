const { z } = require('zod');
const layout = require('./layout');
const { escapeHtml } = require('./helpers');

/**
 * Sent when staff invite a guest to set up a temporary login account. Contains
 * the one-time code and a link to the guest portal's activation page.
 */
const schema = z.object({
  clientName: z.string().min(1),
  otp: z.string().regex(/^\d{6}$/),
  activationUrl: z.string().url(), // already includes ?invite=&otp=
  branchName: z.string().min(1),
  dateFrom: z.string().min(1), // preformatted, e.g. "2026-12-10"
  dateTo: z.string().min(1),
  expiresAt: z.string().min(1), // when the code stops working
});

const render = ({ clientName, otp, activationUrl, branchName, dateFrom, dateTo, expiresAt }) => {
  const title = 'Set up your guest account';
  const bodyHtml = [
    `<p style="margin:0 0 16px;">Hi ${escapeHtml(clientName)},</p>`,
    `<p style="margin:0 0 16px;">You can now use our guest portal during your stay at ` +
      `<strong>${escapeHtml(branchName)}</strong> (${escapeHtml(dateFrom)} to ${escapeHtml(dateTo)}).</p>`,
    `<p style="margin:0 0 8px;">Your one-time code:</p>`,
    `<p style="margin:0 0 16px;font-size:28px;font-weight:bold;letter-spacing:6px;">${escapeHtml(otp)}</p>`,
    `<p style="margin:24px 0;"><a href="${escapeHtml(activationUrl)}" ` +
      `style="display:inline-block;padding:12px 24px;background:#2563eb;color:#ffffff;` +
      `text-decoration:none;border-radius:6px;font-weight:bold;">Choose your password</a></p>`,
    `<p style="margin:0 0 16px;">The code works once and expires on ${escapeHtml(expiresAt)}. ` +
      `Your account will be closed automatically when your stay ends.</p>`,
    `<p style="margin:0;color:#7b8794;">If you did not expect this email, you can ignore it.</p>`,
  ].join('\n');

  const text = [
    `Hi ${clientName},`,
    `You can now use our guest portal during your stay at ${branchName} (${dateFrom} to ${dateTo}).`,
    `Your one-time code: ${otp}`,
    `Choose your password: ${activationUrl}`,
    `The code works once and expires on ${expiresAt}. Your account will be closed automatically when your stay ends.`,
    'If you did not expect this email, you can ignore it.',
  ].join('\n\n');

  return {
    subject: 'Your guest portal access code',
    html: layout({ title, bodyHtml, preheader: `Your one-time code is ${otp}` }),
    text: `${title}\n\n${text}`,
  };
};

module.exports = { name: 'client-invite', schema, render };
