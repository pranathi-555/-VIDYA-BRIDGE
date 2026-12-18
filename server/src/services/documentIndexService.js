import fs from 'node:fs/promises';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';

const FULL_EMBEDDING_CHUNK_LIMIT = 100;
const EMBED_BATCH_SIZE = 40;
const HYBRID_CANDIDATE_POOL = 20;
const SEMANTIC_RELEVANCE_THRESHOLD = 0.48;

const STOP_WORDS = new Set([
  'the', 'is', 'are', 'was', 'were', 'am', 'be', 'been', 'being',
  'a', 'an', 'and', 'or', 'but', 'if', 'in', 'on', 'at', 'to',
  'for', 'of', 'with', 'by', 'from', 'as', 'into', 'about', 'what',
  'which', 'who', 'whom', 'whose', 'when', 'where', 'why', 'how',
  'do', 'does', 'did', 'can', 'could', 'would', 'should', 'will',
  'my', 'your', 'our', 'their', 'this', 'that', 'these', 'those',
  'me', 'you', 'it', 'its', 'explain', 'tell', 'give', 'example',
  'say', 'mean', 'define', 'describe', 'notes', 'pdf', 'document',
]);

const memoryIndexes = new Map();
const stagingSessions = new Map();

let cachedEmbedClient = null;
let cachedEmbedKey = '';

function getEmbedClient() {
  if (!cachedEmbedClient || cachedEmbedKey !== env.geminiApiKey) {
    cachedEmbedClient = new GoogleGenAI({ apiKey: env.geminiApiKey });
    cachedEmbedKey = env.geminiApiKey;
  }
  return cachedEmbedClient;
}

