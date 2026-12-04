const env = require('../config/env');

// eslint-disable-next-line no-unused-vars
module.exports = (err, req, res, next) => {
  // Malformed JSON bodies from express.json()
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Malformed JSON body' });
  }

  const statusCode = err.statusCode || 500;
  const body = {
    success: false,
    message: statusCode === 500 && env.nodeEnv === 'production' ? 'Internal server error' : err.message,
  };
  if (err.details) body.details = err.details;
  if (statusCode === 500) console.error(err);
  res.status(statusCode).json(body);
};
