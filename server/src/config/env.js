import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const rawCorsOrigin = process.env.CORS_ORIGIN || 'http://localhost:5173';

export const env = {
  port: Number(process.env.PORT) || 5000,
  geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
  geminiModel: (process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite-preview').trim(),
  geminiEmbeddingModel: (
    process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001'
  ).trim(),
  embeddingDimensions: Number(process.env.EMBEDDING_DIMENSIONS) || 768,
  geminiTimeoutMs: Number(process.env.GEMINI_TIMEOUT_MS) || 22000,
  corsOrigins: rawCorsOrigin
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  jsonBodyLimit: process.env.JSON_BODY_LIMIT || '2mb',
  indexCacheDir: path.resolve(__dirname, '../../tmp-indexes'),
};
