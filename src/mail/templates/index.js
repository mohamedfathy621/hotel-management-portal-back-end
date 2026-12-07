// Template registry. Each template module exports `{ name, schema, render }`:
//   schema – zod schema for the data the template needs
//   render – (data) => ({ subject, html, text })
// Add new templates (e.g. reservation-confirmation) to this list.
const list = [require('./basic.template'), require('./client-invite.template')];

const templates = Object.fromEntries(list.map((t) => [t.name, t]));

module.exports = templates;
