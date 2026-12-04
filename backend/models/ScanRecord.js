const mongoose = require('mongoose');

const SCAN_CLASSES = ['benign', 'defacement', 'malware', 'phishing'];

const lexicalSignalsSchema = new mongoose.Schema(
  {
    urlLength: { type: Number, required: true, min: 0 },
    hostnameLength: { type: Number, required: true, min: 0 },
    subdomainCount: { type: Number, required: true, min: 0 },
    digitCount: { type: Number, required: true, min: 0 },
    specialCharCount: { type: Number, required: true, min: 0 },
    hasIpAddress: { type: Boolean, required: true },
    suspiciousKeywords: { type: [String], required: true },
    trustedDomainMatch: { type: Boolean, required: true },
  },
  { _id: false }
);

const scanRecordSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    url: {
      type: String,
      required: true,
      trim: true,
      maxlength: 4096,
    },
    prediction: {
      type: String,
      required: true,
      enum: SCAN_CLASSES,
    },
    confidence: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },
    probabilities: {
      type: Map,
      of: Number,
      required: true,
    },
    analysisNote: {
      type: String,
      default: '',
    },
    extractedFeatures: {
      type: Map,
      of: Number,
      required: true,
    },
    lexicalSignals: {
      type: lexicalSignalsSchema,
      default: undefined,
    },
    inferenceTimeMs: {
      type: Number,
      required: true,
      min: 0,
    },
    flagged: {
      type: Boolean,
      default: false,
    },
    flagReason: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    flagStatus: {
      type: String,
      enum: ['none', 'pending', 'reviewed'],
      default: 'none',
    },
    groundTruth: {
      type: String,
      enum: SCAN_CLASSES,
      default: null,
    },
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    toJSON: { flattenMaps: true },
    toObject: { flattenMaps: true },
  }
);

scanRecordSchema.index({ userId: 1, createdAt: -1 });
scanRecordSchema.index({ flagged: 1, flagStatus: 1 });

module.exports = mongoose.model('ScanRecord', scanRecordSchema);
