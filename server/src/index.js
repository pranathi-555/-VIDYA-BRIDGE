import cors from 'cors';
import express from 'express';
import { env } from './config/env.js';
import documentRoutes from './routes/documentRoutes.js';
import tutorRoutes from './routes/tutorRoutes.js';

const app = express();

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || env.corsOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error('Origin not allowed by CORS'));
    },
    methods: ['GET', 'POST'],
  })
);

app.use(express.json({ limit: env.jsonBodyLimit }));

app.use('/api/documents', documentRoutes);
app.use('/api', tutorRoutes);

app.use('/api', (_req, res) => {
  res.status(404).json({
    success: false,
    error: 'API endpoint not found.',
    code: 'NOT_FOUND',
  });
});

app.use((err, _req, res, _next) => {
  if (err?.type === 'entity.too.large') {
    res.status(413).json({
      success: false,
      error: `Request payload exceeds the ${env.jsonBodyLimit} size limit.`,
      code: 'PAYLOAD_TOO_LARGE',
    });
    return;
  }

  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({
      success: false,
      error: 'Invalid JSON request body.',
      code: 'INVALID_JSON',
    });
    return;
  }

  if (err?.message === 'Origin not allowed by CORS') {
    res.status(403).json({
      success: false,
      error: 'Cross-origin request blocked by CORS policy.',
      code: 'CORS_BLOCKED',
    });
    return;
  }

  res.status(500).json({
    success: false,
    error: 'Internal server error.',
    code: 'INTERNAL_ERROR',
  });
});

app.listen(env.port, () => {
  console.log(
    `VIDYA BRIDGE server listening on http://localhost:${env.port} (model: ${env.geminiModel})`
  );
});
