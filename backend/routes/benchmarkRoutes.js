const axios = require('axios');
const express = require('express');

const HttpError = require('../middleware/httpError');

const router = express.Router();

router.get('/', async (req, res) => {
  const baseUrl = process.env.ML_SERVICE_URL;
  if (!baseUrl) {
    throw new HttpError(503, 'ML service is not configured.');
  }

  try {
    const response = await axios.get(
      `${baseUrl.replace(/\/+$/, '')}/benchmark`,
      { timeout: 30000 }
    );
    return res.json(response.data);
  } catch (error) {
    if (!axios.isAxiosError(error)) {
      throw error;
    }

    console.error('ML benchmark request failed:', error.message);
    const status = error.response?.status
      || (['ECONNABORTED', 'ETIMEDOUT'].includes(error.code) ? 504 : 502);
    throw new HttpError(status, 'ML benchmark request failed.');
  }
});

module.exports = router;
