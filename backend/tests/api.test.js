require('dotenv').config();

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const http = require('node:http');
const { after, afterEach, before, describe, test } = require('node:test');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const request = require('supertest');

process.env.JWT_SECRET = 'api-integration-test-secret-not-for-production';
process.env.ML_SERVICE_URL ||= 'http://127.0.0.1:0';

const app = require('../app');
const ScanRecord = require('../models/ScanRecord');
const User = require('../models/User');

const JWT_SECRET = process.env.JWT_SECRET;
const testUserIds = new Set();
let mongoServer;
let mlServer;

function createPrediction(url) {
  const parsedUrl = new URL(url);
  return {
    url,
    prediction: 'phishing',
    confidence: 97,
    probabilities: {
      benign: 1,
      defacement: 1,
      malware: 1,
      phishing: 97,
    },
    analysis_note: 'Root domain does not match the curated allowlist. The URL structure was evaluated by the ML model.',
    extracted_features: Object.fromEntries(
      Array.from({ length: 27 }, (_, index) => [`feature_${index + 1}`, index])
    ),
    inference_time_ms: 4.2,
    lexical_signals: {
      url_length: url.length,
      hostname_length: parsedUrl.hostname.length,
      subdomain_count: Math.max(0, parsedUrl.hostname.split('.').length - 2),
      digit_count: (url.match(/\d/g) || []).length,
      special_char_count: (url.match(/[^a-zA-Z0-9]/g) || []).length,
      has_ip_address: false,
      suspicious_keywords: ['login'],
      trusted_domain_match: false,
    },
  };
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('error', reject);
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (error) {
        reject(error);
      }
    });
  });
}

