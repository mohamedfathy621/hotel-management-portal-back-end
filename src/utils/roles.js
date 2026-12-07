// Role names in one place.
const ROLES = ['ADMIN', 'MANAGER', 'STAFF', 'CLIENT'];

// Hotel employees. CLIENT accounts are temporary guest logins and must never
// reach the management portal.
const STAFF_ROLES = ['ADMIN', 'MANAGER', 'STAFF'];

module.exports = { ROLES, STAFF_ROLES };
