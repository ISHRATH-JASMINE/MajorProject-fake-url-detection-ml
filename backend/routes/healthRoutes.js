const axios = require('axios');
const express = require('express');
const mongoose = require('mongoose');

const router = express.Router();

router.get('/', async (req, res) => {
  const mongodbHealthy = mongoose.connection.readyState === 1;
  let mlHealthy = false;
  const baseUrl = process.env.ML_SERVICE_URL;

  if (baseUrl) {
    try {
      const response = await axios.get(
        `${baseUrl.replace(/\/+$/, '')}/health`,
        { timeout: 2000 }
      );
      mlHealthy = response.status === 200
        && response.data?.status === 'ok'
        && response.data?.model_loaded === true;
    } catch (error) {
      if (!axios.isAxiosError(error)) {
        throw error;
      }
    }
  }

  const components = {
    mongodb: mongodbHealthy ? 'ok' : 'unavailable',
    ml: mlHealthy ? 'ok' : 'unavailable',
  };
  const healthy = mongodbHealthy && mlHealthy;
  return res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'degraded',
    components,
  });
});

module.exports = router;
