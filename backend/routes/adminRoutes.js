const express = require('express');
const mongoose = require('mongoose');

const ScanRecord = require('../models/ScanRecord');
const User = require('../models/User');
const { adminOnly, protect } = require('../middleware/authMiddleware');
const HttpError = require('../middleware/httpError');
const serializeScanRecord = require('../utils/serializeScanRecord');

const router = express.Router();
const SCAN_CLASSES = ['benign', 'defacement', 'malware', 'phishing'];
const CLASS_DISPLAY_NAMES = {
  benign: 'Benign',
  phishing: 'Phishing',
  malware: 'Malware',
  defacement: 'Defacement',
};

router.use(protect, adminOnly);

router.get('/stats', async (req, res) => {
  const [totalScans, totalUsers, pendingFlags, distribution] = await Promise.all([
    ScanRecord.countDocuments(),
    User.countDocuments(),
    ScanRecord.countDocuments({ flagged: true, flagStatus: 'pending' }),
    ScanRecord.aggregate([
      { $group: { _id: '$prediction', count: { $sum: 1 } } },
    ]),
  ]);

  const classDistribution = Object.fromEntries(
    SCAN_CLASSES.map((label) => [CLASS_DISPLAY_NAMES[label], 0])
  );
  for (const item of distribution) {
    if (Object.hasOwn(CLASS_DISPLAY_NAMES, item._id)) {
      classDistribution[CLASS_DISPLAY_NAMES[item._id]] = item.count;
    }
  }

  return res.json({ totalScans, classDistribution, totalUsers, pendingFlags });
});

router.get('/scans', async (req, res) => {
  const filter = {};
  if (req.query.flagged !== undefined) {
    if (req.query.flagged !== 'true' && req.query.flagged !== 'false') {
      throw new HttpError(400, 'flagged must be true or false.');
    }
    filter.flagged = req.query.flagged === 'true';
  }

  const records = await ScanRecord.find(filter)
    .populate('userId', 'name email')
    .sort({ createdAt: -1 });
  return res.json({ scans: records.map(serializeScanRecord) });
});

router.patch('/scans/:id/resolve', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new HttpError(400, 'Scan ID is invalid.');
  }
  const record = await ScanRecord.findById(req.params.id);
  if (!record) {
    throw new HttpError(404, 'Scan record not found.');
  }
  if (!record.flagged || record.flagStatus !== 'pending') {
    throw new HttpError(409, 'Scan record does not have a pending report.');
  }

  record.flagStatus = 'reviewed';
  await record.save();
  return res.json({ scan: serializeScanRecord(record) });
});

router.get('/users', async (req, res) => {
  const users = await User.find()
    .select('name email role isActive createdAt')
    .sort({ createdAt: -1 });
  return res.json({
    users: users.map((user) => ({
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      createdAt: user.createdAt,
    })),
  });
});

router.patch('/users/:id/role', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new HttpError(400, 'User ID is invalid.');
  }
  const { role } = req.body || {};
  if (!['user', 'admin'].includes(role)) {
    throw new HttpError(400, 'role must be user or admin.');
  }

  const user = await User.findById(req.params.id);
  if (!user) {
    throw new HttpError(404, 'User not found.');
  }
  if (user._id.equals(req.user._id) && role !== 'admin') {
    throw new HttpError(409, 'Administrators cannot remove their own administrator role.');
  }

  user.role = role;
  await user.save();
  return res.json({
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      createdAt: user.createdAt,
    },
  });
});

module.exports = router;