export class DocumentIndexError extends Error {
  constructor(message, statusCode = 400, code = 'DOCUMENT_INDEX_ERROR') {
    super(message);
    this.name = 'DocumentIndexError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

function safeDocId(documentId) {
  return String(documentId || '').replace(/[^a-zA-Z0-9_-]/g, '');
}

function getCacheFilePath(documentId) {
  return path.join(env.indexCacheDir, `${safeDocId(documentId)}.json`);
}

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
}

function isBroadDocumentQuery(question) {
  const lower = String(question || '').toLowerCase();
  return (
    /\b(pdf|document|notes|chapter|textbook|book|uploaded|summary|summarize|overview|key concepts|revision)\b/.test(
      lower
    ) || /(నోట్స్|పిడిఎఫ్|సారాంశం|పాఠం|పుస్తకం|పేజీ)/.test(question)
  );
}

function extractExplicitPages(question) {
  const requested = new Set();
  const pageRegex = /\b(?:page|pages|pg|p\.)\s*(\d{1,5})(?:\s*[-–to]+\s*(\d{1,5}))?/gi;
  let match;
  while ((match = pageRegex.exec(String(question || ''))) !== null) {
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;
    if (Number.isInteger(start) && Number.isInteger(end) && end >= start) {
      for (let p = start; p <= Math.min(end, start + 5); p += 1) {
        requested.add(p);
      }
    }
  }
  return requested;
}

function buildBm25Stats(chunks) {
  const docFreq = new Map();
  let totalTokens = 0;

  const chunkEntries = chunks.map((chunk) => {
    const tokens = tokenize(chunk.text);
    const tf = new Map();
    for (const token of tokens) {
      tf.set(token, (tf.get(token) || 0) + 1);
    }
    for (const uniqueTerm of tf.keys()) {
      docFreq.set(uniqueTerm, (docFreq.get(uniqueTerm) || 0) + 1);
    }
    totalTokens += tokens.length;
    return {
      chunkId: chunk.chunkId,
      length: tokens.length,
      tf,
    };
  });

  const avgDocLen = chunks.length > 0 ? totalTokens / chunks.length : 1;

  return {
    docFreq,
    avgDocLen,
    chunkEntries,
  };
}

function scoreBm25(queryTokens, bm25Stats, chunks) {
  const N = chunks.length;
  const k1 = 1.5;
  const b = 0.75;
  const avgLen = bm25Stats.avgDocLen || 1;

  return chunks.map((chunk, idx) => {
    const entry = bm25Stats.chunkEntries[idx];
    const docLen = entry.length || 1;
    let score = 0;
    let matchedTerms = 0;

    for (const qTerm of queryTokens) {
      const df = bm25Stats.docFreq.get(qTerm) || 0;
      const tf = entry.tf.get(qTerm) || 0;
      if (tf > 0) {
        matchedTerms += 1;
        const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
        const denom = tf + k1 * (1 - b + b * (docLen / avgLen));
        score += idf * ((tf * (k1 + 1)) / denom);
      }
    }

    return {
      idx,
      chunk,
      bm25Score: score,
      matchedTerms,
    };
  });
}

function cosineSimilarity(vecA, vecB) {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length !== vecB.length) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i += 1) {
    const a = vecA[i];
    const b = vecB[i];
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

async function embedTextsBatch(texts, taskType) {
  if (!env.geminiApiKey) {
    throw new Error('GEMINI_API_KEY is not configured');
  }
  if (!Array.isArray(texts) || texts.length === 0) {
    return [];
  }

  const ai = getEmbedClient();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), env.geminiTimeoutMs);

  try {
    const res = await ai.models.embedContent({
      model: env.geminiEmbeddingModel,
      contents: texts,
      config: {
        taskType,
        outputDimensionality: env.embeddingDimensions,
        abortSignal: controller.signal,
      },
    });

    const vectors = (res?.embeddings || []).map((item) => item?.values || null);
    if (vectors.length !== texts.length || vectors.some((v) => !Array.isArray(v))) {
      throw new Error('Embedding response was incomplete.');
    }
    return vectors;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function persistIndexToDisk(record) {
  try {
    await fs.mkdir(env.indexCacheDir, { recursive: true });
    const serializable = {
      documentId: record.documentId,
      fileName: record.fileName,
      totalPages: record.totalPages,
      totalChunks: record.chunks.length,
      retrievalMode: record.retrievalMode,
      embeddingModel: record.embeddingModel,
      embeddingNote: record.embeddingNote,
      indexedAt: record.indexedAt,
      chunks: record.chunks,
    };
    await fs.writeFile(
      getCacheFilePath(record.documentId),
      JSON.stringify(serializable),
      'utf8'
    );
  } catch {
    // Disk cache persistence is best-effort; in-memory index remains active.
  }
}

async function loadIndexFromDisk(documentId) {
  const safeId = safeDocId(documentId);
  if (!safeId) return null;
  try {
    const raw = await fs.readFile(getCacheFilePath(safeId), 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.chunks) || parsed.chunks.length === 0) {
      return null;
    }
    const bm25Stats = buildBm25Stats(parsed.chunks);
    const record = {
      ...parsed,
      bm25Stats,
    };
    memoryIndexes.set(safeId, record);
    return record;
  } catch {
    return null;
  }
}

export async function getDocumentIndex(documentId) {
  const safeId = safeDocId(documentId);
  if (!safeId) return null;
  if (memoryIndexes.has(safeId)) {
    return memoryIndexes.get(safeId);
  }
  return loadIndexFromDisk(safeId);
}

export function formatIndexSummary(record) {
  return {
    documentId: record.documentId,
    fileName: record.fileName,
    totalPages: record.totalPages,
    totalChunks: record.chunks.length,
    embeddedChunks: record.chunks.filter((c) => Array.isArray(c.embedding)).length,
    retrievalMode: record.retrievalMode,
    embeddingModel: record.embeddingModel,
    embeddingNote: record.embeddingNote,
    indexedAt: record.indexedAt,
  };
}

export async function startOrCheckDocumentIndex({
  documentId,
  fileName,
  totalPages,
  totalChunks,
}) {
  const safeId = safeDocId(documentId);
  if (!safeId) {
    throw new DocumentIndexError('A valid documentId is required.', 400, 'INVALID_DOC_ID');
  }

  const existing = await getDocumentIndex(safeId);
  if (existing) {
    return {
      alreadyIndexed: true,
      index: formatIndexSummary(existing),
    };
  }

  stagingSessions.set(safeId, {
    documentId: safeId,
    fileName: String(fileName || 'Uploaded PDF').slice(0, 255),
    totalPages: Number(totalPages) || 1,
    expectedChunks: Number(totalChunks) || 0,
    chunks: [],
    seenChunkIds: new Set(),
    createdAt: Date.now(),
  });

  return {
    alreadyIndexed: false,
    documentId: safeId,
  };
}

