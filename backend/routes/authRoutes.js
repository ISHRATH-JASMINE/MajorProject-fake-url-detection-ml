const bcrypt = require('bcryptjs');
const express = require('express');
const jwt = require('jsonwebtoken');

const User = require('../models/User');
const { protect } = require('../middleware/authMiddleware');
const HttpError = require('../middleware/httpError');

const router = express.Router();
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_BYTES = 72;

function issueToken(userId) {
  return jwt.sign(
    { sub: userId.toString() },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '1d' }
  );
}

function publicUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}

router.post('/register', async (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!name || name.length > 100) {
    throw new HttpError(400, 'Name is required and must be at most 100 characters.');
  }
  if (!EMAIL_PATTERN.test(email) || email.length > 320) {
    throw new HttpError(400, 'A valid email address is required.');
  }
  if (
    password.length < PASSWORD_MIN_LENGTH ||
    Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES
  ) {
    throw new HttpError(400, 'Password must be at least 8 characters and at most 72 bytes.');
  }

  if (await User.exists({ email })) {
    throw new HttpError(409, 'An account with that email already exists.');
  }

  const hashedPassword = await bcrypt.hash(password, 12);
  const user = await User.create({ name, email, password: hashedPassword });
  return res.status(201).json({ token: issueToken(user._id), user: publicUser(user) });
});

router.post('/login', async (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!email || !password) {
    throw new HttpError(400, 'Email and password are required.');
  }

  const user = await User.findOne({ email }).select('+password');
  if (!user || !user.isActive || !(await bcrypt.compare(password, user.password))) {
    throw new HttpError(401, 'Email or password is incorrect.');
  }

  return res.json({ token: issueToken(user._id), user: publicUser(user) });
});

router.get('/me', protect, (req, res) => {
  return res.json({ user: publicUser(req.user) });
});

module.exports = router;
