import { Router } from 'express';
import {
  appendDocumentChunks,
  DocumentIndexError,
  finalizeDocumentIndex,
  formatIndexSummary,
  getDocumentIndex,
  startOrCheckDocumentIndex,
} from '../services/documentIndexService.js';

const router = Router();

const MAX_BATCH_CHUNKS = 150;

function validateChunkBatch(chunks) {
  if (!Array.isArray(chunks) || chunks.length === 0) {
    return 'Batch must include a non-empty chunks array.';
  }
  if (chunks.length > MAX_BATCH_CHUNKS) {
    return `Each batch may contain at most ${MAX_BATCH_CHUNKS} chunks.`;
  }

  for (const chunk of chunks) {
    if (
      !chunk ||
      typeof chunk !== 'object' ||
      typeof chunk.chunkId !== 'string' ||
      !chunk.chunkId.trim() ||
      !Number.isInteger(chunk.chunkIndex) ||
      !Number.isInteger(chunk.pageStart) ||
      !Number.isInteger(chunk.pageEnd) ||
      !Array.isArray(chunk.pageNumbers) ||
      typeof chunk.pageLabel !== 'string' ||
      typeof chunk.text !== 'string' ||
      chunk.text.trim().length === 0
    ) {
      return 'Each chunk must contain chunkId, chunkIndex, pageStart, pageEnd, pageNumbers, pageLabel, and non-empty text.';
    }
  }
  return null;
}

router.post('/index/start', async (req, res, next) => {
  try {
    const { documentId, fileName, totalPages, totalChunks } = req.body || {};
    const result = await startOrCheckDocumentIndex({
      documentId,
      fileName,
      totalPages,
      totalChunks,
    });
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    if (error instanceof DocumentIndexError) {
      res.status(error.statusCode).json({
        success: false,
        error: error.message,
        code: error.code,
      });
      return;
    }
    next(error);
  }
});

router.post('/index/batch', (req, res, next) => {
  try {
    const { documentId, chunks } = req.body || {};
    if (typeof documentId !== 'string' || !documentId.trim()) {
      res.status(400).json({
        success: false,
        error: 'documentId is required.',
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    const batchError = validateChunkBatch(chunks);
    if (batchError) {
      res.status(400).json({
        success: false,
        error: batchError,
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    const result = appendDocumentChunks({ documentId, chunks });
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    if (error instanceof DocumentIndexError) {
      res.status(error.statusCode).json({
        success: false,
        error: error.message,
        code: error.code,
      });
      return;
    }
    next(error);
  }
});

router.post('/index/finalize', async (req, res, next) => {
  try {
    const { documentId } = req.body || {};
    if (typeof documentId !== 'string' || !documentId.trim()) {
      res.status(400).json({
        success: false,
        error: 'documentId is required.',
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    const summary = await finalizeDocumentIndex({ documentId });
    res.status(200).json({
      success: true,
      data: summary,
    });
  } catch (error) {
    if (error instanceof DocumentIndexError) {
      res.status(error.statusCode).json({
        success: false,
        error: error.message,
        code: error.code,
      });
      return;
    }
    next(error);
  }
});

router.get('/:documentId', async (req, res, next) => {
  try {
    const record = await getDocumentIndex(req.params.documentId);
    if (!record) {
      res.status(404).json({
        success: false,
        error:
          'Temporary document index not found on the server. Please re-index the PDF.',
        code: 'INDEX_NOT_FOUND',
      });
      return;
    }
    res.status(200).json({
      success: true,
      data: formatIndexSummary(record),
    });
  } catch (error) {
    next(error);
  }
});

export default router;
