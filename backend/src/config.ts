import dotenv from 'dotenv';

dotenv.config();

const port = Number(process.env.PORT ?? 1000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be a valid integer between 1 and 65535');
}

export const config = {
  port,
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:2000,http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  vmsUsername: process.env.VMS_USERNAME || '',
  vmsPassword: process.env.VMS_PASSWORD || '',
  requestTimeoutMs: Number(process.env.REQUEST_TIMEOUT_MS ?? 4500),
};
