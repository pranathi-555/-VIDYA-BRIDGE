import { Router } from 'express';
import { env } from '../config/env.js';
import {
  generateQuizFromDocument,
  generateTutorResponse,
  TutorServiceError,
} from '../services/geminiService.js';

const router = Router();

const ALLOWED_LANGUAGES = new Set(['English', 'Telugu']);
const ALLOWED_LEVELS = new Set(['Beginner', 'Intermediate', 'Advanced']);
const ALLOWED_QUESTION_TYPES = new Set([
  'Multiple Choice',
  'True/False',
  'Mixed',
]);
const MAX_QUESTION_LENGTH = 4000;
const MAX_DOCUMENT_PAGES = 300;

function validateLanguageAndLevel(body) {
  const language =
    typeof body.language === 'string' ? body.language.trim() : '';
  if (!ALLOWED_LANGUAGES.has(language)) {
    return {
      error: 'Preferred language must be either "English" or "Telugu".',
    };
  }

  const level = typeof body.level === 'string' ? body.level.trim() : '';
  if (!ALLOWED_LEVELS.has(level)) {
    return {
      error:
        'Explanation level must be "Beginner", "Intermediate", or "Advanced".',
    };
  }

  return { language, level };
}

function validateDocumentPayload(rawDocument, { required = false } = {}) {
  if (rawDocument === undefined || rawDocument === null) {
    if (required) {
      return {
        error: 'An extracted PDF document is required to generate a quiz.',
      };
    }
    return { document: null };
  }

  if (typeof rawDocument !== 'object' || Array.isArray(rawDocument)) {
    return { error: 'Document payload must be an object when provided.' };
  }

  const { fileName, pages } = rawDocument;
  if (!Array.isArray(pages)) {
    return { error: 'Document payload must include a pages array.' };
  }

  if (pages.length > MAX_DOCUMENT_PAGES) {
    return {
      error: `Document exceeds the maximum of ${MAX_DOCUMENT_PAGES} pages per request.`,
    };
  }

  const normalizedPages = [];
  for (const page of pages) {
    if (
      !page ||
      typeof page !== 'object' ||
      !Number.isInteger(page.pageNumber) ||
      page.pageNumber < 1 ||
      typeof page.text !== 'string'
    ) {
      return {
        error:
          'Each document page must include a positive integer pageNumber and text string.',
      };
    }
    normalizedPages.push({
      pageNumber: page.pageNumber,
      text: page.text,
    });
  }

  if (
    required &&
    !normalizedPages.some((page) => page.text.trim().length > 0)
  ) {
    return {
      error:
        'The uploaded PDF has no selectable text. Please upload a text-based PDF to generate a quiz.',
    };
  }

  return {
    document: {
      fileName:
        typeof fileName === 'string' && fileName.trim()
          ? fileName.trim().slice(0, 255)
          : 'Uploaded PDF',
      pages: normalizedPages,
    },
  };
}

function validateTutorPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Request body must be a JSON object.' };
  }

  const rawQuestion = body.question;
  if (typeof rawQuestion !== 'string' || rawQuestion.trim().length === 0) {
    return { error: 'Please provide a non-empty student question.' };
  }

  const question = rawQuestion.trim();
  if (question.length > MAX_QUESTION_LENGTH) {
    return {
      error: `Question is too long (${question.length} characters). Maximum allowed is ${MAX_QUESTION_LENGTH} characters.`,
    };
  }

  const langLevel = validateLanguageAndLevel(body);
  if (langLevel.error) return { error: langLevel.error };

  const documentId =
    typeof body.documentId === 'string' && body.documentId.trim()
      ? body.documentId.trim()
      : null;

  const docCheck = validateDocumentPayload(body.document, { required: false });
  if (docCheck.error) return { error: docCheck.error };

  return {
    value: {
      question,
      language: langLevel.language,
      level: langLevel.level,
      documentId,
      document: docCheck.document,
    },
  };
}

function validateQuizPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Request body must be a JSON object.' };
  }

  const langLevel = validateLanguageAndLevel(body);
  if (langLevel.error) return { error: langLevel.error };

  const documentId =
    typeof body.documentId === 'string' && body.documentId.trim()
      ? body.documentId.trim()
      : null;

  let docCheck = { document: null };
  if (!documentId) {
    docCheck = validateDocumentPayload(body.document, { required: true });
    if (docCheck.error) return { error: docCheck.error };
  }

  const questionType =
    typeof body.questionType === 'string' && body.questionType.trim()
      ? body.questionType.trim()
      : 'Multiple Choice';
  if (!ALLOWED_QUESTION_TYPES.has(questionType)) {
    return {
      error:
        'questionType must be "Multiple Choice", "True/False", or "Mixed".',
    };
  }

  const count =
    body.count !== undefined ? Number(body.count) : 5;
  if (!Number.isInteger(count) || count < 1 || count > 10) {
    return { error: 'Batch question count must be an integer between 1 and 10.' };
  }

  const sectionIndex =
    body.sectionIndex !== undefined ? Number(body.sectionIndex) : 0;
  if (!Number.isInteger(sectionIndex) || sectionIndex < 0 || sectionIndex > 30) {
    return { error: 'sectionIndex must be an integer between 0 and 30.' };
  }

  const totalSections =
    body.totalSections !== undefined ? Number(body.totalSections) : 1;
  if (!Number.isInteger(totalSections) || totalSections < 1 || totalSections > 30) {
    return { error: 'totalSections must be an integer between 1 and 30.' };
  }

  const excludeChunkIds = Array.isArray(body.excludeChunkIds)
    ? body.excludeChunkIds
        .filter((id) => typeof id === 'string' && id.trim().length > 0)
        .map((id) => id.trim().slice(0, 120))
        .slice(0, 300)
    : [];

  const previousQuestions = Array.isArray(body.previousQuestions)
    ? body.previousQuestions
        .filter((q) => typeof q === 'string' && q.trim().length > 0)
        .map((q) => q.trim().slice(0, 250))
        .slice(0, 60)
    : [];

  return {
    value: {
      language: langLevel.language,
      level: langLevel.level,
      questionType,
      count,
      sectionIndex,
      totalSections,
      excludeChunkIds,
      documentId,
      document: docCheck.document,
      previousQuestions,
    },
  };
}

router.get('/health', (_req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'vidya-bridge-server',
    model: env.geminiModel,
    geminiConfigured: Boolean(env.geminiApiKey),
    timestamp: new Date().toISOString(),
  });
});

router.post('/tutor', async (req, res, next) => {
  const validation = validateTutorPayload(req.body);
  if (validation.error) {
    res.status(400).json({
      success: false,
      error: validation.error,
      code: 'VALIDATION_ERROR',
    });
    return;
  }

  try {
    const result = await generateTutorResponse(validation.value);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    if (error instanceof TutorServiceError) {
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

router.post('/quiz', async (req, res, next) => {
  const validation = validateQuizPayload(req.body);
  if (validation.error) {
    res.status(400).json({
      success: false,
      error: validation.error,
      code: 'VALIDATION_ERROR',
    });
    return;
  }

  try {
    const result = await generateQuizFromDocument(validation.value);
    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    if (error instanceof TutorServiceError) {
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

export default router;
