import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const MAX_PDF_SIZE_BYTES = 150 * 1024 * 1024; // 150 MB practical browser limit
const PAGE_BATCH_SIZE = 20;
const TARGET_CHUNK_TOKENS = 650;
const MAX_CHUNK_TOKENS = 800;
const OVERLAP_TARGET_TOKENS = 100;

/**
 * Format byte size into a human-readable KB/MB string.
 */
export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Approximate token count for English/Unicode study text (~4 chars or ~1.35x words).
 */
export function estimateTokenCount(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return 0;
  const wordCount = trimmed.split(/\s+/).length;
  return Math.max(Math.ceil(wordCount * 1.35), Math.ceil(trimmed.length / 4));
}

function yieldToMainThread() {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

/**
 * Fast deterministic FNV-1a 64-bit-like fingerprint string for document deduplication.
 */
function computeFingerprint(input) {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const p1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const p2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `doc-${p1}${p2}`;
}

/**
 * Reconstruct readable page text from PDF.js text items while preserving line breaks.
 */
function buildPageText(items) {
  if (!Array.isArray(items) || items.length === 0) {
    return '';
  }

  const lines = [];
  let currentLine = '';
  let previousY = null;

  for (const item of items) {
    if (!item || typeof item.str !== 'string') continue;

    const text = item.str;
    const currentY = Array.isArray(item.transform) ? item.transform[5] : null;

    if (
      previousY !== null &&
      currentY !== null &&
      Math.abs(currentY - previousY) > 4
    ) {
      if (currentLine.trim()) {
        lines.push(currentLine.trimEnd());
      }
      currentLine = text;
    } else {
      if (
        currentLine &&
        text &&
        !currentLine.endsWith(' ') &&
        !text.startsWith(' ')
      ) {
        currentLine += ' ';
      }
      currentLine += text;
    }

    if (item.hasEOL) {
      if (currentLine.trim()) {
        lines.push(currentLine.trimEnd());
      }
      currentLine = '';
      previousY = null;
    } else if (currentY !== null) {
      previousY = currentY;
    }
  }

  if (currentLine.trim()) {
    lines.push(currentLine.trimEnd());
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Split page text into sentence-preserving units without cutting mid-sentence.
 */
function splitIntoSentenceUnits(pageText) {
  const paragraphs = String(pageText || '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const units = [];

  for (const para of paragraphs) {
    // Split on sentence boundaries (. ! ? ।) followed by whitespace, keeping formulas intact when possible.
    const sentences = para
      .split(/(?<=[.!?।])\s+(?=[\p{L}\p{N}("'\u201C\u2018]|\[)/u)
      .map((s) => s.trim())
      .filter(Boolean);

    for (const sentence of sentences) {
      const tokens = estimateTokenCount(sentence);
      if (tokens <= MAX_CHUNK_TOKENS) {
        units.push({ text: sentence, tokens });
      } else {
        // Fallback only when a single run-on block exceeds MAX_CHUNK_TOKENS: split by line/comma/words.
        const words = sentence.split(/\s+/);
        const maxWords = Math.floor(MAX_CHUNK_TOKENS / 1.35);
        for (let i = 0; i < words.length; i += maxWords) {
          const sliceText = words.slice(i, i + maxWords).join(' ');
          units.push({
            text: sliceText,
            tokens: estimateTokenCount(sliceText),
          });
        }
      }
    }
  }

  return units;
}

function formatPageLabel(pageNumbers) {
  if (!pageNumbers || pageNumbers.length === 0) return 'Unknown Page';
  const min = pageNumbers[0];
  const max = pageNumbers[pageNumbers.length - 1];
  return min === max ? `Page ${min}` : `Pages ${min}-${max}`;
}

function assembleChunkText(entries) {
  const groups = [];
  let currentPage = null;
  let buffer = [];

  for (const entry of entries) {
    if (entry.pageNumber !== currentPage) {
      if (buffer.length > 0 && currentPage !== null) {
        groups.push(`[Page ${currentPage}]\n${buffer.join(' ')}`);
      }
      currentPage = entry.pageNumber;
      buffer = [entry.text];
    } else {
      buffer.push(entry.text);
    }
  }

  if (buffer.length > 0 && currentPage !== null) {
    groups.push(`[Page ${currentPage}]\n${buffer.join(' ')}`);
  }

  return groups.join('\n\n').trim();
}

/**
 * Divide extracted pages into sentence-preserving chunks (~500-800 tokens, ~100 tokens overlap).
 * Preserves documentId, chunkId, pageStart, pageEnd, pageNumbers, and pageLabel.
 */
export function chunkDocumentPages(documentId, pages) {
  const units = [];

  for (const page of pages) {
    if (!page || page.isEmpty || !page.text) continue;
    const sentenceUnits = splitIntoSentenceUnits(page.text);
    for (const unit of sentenceUnits) {
      units.push({
        pageNumber: page.pageNumber,
        text: unit.text,
        tokens: unit.tokens,
      });
    }
  }

  if (units.length === 0) {
    return [];
  }

  const chunks = [];
  let currentEntries = [];
  let currentTokens = 0;

  const flushChunk = () => {
    if (currentEntries.length === 0) return;

    const pageSet = [];
    for (const entry of currentEntries) {
      if (pageSet[pageSet.length - 1] !== entry.pageNumber) {
        if (!pageSet.includes(entry.pageNumber)) {
          pageSet.push(entry.pageNumber);
        }
      }
    }
    pageSet.sort((a, b) => a - b);

    const text = assembleChunkText(currentEntries);
    const chunkIndex = chunks.length + 1;

    chunks.push({
      documentId,
      chunkId: `${documentId}-c${String(chunkIndex).padStart(4, '0')}`,
      chunkIndex,
      pageStart: pageSet[0],
      pageEnd: pageSet[pageSet.length - 1],
      pageNumbers: pageSet,
      pageLabel: formatPageLabel(pageSet),
      tokenCount: estimateTokenCount(text),
      text,
    });
  };

  for (const unit of units) {
    const wouldExceedMax =
      currentEntries.length > 0 && currentTokens + unit.tokens > MAX_CHUNK_TOKENS;
    const reachedTarget =
      currentEntries.length > 0 && currentTokens >= TARGET_CHUNK_TOKENS;

    if (wouldExceedMax || reachedTarget) {
      flushChunk();

      // Build ~100-token overlap from trailing complete sentences of the previous chunk.
      const overlapEntries = [];
      let overlapTokens = 0;
      for (let i = currentEntries.length - 1; i >= 0; i -= 1) {
        const candidate = currentEntries[i];
        if (
          overlapEntries.length > 0 &&
          overlapTokens + candidate.tokens > OVERLAP_TARGET_TOKENS
        ) {
          break;
        }
        overlapEntries.unshift(candidate);
        overlapTokens += candidate.tokens;
        if (overlapTokens >= OVERLAP_TARGET_TOKENS) break;
      }

      currentEntries = overlapEntries;
      currentTokens = overlapTokens;
    }

    currentEntries.push(unit);
    currentTokens += unit.tokens;
  }

  flushChunk();
  return chunks;
}

/**
 * Map low-level PDF.js errors into clear, user-friendly messages.
 */
function classifyPdfError(error) {
  if (error?.name === 'AbortError') {
    return 'PDF extraction was cancelled.';
  }

  const name = error?.name || '';
  const message = (error?.message || '').toLowerCase();

  if (name === 'PasswordException' || message.includes('password')) {
    return 'This PDF is password-protected. Please remove the password protection and try uploading again.';
  }

  if (
    name === 'InvalidPDFException' ||
    name === 'MissingPDFException' ||
    message.includes('invalid pdf') ||
    message.includes('corrupt')
  ) {
    return 'This file appears to be corrupted or is not a valid PDF document.';
  }

  if (
    name === 'UnexpectedResponseException' ||
    message.includes('unsupported')
  ) {
    return 'This PDF uses an unsupported format or feature and could not be processed.';
  }

  return 'Unable to extract text from this PDF. Please verify the file is a valid, unencrypted PDF and try again.';
}

/**
 * Check whether the selected file is a valid PDF candidate before invoking PDF.js.
 */
export function validatePdfFile(file) {
  if (!file) {
    return 'No file was selected.';
  }

  const hasPdfMime = file.type === 'application/pdf';
  const hasPdfExt = file.name.toLowerCase().endsWith('.pdf');

  if (!hasPdfMime && !hasPdfExt) {
    return `"${file.name}" is an unsupported file type. Please upload a PDF (.pdf) document.`;
  }

  if (file.size === 0) {
    return `"${file.name}" is empty (0 bytes) and cannot be processed.`;
  }

  if (file.size > MAX_PDF_SIZE_BYTES) {
    return `"${file.name}" (${formatFileSize(
      file.size
    )}) exceeds the ${formatFileSize(MAX_PDF_SIZE_BYTES)} browser processing limit.`;
  }

  return null;
}

/**
 * Extract text in batches from small or 1,000+ page PDFs using pdfjs-dist,
 * then create sentence-aware chunks (500-800 tokens, ~100 token overlap).
 */
export async function extractPdfDocument(file, onProgress, signal) {
  const validationError = validatePdfFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  if (signal?.aborted) {
    const abortErr = new Error('PDF extraction was cancelled.');
    abortErr.name = 'AbortError';
    throw abortErr;
  }

  if (typeof onProgress === 'function') {
    onProgress({
      phase: 'reading',
      currentPage: 0,
      totalPages: 0,
      percent: 5,
      message: 'Reading PDF file...',
    });
  }

  const arrayBuffer = await file.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);

  // Verify the %PDF- signature within the first 1024 bytes.
  const headerSlice = new TextDecoder('latin1').decode(bytes.slice(0, 1024));
  if (!headerSlice.includes('%PDF-')) {
    throw new Error(
      `"${file.name}" does not appear to be a valid PDF file (missing PDF header).`
    );
  }

  let pdfDocument = null;

  try {
    const loadingTask = pdfjsLib.getDocument({
      data: bytes,
      useSystemFonts: true,
    });

    pdfDocument = await loadingTask.promise;
    const totalPages = pdfDocument.numPages;

    if (!totalPages || totalPages < 1) {
      throw new Error('This PDF contains no readable pages.');
    }

    const pages = [];

    for (
      let batchStart = 1;
      batchStart <= totalPages;
      batchStart += PAGE_BATCH_SIZE
    ) {
      if (signal?.aborted) {
        const abortErr = new Error('PDF extraction was cancelled.');
        abortErr.name = 'AbortError';
        throw abortErr;
      }

      const batchEnd = Math.min(totalPages, batchStart + PAGE_BATCH_SIZE - 1);

      for (let pageNumber = batchStart; pageNumber <= batchEnd; pageNumber += 1) {
        const page = await pdfDocument.getPage(pageNumber);
        try {
          const textContent = await page.getTextContent();
          const text = buildPageText(textContent.items);
          const isEmpty = text.length === 0;

          pages.push({
            pageNumber,
            text,
            characterCount: text.length,
            isEmpty,
          });
        } finally {
          if (typeof page.cleanup === 'function') {
            page.cleanup();
          }
        }
      }

      if (typeof onProgress === 'function') {
        const percent = Math.round((batchEnd / totalPages) * 85);
        onProgress({
          phase: 'extracting',
          currentPage: batchEnd,
          totalPages,
          percent,
          message: `Extracting pages ${batchEnd.toLocaleString()} of ${totalPages.toLocaleString()}...`,
        });
      }

      // Yield to browser event loop between batches so large 1,000+ page PDFs stay responsive.
      await yieldToMainThread();
    }

    const nonEmptyPages = pages.filter((p) => !p.isEmpty);
    const totalCharacters = pages.reduce(
      (sum, page) => sum + page.characterCount,
      0
    );

    const avgCharsPerPage = totalPages > 0 ? totalCharacters / totalPages : 0;
    const isLikelyScanned =
      nonEmptyPages.length === 0 || (totalPages >= 3 && avgCharsPerPage < 15);

    if (typeof onProgress === 'function') {
      onProgress({
        phase: 'chunking',
        currentPage: totalPages,
        totalPages,
        percent: 92,
        message: 'Chunking extracted text with sentence boundaries...',
      });
    }
    await yieldToMainThread();

    const samplePages = [
      nonEmptyPages[0]?.text?.slice(0, 200) || '',
      nonEmptyPages[Math.floor(nonEmptyPages.length / 2)]?.text?.slice(0, 200) || '',
      nonEmptyPages[nonEmptyPages.length - 1]?.text?.slice(0, 200) || '',
    ].join('|');

    const documentId = computeFingerprint(
      `${file.name}|${file.size}|${totalPages}|${totalCharacters}|${samplePages}`
    );

    const chunks = chunkDocumentPages(documentId, pages);

    const previewSource = nonEmptyPages
      .slice(0, 2)
      .map((p) => `Page ${p.pageNumber}: ${p.text}`)
      .join('\n\n');

    const previewText =
      previewSource.length > 420
        ? `${previewSource.slice(0, 420).trimEnd()}...`
        : previewSource;

    const status =
      nonEmptyPages.length > 0
        ? isLikelyScanned
          ? 'Extracted (Low text — likely scanned)'
          : 'Extracted'
        : 'Scanned / No selectable text (OCR needed)';

    return {
      id: documentId,
      documentId,
      fileName: file.name,
      fileSize: file.size,
      uploadedAt: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
      totalPages,
      nonEmptyPageCount: nonEmptyPages.length,
      emptyPageCount: totalPages - nonEmptyPages.length,
      totalCharacters,
      totalChunks: chunks.length,
      extractionStatus: status,
      hasSelectableText: nonEmptyPages.length > 0,
      isLikelyScanned,
      previewText,
      pages,
      chunks,
    };
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw error;
    }
    if (error instanceof Error && error.message.includes('does not appear')) {
      throw error;
    }
    throw new Error(classifyPdfError(error));
  } finally {
    if (pdfDocument && typeof pdfDocument.destroy === 'function') {
      await pdfDocument.destroy();
    }
  }
}

/**
 * Reusable formatter for page-indexed context.
 */
export function formatDocumentPagesForAi(document) {
  if (!document || !Array.isArray(document.pages)) return '';

  return document.pages
    .map((page) =>
      page.isEmpty
        ? `[Page ${page.pageNumber}]\n(No selectable text on this page)`
        : `[Page ${page.pageNumber}]\n${page.text}`
    )
    .join('\n\n');
}
