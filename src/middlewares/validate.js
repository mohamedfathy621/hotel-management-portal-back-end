const AppError = require('../utils/AppError');

const formatIssues = (issues, location) =>
  issues.map((issue) => ({
    location,
    path: issue.path.join('.'),
    message: issue.message,
  }));

/**
 * Validates (and coerces/strips) parts of the request against zod schemas.
 * Usage: validate({ body: schema, params: schema, query: schema })
 */
const validate = (schemas) => (req, res, next) => {
  const errors = [];

  for (const location of ['params', 'query', 'body']) {
    const schema = schemas[location];
    if (!schema) continue;

    const result = schema.safeParse(req[location] ?? {});
    if (!result.success) {
      errors.push(...formatIssues(result.error.issues, location));
      continue;
    }

    if (location === 'query') {
      // Express 5 exposes req.query as a getter, so redefine it with the parsed value.
      Object.defineProperty(req, 'query', { value: result.data, writable: true, configurable: true });
    } else {
      req[location] = result.data;
    }
  }

  if (errors.length) throw AppError.badRequest('Validation failed', errors);
  next();
};

module.exports = validate;
