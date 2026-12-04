require('dotenv').config();

const connectDatabase = require('./config/database');
const app = require('./app');

function validateEnvironment() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be set to a random value of at least 32 characters.');
  }
  if (!process.env.ML_SERVICE_URL) {
    throw new Error('ML_SERVICE_URL must be set.');
  }
  new URL(process.env.ML_SERVICE_URL);
}

async function startServer() {
  validateEnvironment();
  await connectDatabase();

  const port = Number(process.env.PORT || 5000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be a valid TCP port.');
  }

  return app.listen(port, () => {
    console.log(`Backend listening on port ${port}`);
  });
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error('Backend startup failed:', error);
    process.exitCode = 1;
  });
}

module.exports = { app, startServer };