export function appendDocumentChunks({ documentId, chunks }) {
  const safeId = safeDocId(documentId);
  const session = stagingSessions.get(safeId);
  if (!session) {
    throw new DocumentIndexError(
      'Indexing session not found or expired. Please restart document indexing.',
      404,
      'INDEX_SESSION_NOT_FOUND'
    );
  }

  for (const chunk of chunks) {
    if (session.seenChunkIds.has(chunk.chunkId)) continue;
    session.seenChunkIds.add(chunk.chunkId);
    session.chunks.push({
      documentId: safeId,
      chunkId: chunk.chunkId,
      chunkIndex: chunk.chunkIndex,
      pageStart: chunk.pageStart,
      pageEnd: chunk.pageEnd,
      pageNumbers: chunk.pageNumbers,
      pageLabel: chunk.pageLabel,
      tokenCount: chunk.tokenCount,
      text: chunk.text,
      embedding: null,
    });
  }

  return {
    documentId: safeId,
    receivedChunks: session.chunks.length,
  };
}

export async function finalizeDocumentIndex({ documentId }) {
  const safeId = safeDocId(documentId);
  const existing = await getDocumentIndex(safeId);
  if (existing && !stagingSessions.has(safeId)) {
    return formatIndexSummary(existing);
  }

  const session = stagingSessions.get(safeId);
  if (!session) {
    throw new DocumentIndexError(
      'Indexing session not found or expired. Please restart document indexing.',
      404,
      'INDEX_SESSION_NOT_FOUND'
    );
  }

  if (session.chunks.length === 0) {
    stagingSessions.delete(safeId);
    throw new DocumentIndexError(
      'Cannot finalize index with zero text chunks.',
      400,
      'EMPTY_CHUNKS'
    );
  }

  session.chunks.sort((a, b) => a.chunkIndex - b.chunkIndex);
  const bm25Stats = buildBm25Stats(session.chunks);

  let retrievalMode = 'keyword-bm25';
  let embeddingModel = null;
  let embeddingNote = '';

  if (session.chunks.length <= FULL_EMBEDDING_CHUNK_LIMIT) {
    try {
      for (let i = 0; i < session.chunks.length; i += EMBED_BATCH_SIZE) {
        const slice = session.chunks.slice(i, i + EMBED_BATCH_SIZE);
        const vectors = await embedTextsBatch(
          slice.map((c) => c.text),
          'RETRIEVAL_DOCUMENT'
        );
        for (let j = 0; j < slice.length; j += 1) {
          slice[j].embedding = vectors[j];
        }
      }
      retrievalMode = 'semantic-embeddings';
      embeddingModel = env.geminiEmbeddingModel;
      embeddingNote = `Full semantic embedding index (${session.chunks.length} chunks).`;
    } catch {
      retrievalMode = 'keyword-bm25';
      embeddingModel = null;
      embeddingNote =
        'Keyword-based retrieval (BM25) active because semantic embeddings could not be generated right now.';
    }
  } else {
    // 1,000+ page textbook strategy: full BM25 index across all chunks + on-demand Gemini semantic reranking.
    retrievalMode = 'hybrid-bm25-semantic';
    embeddingModel = env.geminiEmbeddingModel;
    embeddingNote = `Large-document hybrid index (${session.chunks.length} chunks): BM25 pre-filtering + on-demand ${env.geminiEmbeddingModel} semantic reranking.`;
  }

  const record = {
    documentId: safeId,
    fileName: session.fileName,
    totalPages: session.totalPages,
    chunks: session.chunks,
    bm25Stats,
    retrievalMode,
    embeddingModel,
    embeddingNote,
    indexedAt: new Date().toISOString(),
  };

  memoryIndexes.set(safeId, record);
  stagingSessions.delete(safeId);
  await persistIndexToDisk(record);

  return formatIndexSummary(record);
}

