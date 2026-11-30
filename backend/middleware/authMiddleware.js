const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');

const User = require('../models/User');
const HttpError = require('./httpError');

function getBearerToken(req) {
  const authorization = req.get('authorization');
  if (!authorization) {
    throw new HttpError(401, 'Authentication is required.');
  }

  const match = authorization.match(/^Bearer\s+(\S+)$/i);
  if (!match) {
    throw new HttpError(401, 'Authorization header must use the Bearer scheme.');
  }
  return match[1];
}

async function findAuthenticatedUser(token) {
  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      throw new HttpError(401, 'Authentication token is invalid or expired.');
    }
    throw error;
  }

  if (!payload.sub || !mongoose.isValidObjectId(payload.sub)) {
    throw new HttpError(401, 'Authentication token is invalid.');
  }

  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) {
    throw new HttpError(401, 'Account is unavailable.');
  }
  return user;
}

async function protect(req, res, next) {
  req.user = await findAuthenticatedUser(getBearerToken(req));
  next();
}

async function optionalAuth(req, res, next) {
  if (!req.get('authorization')) {
    return next();
  }
  req.user = await findAuthenticatedUser(getBearerToken(req));
  return next();
}

function adminOnly(req, res, next) {
  if (!req.user) {
    return next(new HttpError(401, 'Authentication is required.'));
  }
  if (req.user.role !== 'admin') {
    return next(new HttpError(403, 'Administrator access is required.'));
  }
  return next();
}

module.exports = { protect, optionalAuth, adminOnly };
