const { z } = require('zod');
const layout = require('./layout');
const { escapeHtml } = require('./helpers');

/**
 * General-purpose template: a title, one or more paragraphs and an optional
 * call-to-action button. Also serves as the reference for writing new templates.
 */
const schema = z.object({
  subject: z.string().min(1),
  title: z.string().min(1),
  greeting: z.string().optional(), // e.g. "Hi Ali,"
  paragraphs: z.array(z.string()).min(1),
  action: z.object({ label: z.string().min(1), url: z.string().url() }).optional(),
});

const render = ({ subject, title, greeting, paragraphs, action }) => {
  const parts = [];
  if (greeting) parts.push(`<p style="margin:0 0 16px;">${escapeHtml(greeting)}</p>`);
  paragraphs.forEach((p) => parts.push(`<p style="margin:0 0 16px;">${escapeHtml(p)}</p>`));
  if (action) {
    parts.push(
      `<p style="margin:24px 0;"><a href="${escapeHtml(action.url)}" ` +
        `style="display:inline-block;padding:12px 24px;background:#2563eb;color:#ffffff;` +
        `text-decoration:none;border-radius:6px;font-weight:bold;">${escapeHtml(action.label)}</a></p>`,
    );
  }

  const text = [greeting, ...paragraphs, action && `${action.label}: ${action.url}`]
    .filter(Boolean)
    .join('\n\n');

  return {
    subject,
    html: layout({ title, bodyHtml: parts.join('\n'), preheader: paragraphs[0] }),
    text: `${title}\n\n${text}`,
  };
};

module.exports = { name: 'basic', schema, render };