/**
 * Retrieve the top 3-5 most relevant chunks for a student's question.
 * Supports optional excludeChunkIds and chunkRange [startIdx, endIdx] for section-scoped retrieval.
 */
export async function retrieveRelevantChunks({
  documentId,
  query,
  topK = 4,
  excludeChunkIds = [],
  chunkRange = null,
}) {
  const record = await getDocumentIndex(documentId);
  if (!record) {
    throw new DocumentIndexError(
      'The temporary document index was not found on the server (for example, after a backend restart). Please re-index the loaded PDF.',
      404,
      'INDEX_NOT_FOUND'
    );
  }

  const start = performance.now();
  const explicitPages = extractExplicitPages(query);
  const queryTokens = tokenize(query);
  const broadQuery = isBroadDocumentQuery(query);
  const excludeSet = new Set(Array.isArray(excludeChunkIds) ? excludeChunkIds : []);

  const rangeStart = Array.isArray(chunkRange) ? Math.max(0, chunkRange[0]) : 0;
  const rangeEnd = Array.isArray(chunkRange)
    ? Math.min(record.chunks.length - 1, chunkRange[1])
    : record.chunks.length - 1;

  // 1. Always score explicit page requests & BM25 across all chunks (fast even on 2,000+ chunks).
  const allBm25Scored = scoreBm25(queryTokens, record.bm25Stats, record.chunks);
  const bm25Scored = allBm25Scored.filter(
    ({ idx, chunk }) =>
      idx >= rangeStart && idx <= rangeEnd && !excludeSet.has(chunk.chunkId)
  );

  if (bm25Scored.length === 0) {
    return {
      documentName: record.fileName,
      retrievalMode: record.retrievalMode,
      hasRelevantMatch: false,
      chunks: [],
      retrievalMs: Math.round(performance.now() - start),
    };
  }

  if (explicitPages.size > 0) {
    const pageMatches = bm25Scored
      .filter(({ chunk }) =>
        chunk.pageNumbers.some((p) => explicitPages.has(p))
      )
      .sort((a, b) => b.bm25Score - a.bm25Score || a.chunk.pageStart - b.chunk.pageStart)
      .slice(0, topK);

    if (pageMatches.length > 0) {
      return {
        documentName: record.fileName,
        retrievalMode: record.retrievalMode,
        hasRelevantMatch: true,
        chunks: pageMatches.map((item) => ({
          ...item.chunk,
          score: Number((item.bm25Score + 1).toFixed(4)),
        })),
        retrievalMs: Math.round(performance.now() - start),
      };
    }
  }

  if (broadQuery && queryTokens.length <= 2) {
    const step = Math.max(1, Math.floor(bm25Scored.length / topK));
    const sampled = [];
    for (let i = 0; i < bm25Scored.length && sampled.length < topK; i += step) {
      sampled.push({
        ...bm25Scored[i].chunk,
        score: 1,
      });
    }
    return {
      documentName: record.fileName,
      retrievalMode: record.retrievalMode,
      hasRelevantMatch: true,
      chunks: sampled,
      retrievalMs: Math.round(performance.now() - start),
    };
  }

  // 2. Semantic / Hybrid Retrieval when embeddings are configured & available.
  const canTrySemantic =
    record.retrievalMode === 'semantic-embeddings' ||
    record.retrievalMode === 'hybrid-bm25-semantic';

  if (canTrySemantic && env.geminiApiKey) {
    try {
      let candidates;
      if (record.retrievalMode === 'semantic-embeddings') {
        candidates = bm25Scored;
      } else {
        // Hybrid large-document pool: top BM25 candidates (or evenly spaced if BM25 had few hits).
        const sortedByBm25 = [...bm25Scored].sort(
          (a, b) => b.bm25Score - a.bm25Score
        );
        const positiveHits = sortedByBm25.filter((item) => item.bm25Score > 0);
        if (positiveHits.length >= 5) {
          candidates = positiveHits.slice(0, HYBRID_CANDIDATE_POOL);
        } else {
          const chosenIds = new Set(positiveHits.map((i) => i.idx));
          candidates = [...positiveHits];
          const sampleCount = Math.min(
            HYBRID_CANDIDATE_POOL - candidates.length,
            bm25Scored.length
          );
          if (sampleCount > 0) {
            const step = Math.max(1, Math.floor(bm25Scored.length / sampleCount));
            for (
              let i = 0;
              i < bm25Scored.length && candidates.length < HYBRID_CANDIDATE_POOL;
              i += step
            ) {
              const item = bm25Scored[i];
              if (!chosenIds.has(item.idx)) {
                chosenIds.add(item.idx);
                candidates.push(item);
              }
            }
          }
        }
      }

      // Embed any candidate chunks not yet cached + the query itself.
      const unembedded = candidates.filter((item) => !Array.isArray(item.chunk.embedding));
      const textsToEmbed = [query, ...unembedded.map((item) => item.chunk.text)];
      const vectors = await embedTextsBatch(textsToEmbed, 'RETRIEVAL_QUERY');
      const queryVector = vectors[0];

      if (unembedded.length > 0) {
        for (let i = 0; i < unembedded.length; i += 1) {
          unembedded[i].chunk.embedding = vectors[i + 1];
        }
        // Persist newly cached chunk vectors asynchronously (best-effort).
        persistIndexToDisk(record);
      }

      const ranked = candidates
        .map((item) => {
          const cosine = cosineSimilarity(queryVector, item.chunk.embedding);
          const lexicalBonus = item.bm25Score > 0 ? Math.min(0.15, item.bm25Score * 0.03) : 0;
          return {
            ...item,
            cosine,
            combinedScore: cosine + lexicalBonus,
          };
        })
        .sort((a, b) => b.combinedScore - a.combinedScore);

      const topChunks = ranked.slice(0, topK);
      const best = topChunks[0];
      const hasLexicalHit = topChunks.some((item) => item.matchedTerms > 0);
      const hasRelevantMatch =
        Boolean(best) &&
        (best.cosine >= SEMANTIC_RELEVANCE_THRESHOLD || hasLexicalHit || broadQuery);

      if (!hasRelevantMatch) {
        return {
          documentName: record.fileName,
          retrievalMode: record.retrievalMode,
          hasRelevantMatch: false,
          chunks: [],
          retrievalMs: Math.round(performance.now() - start),
        };
      }

      // Filter out clearly irrelevant tail chunks when one chunk matched strongly.
      const filtered = topChunks.filter(
        (item, idx) =>
          idx === 0 ||
          item.cosine >= SEMANTIC_RELEVANCE_THRESHOLD - 0.05 ||
          item.matchedTerms > 0
      );

      return {
        documentName: record.fileName,
        retrievalMode: record.retrievalMode,
        hasRelevantMatch: true,
        chunks: filtered.map((item) => ({
          ...item.chunk,
          score: Number(item.combinedScore.toFixed(4)),
          cosine: Number(item.cosine.toFixed(4)),
        })),
        retrievalMs: Math.round(performance.now() - start),
      };
    } catch {
      // Fall through honestly to keyword BM25 if embedding API fails or rate-limits.
    }
  }

  // 3. Pure Keyword BM25 retrieval (honestly labeled 'keyword-bm25').
  const bm25Hits = bm25Scored
    .filter((item) => item.bm25Score > 0)
    .sort((a, b) => b.bm25Score - a.bm25Score)
    .slice(0, topK);

  if (bm25Hits.length === 0) {
    if (broadQuery) {
      const sampled = record.chunks.slice(0, topK).map((chunk) => ({
        ...chunk,
        score: 0.5,
      }));
      return {
        documentName: record.fileName,
        retrievalMode: 'keyword-bm25',
        hasRelevantMatch: true,
        chunks: sampled,
        retrievalMs: Math.round(performance.now() - start),
      };
    }

    return {
      documentName: record.fileName,
      retrievalMode: 'keyword-bm25',
      hasRelevantMatch: false,
      chunks: [],
      retrievalMs: Math.round(performance.now() - start),
    };
  }

  return {
    documentName: record.fileName,
    retrievalMode: 'keyword-bm25',
    hasRelevantMatch: true,
    chunks: bm25Hits.map((item) => ({
      ...item.chunk,
      score: Number(item.bm25Score.toFixed(4)),
    })),
    retrievalMs: Math.round(performance.now() - start),
  };
}

