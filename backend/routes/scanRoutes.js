const axios = require('axios');
const express = require('express');
const mongoose = require('mongoose');

const ScanRecord = require('../models/ScanRecord');
const { optionalAuth, protect } = require('../middleware/authMiddleware');
const HttpError = require('../middleware/httpError');
const { paginationMetadata, parsePagination } = require('../middleware/pagination');
const serializeScanRecord = require('../utils/serializeScanRecord');

const router = express.Router();
const SCAN_CLASSES = ['benign', 'defacement', 'malware', 'phishing'];
const REQUIRED_FEATURE_COUNT = 27;
const MAX_BATCH_URLS = 500;

function validateUrl(value) {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > 4096) {
    throw new HttpError(400, 'URL must be a non-empty string of at most 4096 characters.');
  }

  const url = value.trim();
  let parsedUrl;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new HttpError(400, 'A valid absolute URL is required.');
  }
  if (!['http:', 'https:'].includes(parsedUrl.protocol) || !parsedUrl.hostname) {
    throw new HttpError(400, 'URL must use http or https and include a hostname.');
  }
  return url;
}

async function callMlService(path, payload) {
  const baseUrl = process.env.ML_SERVICE_URL;
  if (!baseUrl) {
    throw new HttpError(503, 'ML service is not configured.');
  }

  try {
    const response = await axios.post(
      `${baseUrl.replace(/\/+$/, '')}${path}`,
      payload,
      { timeout: 30000 }
    );
    return response.data;
  } catch (error) {
    if (!axios.isAxiosError(error)) {
      throw error;
    }
    console.error('ML service request failed:', error.message);
    const status = ['ECONNABORTED', 'ETIMEDOUT'].includes(error.code) ? 504 : 502;
    throw new HttpError(status, 'ML service request failed.');
  }
}

function validatePrediction(result, expectedUrl) {
  if (!result || typeof result !== 'object' || result.url !== expectedUrl) {
    throw new HttpError(502, 'ML service returned an invalid prediction response.');
  }
  if (!SCAN_CLASSES.includes(result.prediction)) {
    throw new HttpError(502, 'ML service returned an unknown prediction class.');
  }
  if (
    typeof result.confidence !== 'number' ||
    !Number.isFinite(result.confidence) ||
    result.confidence < 0 ||
    result.confidence > 100
  ) {
    throw new HttpError(502, 'ML service returned an invalid confidence value.');
  }
  if (
    !result.probabilities ||
    typeof result.probabilities !== 'object' ||
    SCAN_CLASSES.some((label) => !Number.isFinite(result.probabilities[label]))
  ) {
    throw new HttpError(502, 'ML service returned invalid class probabilities.');
  }
  if (
    !result.extracted_features ||
    typeof result.extracted_features !== 'object' ||
    Array.isArray(result.extracted_features) ||
    Object.keys(result.extracted_features).length !== REQUIRED_FEATURE_COUNT ||
    Object.values(result.extracted_features).some(
      (value) => typeof value !== 'number' || !Number.isFinite(value)
    )
  ) {
    throw new HttpError(502, 'ML service must return exactly 27 numeric features.');
  }
  if (
    typeof result.inference_time_ms !== 'number' ||
    !Number.isFinite(result.inference_time_ms) ||
    result.inference_time_ms < 0
  ) {
    throw new HttpError(502, 'ML service returned an invalid inference time.');
  }
  if (typeof result.analysis_note !== 'string') {
    throw new HttpError(502, 'ML service returned an invalid analysis note.');
  }
  const lexicalSignals = result.lexical_signals;
  const signalCounts = lexicalSignals && [
    lexicalSignals.url_length,
    lexicalSignals.hostname_length,
    lexicalSignals.subdomain_count,
    lexicalSignals.digit_count,
    lexicalSignals.special_char_count,
  ];
  if (
    !lexicalSignals ||
    typeof lexicalSignals !== 'object' ||
    !signalCounts.every((value) => Number.isInteger(value) && value >= 0) ||
    typeof lexicalSignals.has_ip_address !== 'boolean' ||
    !Array.isArray(lexicalSignals.suspicious_keywords) ||
    lexicalSignals.suspicious_keywords.some((keyword) => typeof keyword !== 'string') ||
    typeof lexicalSignals.trusted_domain_match !== 'boolean'
  ) {
    throw new HttpError(502, 'ML service returned invalid lexical risk signals.');
  }

  return {
    url: result.url,
    prediction: result.prediction,
    confidence: result.confidence,
    probabilities: result.probabilities,
    analysisNote: result.analysis_note,
    extractedFeatures: result.extracted_features,
    lexicalSignals: {
      urlLength: lexicalSignals.url_length,
      hostnameLength: lexicalSignals.hostname_length,
      subdomainCount: lexicalSignals.subdomain_count,
      digitCount: lexicalSignals.digit_count,
      specialCharCount: lexicalSignals.special_char_count,
      hasIpAddress: lexicalSignals.has_ip_address,
      suspiciousKeywords: lexicalSignals.suspicious_keywords,
      trustedDomainMatch: lexicalSignals.trusted_domain_match,
    },
    inferenceTimeMs: result.inference_time_ms,
  };
}

