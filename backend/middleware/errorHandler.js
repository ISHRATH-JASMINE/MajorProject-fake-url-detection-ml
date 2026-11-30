const HttpError = require('./httpError');

function notFoundHandler(req, res, next) {
  next(new HttpError(404, `Route not found: ${req.method} ${req.path}`));
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body must be valid JSON.' });
  }
  if (error.name === 'ValidationError' || error.name === 'CastError') {
    return res.status(400).json({ error: error.message });
  }
  if (error.code === 11000) {
    return res.status(409).json({ error: 'A record with that value already exists.' });
  }
  if (error instanceof HttpError) {
    return res.status(error.status).json({ error: error.message });
  }

  console.error('Unhandled request error:', error);
  return res.status(500).json({ error: 'Internal server error.' });
}

module.exports = { errorHandler, notFoundHandler };
