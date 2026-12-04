const HttpError = require('./httpError');

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

function parsePositiveInteger(value, name, defaultValue) {
  if (value === undefined) {
    return defaultValue;
  }
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    throw new HttpError(400, `${name} must be a positive integer.`);
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    throw new HttpError(400, `${name} must be a positive integer.`);
  }
  return parsed;
}

function parsePagination(query) {
  const page = parsePositiveInteger(query.page, 'page', DEFAULT_PAGE);
  const requestedLimit = parsePositiveInteger(query.limit, 'limit', DEFAULT_LIMIT);
  const limit = Math.min(requestedLimit, MAX_LIMIT);
  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip)) {
    throw new HttpError(400, 'page is too large.');
  }

  return { page, limit, skip };
}

function paginationMetadata(total, page, limit) {
  return {
    total,
    page,
    totalPages: Math.ceil(total / limit),
  };
}

module.exports = { paginationMetadata, parsePagination };
