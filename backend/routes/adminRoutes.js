const express = require('express');
const mongoose = require('mongoose');

const ScanRecord = require('../models/ScanRecord');
const User = require('../models/User');
const { adminOnly, protect } = require('../middleware/authMiddleware');
const HttpError = require('../middleware/httpError');
const { paginationMetadata, parsePagination } = require('../middleware/pagination');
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
  const [analytics, totalUsers, pendingFlags] = await Promise.all([
    ScanRecord.aggregate([
      {
        $set: {
          hostname: {
            $let: {
              vars: {
                match: {
                  $regexFind: {
                    input: '$url',
                    regex: /^https?:\/\/(?:[^/@]+@)?(\[[^\]]+\]|[^/:?#]+)/i,
                  },
                },
              },
              in: {
                $toLower: {
                  $ifNull: [{ $arrayElemAt: ['$$match.captures', 0] }, ''],
                },
              },
            },
          },
        },
      },
      {
        $facet: {
          summary: [
            {
              $group: {
                _id: null,
                totalScans: { $sum: 1 },
                averageInferenceLatencyMs: { $avg: '$inferenceTimeMs' },
                averageModelConfidence: { $avg: '$confidence' },
              },
            },
            { $project: { _id: 0 } },
          ],
          distribution: [
            { $group: { _id: '$prediction', count: { $sum: 1 } } },
          ],
          topDomains: [
            { $match: { hostname: { $ne: '' } } },
            { $group: { _id: '$hostname', count: { $sum: 1 } } },
            { $sort: { count: -1, _id: 1 } },
            { $limit: 5 },
            { $project: { _id: 0, domain: '$_id', count: 1 } },
          ],
          topTlds: [
            { $match: { hostname: { $ne: '' } } },
            {
              $match: {
                $expr: {
                  $regexMatch: {
                    input: '$hostname',
                    regex: /\./,
                  },
                },
              },
            },
            {
              $set: {
                tld: { $arrayElemAt: [{ $split: ['$hostname', '.'] }, -1] },
              },
            },
            {
              $match: {
                $expr: {
                  $and: [
                    { $regexMatch: { input: '$tld', regex: /^[a-z0-9-]{2,63}$/i } },
                    { $regexMatch: { input: '$tld', regex: /[a-z]/i } },
                  ],
                },
              },
            },
            { $group: { _id: '$tld', count: { $sum: 1 } } },
            { $sort: { count: -1, _id: 1 } },
            { $limit: 5 },
            { $project: { _id: 0, tld: '$_id', count: 1 } },
          ],
        },
      },
    ]),
    User.countDocuments(),
    ScanRecord.countDocuments({ flagged: true, flagStatus: 'pending' }),
  ]);

  const [summary = {}] = analytics[0]?.summary || [];
  const distribution = analytics[0]?.distribution || [];
  const classDistribution = Object.fromEntries(
    SCAN_CLASSES.map((label) => [CLASS_DISPLAY_NAMES[label], 0])
  );
  for (const item of distribution) {
    if (Object.hasOwn(CLASS_DISPLAY_NAMES, item._id)) {
      classDistribution[CLASS_DISPLAY_NAMES[item._id]] = item.count;
    }
  }

  return res.json({
    totalScans: summary.totalScans || 0,
    averageInferenceLatencyMs: summary.averageInferenceLatencyMs ?? null,
    averageModelConfidence: summary.averageModelConfidence ?? null,
    classDistribution,
    topDomains: analytics[0]?.topDomains || [],
    topTlds: analytics[0]?.topTlds || [],
    totalUsers,
    pendingFlags,
  });
});

router.get('/scans', async (req, res) => {
  const filter = {};
  if (req.query.flagged !== undefined) {
    if (req.query.flagged !== 'true' && req.query.flagged !== 'false') {
      throw new HttpError(400, 'flagged must be true or false.');
    }
    filter.flagged = req.query.flagged === 'true';
  }

  const { page, limit, skip } = parsePagination(req.query);
  const [records, total] = await Promise.all([
    ScanRecord.find(filter)
      .populate('userId', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    ScanRecord.countDocuments(filter),
  ]);
  const items = records.map(serializeScanRecord);
  return res.json({
    items,
    scans: items,
    ...paginationMetadata(total, page, limit),
  });
});

router.get('/corrections', async (req, res) => {
  const filter = {
    flagged: true,
    flagStatus: 'reviewed',
    groundTruth: { $in: SCAN_CLASSES },
  };
  const { page, limit, skip } = parsePagination(req.query);
  const [records, total] = await Promise.all([
    ScanRecord.find(filter)
      .populate('userId', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    ScanRecord.countDocuments(filter),
  ]);
  const items = records.map(serializeScanRecord);
  return res.json({
    items,
    corrections: items,
    ...paginationMetadata(total, page, limit),
  });
});

router.patch('/scans/:id/resolve', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new HttpError(400, 'Scan ID is invalid.');
  }
  const { groundTruth } = req.body || {};
  if (!SCAN_CLASSES.includes(groundTruth)) {
    throw new HttpError(400, 'groundTruth must be a supported scan class.');
  }

  const record = await ScanRecord.findById(req.params.id);
  if (!record) {
    throw new HttpError(404, 'Scan record not found.');
  }
  if (!record.flagged || record.flagStatus !== 'pending') {
    throw new HttpError(409, 'Scan record does not have a pending report.');
  }

  record.flagStatus = 'reviewed';
  record.groundTruth = groundTruth;
  await record.save();
  return res.json({ scan: serializeScanRecord(record) });
});

router.get('/users', async (req, res) => {
  const [users, scanCounts] = await Promise.all([
    User.find()
      .select('name email role isActive createdAt')
      .sort({ createdAt: -1 }),
    ScanRecord.aggregate([
      { $match: { userId: { $ne: null } } },
      { $group: { _id: '$userId', totalScans: { $sum: 1 } } },
    ]),
  ]);
  const scansByUserId = new Map(
    scanCounts.map(({ _id, totalScans }) => [_id.toString(), totalScans])
  );

  return res.json({
    users: users.map((user) => ({
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      createdAt: user.createdAt,
      totalScans: scansByUserId.get(user._id.toString()) || 0,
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
  const totalScans = await ScanRecord.countDocuments({ userId: user._id });
  return res.json({
    user: {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
      createdAt: user.createdAt,
      totalScans,
    },
  });
});

router.delete('/users/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new HttpError(400, 'User ID is invalid.');
  }
  if (req.user.id === req.params.id) {
    return res.status(400).json({ message: 'Cannot delete your own admin account' });
  }

  const user = await User.findByIdAndDelete(req.params.id);
  if (!user) {
    throw new HttpError(404, 'User not found.');
  }
  return res.status(200).json({ message: 'User removed' });
});

module.exports = router;