function scanRecordInput(prediction, userId) {
  return {
    userId: userId || null,
    ...prediction,
  };
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

router.post('/analyze', optionalAuth, async (req, res) => {
  const url = validateUrl(req.body?.url);
  const response = await callMlService('/predict', { url });
  const prediction = validatePrediction(response, url);
  const record = await ScanRecord.create(scanRecordInput(prediction, req.user?._id));
  return res.status(201).json(serializeScanRecord(record));
});

router.post('/batch', optionalAuth, async (req, res) => {
  if (!Array.isArray(req.body?.urls) || req.body.urls.length === 0) {
    throw new HttpError(400, 'urls must be a non-empty array.');
  }
  if (req.body.urls.length > MAX_BATCH_URLS) {
    throw new HttpError(400, `A batch scan request may contain at most ${MAX_BATCH_URLS} URLs.`);
  }
  const urls = req.body.urls.map(validateUrl);
  const response = await callMlService('/predict/batch', { urls });
  if (!response || !Array.isArray(response.results) || response.results.length !== urls.length) {
    throw new HttpError(502, 'ML service returned an invalid batch response.');
  }

  const predictions = response.results.map((result, index) =>
    validatePrediction(result, urls[index])
  );
  const records = await ScanRecord.insertMany(
    predictions.map((prediction) => scanRecordInput(prediction, req.user?._id))
  );
  return res.status(201).json({ results: records.map(serializeScanRecord) });
});

router.get('/history', protect, async (req, res) => {
  const filter = { userId: req.user._id };
  const category = typeof req.query.category === 'string'
    ? req.query.category.trim().toLowerCase()
    : '';
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

  if (req.query.category !== undefined && !SCAN_CLASSES.includes(category)) {
    throw new HttpError(400, 'category must be benign, defacement, malware, or phishing.');
  }
  if (req.query.search !== undefined && (search.length === 0 || search.length > 200)) {
    throw new HttpError(400, 'search must contain between 1 and 200 characters.');
  }
  if (category) {
    filter.prediction = category;
  }
  if (search) {
    filter.url = { $regex: escapeRegex(search), $options: 'i' };
  }

  const { page, limit, skip } = parsePagination(req.query);
  const [records, total] = await Promise.all([
    ScanRecord.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    ScanRecord.countDocuments(filter),
  ]);
  const items = records.map(serializeScanRecord);
  return res.json({
    items,
    scans: items,
    ...paginationMetadata(total, page, limit),
  });
});

router.patch('/:id/flag', protect, async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    throw new HttpError(400, 'Scan ID is invalid.');
  }
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
  if (!reason || reason.length > 1000) {
    throw new HttpError(400, 'A flag reason of at most 1000 characters is required.');
  }

  const record = await ScanRecord.findOne({
    _id: req.params.id,
    userId: req.user._id,
  });
  if (!record) {
    throw new HttpError(404, 'Scan record not found.');
  }
  if (record.flagged) {
    throw new HttpError(409, 'This scan has already been reported.');
  }

  record.flagged = true;
  record.flagReason = reason;
  record.flagStatus = 'pending';
  await record.save();
  return res.json(serializeScanRecord(record));
});

module.exports = router;
