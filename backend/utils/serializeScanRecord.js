function plainObject(value) {
  if (value instanceof Map) {
    return Object.fromEntries(value);
  }
  return value || {};
}

function serializeScanRecord(record) {
  const value = typeof record.toObject === 'function'
    ? record.toObject({ flattenMaps: true })
    : record;
  const lexicalSignals = value.lexicalSignals && typeof value.lexicalSignals.toObject === 'function'
    ? value.lexicalSignals.toObject()
    : value.lexicalSignals;
  const populatedUser = value.userId && value.userId._id && value.userId.name
    ? {
        id: value.userId._id.toString(),
        name: value.userId.name,
        email: value.userId.email,
      }
    : null;

  return {
    id: value._id.toString(),
    userId: populatedUser
      ? populatedUser.id
      : value.userId
        ? value.userId.toString()
        : null,
    ...(populatedUser ? { user: populatedUser } : {}),
    url: value.url,
    prediction: value.prediction,
    confidence: value.confidence,
    probabilities: plainObject(value.probabilities),
    analysisNote: value.analysisNote || '',
    extractedFeatures: plainObject(value.extractedFeatures),
    ...(lexicalSignals ? { lexicalSignals } : {}),
    inferenceTimeMs: value.inferenceTimeMs,
    flagged: value.flagged,
    flagReason: value.flagReason,
    flagStatus: value.flagStatus,
    groundTruth: value.groundTruth || null,
    createdAt: value.createdAt,
  };
}

module.exports = serializeScanRecord;