function buildSectionSeedQuery(chunks, level) {
  const termCounts = new Map();
  for (let i = 0; i < chunks.length; i += Math.max(1, Math.floor(chunks.length / 8))) {
    for (const token of tokenize(chunks[i].text)) {
      if (token.length >= 4 && !/^\d+$/.test(token)) {
        termCounts.set(token, (termCounts.get(token) || 0) + 1);
      }
    }
  }
  const topTerms = [...termCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([term]) => term);

  const levelCue = {
    Beginner: 'fundamental definitions basic principles laws',
    Intermediate: 'equations mechanisms relationships practical circuits analysis',
    Advanced: 'complex analysis theorems design applications derivations',
  }[level] || 'concepts explanations';

  return `${levelCue} ${topTerms.join(' ')}`.trim();
}

/**
 * Retrieve 3-5 diverse chunks from a specific section of the indexed textbook
 * using the Hybrid BM25 + Semantic retrieval pipeline.
 */
export async function selectQuizChunks({
  documentId,
  count = 4,
  sectionIndex = 0,
  totalSections = 1,
  level = 'Intermediate',
  excludeChunkIds = [],
  previousQuestions = [],
}) {
  const record = await getDocumentIndex(documentId);
  if (!record) {
    throw new DocumentIndexError(
      'The temporary document index was not found on the server (for example, after a backend restart). Please re-index the loaded PDF.',
      404,
      'INDEX_NOT_FOUND'
    );
  }

  const total = record.chunks.length;
  const safeTotalSections = Math.max(1, Math.min(total, totalSections));
  const safeSection = ((sectionIndex % safeTotalSections) + safeTotalSections) % safeTotalSections;
  const excludeSet = new Set(Array.isArray(excludeChunkIds) ? excludeChunkIds : []);

  const rangeStart = Math.floor((safeSection * total) / safeTotalSections);
  const rangeEnd = Math.max(
    rangeStart,
    Math.floor(((safeSection + 1) * total) / safeTotalSections) - 1
  );

  const sectionSlice = record.chunks.slice(rangeStart, rangeEnd + 1);
  const seedQuery = buildSectionSeedQuery(
    sectionSlice.length > 0 ? sectionSlice : record.chunks,
    level
  );

  const retrieved = await retrieveRelevantChunks({
    documentId,
    query: seedQuery,
    topK: Math.min(5, Math.max(3, count)),
    excludeChunkIds,
    chunkRange: total > count * 2 ? [rangeStart, rangeEnd] : null,
  });

  if (retrieved.chunks.length >= 2 || total <= count) {
    if (retrieved.chunks.length > 0) {
      return {
        documentName: record.fileName,
        retrievalMode: retrieved.retrievalMode,
        chunks: retrieved.chunks,
      };
    }
  }

  // Fallback for small PDFs or heavily excluded retries: pick unused or offset chunks cleanly.
  const unused = record.chunks.filter((c) => !excludeSet.has(c.chunkId));
  const pool = unused.length > 0 ? unused : record.chunks;
  const offset = previousQuestions.length > 0 ? 1 : 0;
  const selected = [];
  const seen = new Set();
  const target = Math.min(count, pool.length);
  const step = target > 1 ? (pool.length - 1) / (target - 1) : 1;

  for (let i = 0; i < target; i += 1) {
    let idx = Math.min(pool.length - 1, Math.round(i * step) + offset);
    while (seen.has(idx) && idx + 1 < pool.length) idx += 1;
    if (!seen.has(idx)) {
      seen.add(idx);
      selected.push(pool[idx]);
    }
  }

  return {
    documentName: record.fileName,
    retrievalMode: record.retrievalMode,
    chunks: selected,
  };
}