function startMlStub() {
  mlServer = http.createServer(async (req, res) => {
    try {
      if (req.method === 'GET' && req.url === '/health') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ status: 'ok', model_loaded: true }));
        return;
      }
      if (req.method !== 'POST') {
        res.writeHead(404);
        res.end();
        return;
      }

      const body = await readJsonBody(req);
      let payload;
      if (req.url === '/predict') {
        payload = createPrediction(body.url);
      } else if (req.url === '/predict/batch') {
        payload = { results: body.urls.map(createPrediction) };
      } else {
        res.writeHead(404);
        res.end();
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(payload));
    } catch (error) {
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: error.message }));
    }
  });

  return new Promise((resolve, reject) => {
    mlServer.once('error', reject);
    mlServer.listen(0, '127.0.0.1', () => {
      const { port } = mlServer.address();
      process.env.ML_SERVICE_URL = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
}

async function registerUser(label) {
  const response = await request(app)
    .post('/api/auth/register')
    .send({
      name: `API Test ${label}`,
      email: `api-test-${label}-${randomUUID()}@example.test`,
      password: 'Test-password-123',
    });

  assert.equal(response.status, 201);
  testUserIds.add(response.body.user.id);
  return response.body;
}

async function createScan(token, url) {
  return request(app)
    .post('/api/scans/analyze')
    .set('Authorization', `Bearer ${token}`)
    .send({ url });
}

describe('backend API integration', { concurrency: false }, () => {
  before(async () => {
    const testMongoUri = process.env.TEST_MONGODB_URI;
    if (testMongoUri) {
      const databaseName = new URL(testMongoUri).pathname.replace(/^\/+/, '').split('/')[0];
      if (!databaseName || !/test/i.test(databaseName)) {
        throw new Error('TEST_MONGODB_URI must point to a database with "test" in its name.');
      }
    } else {
      mongoServer = await MongoMemoryServer.create({
        instance: { dbName: 'fake_url_detection_test' },
      });
    }

    await mongoose.connect(
      testMongoUri || mongoServer.getUri('fake_url_detection_test')
    );
    await Promise.all([User.init(), ScanRecord.init()]);
    await startMlStub();
  });

  afterEach(async () => {
    const userIds = [...testUserIds];
    if (userIds.length) {
      await ScanRecord.deleteMany({ userId: { $in: userIds } });
      await User.deleteMany({ _id: { $in: userIds } });
    }
    testUserIds.clear();
  });

  after(async () => {
    if (mlServer?.listening) {
      await new Promise((resolve, reject) => {
        mlServer.close((error) => (error ? reject(error) : resolve()));
      });
    }
    await mongoose.disconnect();
    if (mongoServer) {
      await mongoServer.stop();
    }
  });

  test('registration and login return verifiable JWTs', async () => {
    const registration = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'API Test Login',
        email: `api-test-login-${randomUUID()}@example.test`,
        password: 'Test-password-123',
      });

    assert.equal(registration.status, 201);
    testUserIds.add(registration.body.user.id);
    assert.equal(jwt.verify(registration.body.token, JWT_SECRET).sub, registration.body.user.id);

    const login = await request(app)
      .post('/api/auth/login')
      .send({
        email: registration.body.user.email,
        password: 'Test-password-123',
      });

    assert.equal(login.status, 200);
    assert.equal(jwt.verify(login.body.token, JWT_SECRET).sub, registration.body.user.id);
  });

  test('authenticated single scan is saved to the user history', async () => {
    const account = await registerUser('scan');
    const url = 'https://secure-login.example.test/verify';
    const scan = await createScan(account.token, url);

    assert.equal(scan.status, 201);
    assert.equal(scan.body.url, url);
    assert.equal(scan.body.userId, account.user.id);
    assert.equal(
      scan.body.analysisNote,
      'Root domain does not match the curated allowlist. The URL structure was evaluated by the ML model.'
    );

    const history = await request(app)
      .get('/api/scans/history')
      .set('Authorization', `Bearer ${account.token}`);

    assert.equal(history.status, 200);
    assert.equal(history.body.total, 1);
    assert.equal(history.body.items.length, 1);
    assert.equal(history.body.scans[0].id, scan.body.id);
  });

  test('batch scans reject requests above 500 URLs', async () => {
    const response = await request(app)
      .post('/api/scans/batch')
      .send({ urls: Array.from({ length: 501 }, (_, index) => `https://example.test/${index}`) });

    assert.equal(response.status, 400);
    assert.match(response.body.error, /at most 500 URLs/);
  });

  test('users can submit an incorrect-prediction report', async () => {
    const account = await registerUser('report');
    const scan = await createScan(account.token, 'https://reported.example.test/login');
    assert.equal(scan.status, 201);

    const report = await request(app)
      .patch(`/api/scans/${scan.body.id}/flag`)
      .set('Authorization', `Bearer ${account.token}`)
      .send({ reason: 'This URL is a false positive.' });

    assert.equal(report.status, 200);
    assert.equal(report.body.flagged, true);
    assert.equal(report.body.flagStatus, 'pending');
    assert.equal(report.body.flagReason, 'This URL is a false positive.');
  });

  test('non-admin users are forbidden and admins can resolve reports', async () => {
    const account = await registerUser('review');
    const forbidden = await request(app)
      .get('/api/admin/scans')
      .set('Authorization', `Bearer ${account.token}`);
    assert.equal(forbidden.status, 403);

    const scan = await createScan(account.token, 'https://review.example.test/login');
    const report = await request(app)
      .patch(`/api/scans/${scan.body.id}/flag`)
      .set('Authorization', `Bearer ${account.token}`)
      .send({ reason: 'Please review this classification.' });
    assert.equal(report.status, 200);

    const adminPassword = 'Admin-password-123';
    const admin = await User.create({
      name: 'API Test Admin',
      email: `api-test-admin-${randomUUID()}@example.test`,
      password: await bcrypt.hash(adminPassword, 4),
      role: 'admin',
    });
    testUserIds.add(admin._id.toString());

    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: admin.email, password: adminPassword });
    assert.equal(adminLogin.status, 200);

    const resolution = await request(app)
      .patch(`/api/admin/scans/${scan.body.id}/resolve`)
      .set('Authorization', `Bearer ${adminLogin.body.token}`)
      .send({ groundTruth: 'benign' });

    assert.equal(resolution.status, 200);
    assert.equal(resolution.body.scan.flagStatus, 'reviewed');
    assert.equal(resolution.body.scan.groundTruth, 'benign');

    const selfDelete = await request(app)
      .delete(`/api/admin/users/${admin._id}`)
      .set('Authorization', `Bearer ${adminLogin.body.token}`);
    assert.equal(selfDelete.status, 400);
    assert.deepEqual(selfDelete.body, { message: 'Cannot delete your own admin account' });

    const deleteUser = await request(app)
      .delete(`/api/admin/users/${account.user.id}`)
      .set('Authorization', `Bearer ${adminLogin.body.token}`);
    assert.equal(deleteUser.status, 200);
    assert.deepEqual(deleteUser.body, { message: 'User removed' });
    assert.equal(await User.exists({ _id: account.user.id }), null);
    assert.ok(await User.exists({ _id: admin._id }));
    assert.ok(await ScanRecord.exists({ _id: scan.body.id }));
  });
});
