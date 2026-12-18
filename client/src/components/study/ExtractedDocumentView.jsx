import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileText,
  Layers,
} from 'lucide-react';
import { formatFileSize } from '../../services/pdfService';
import { Badge } from '../ui/Badge';
import { Card } from '../ui/Card';

const PAGES_PER_WINDOW = 10;

function formatRetrievalLabel(documentIndex) {
  if (!documentIndex) return 'Pending Backend Index';
  switch (documentIndex.retrievalMode) {
    case 'semantic-embeddings':
      return 'Semantic Embeddings';
    case 'hybrid-bm25-semantic':
      return 'Hybrid (BM25 + Semantic)';
    case 'keyword-bm25':
    default:
      return 'Keyword Search (BM25)';
  }
}

export function ExtractedDocumentView({
  document,
  documentIndex,
  onSelectAnother,
}) {
  const [viewMode, setViewMode] = useState('window'); // 'window' | 'single'
  const [windowStart, setWindowStart] = useState(1);
  const [singlePage, setSinglePage] = useState(1);
  const [jumpInput, setJumpInput] = useState('1');

  if (!document) return null;

  const totalPages = document.totalPages;
  const windowEnd = Math.min(totalPages, windowStart + PAGES_PER_WINDOW - 1);

  const visiblePages =
    viewMode === 'single'
      ? document.pages.filter((page) => page.pageNumber === singlePage)
      : document.pages.filter(
          (page) =>
            page.pageNumber >= windowStart && page.pageNumber <= windowEnd
        );

  const handleJumpSubmit = (event) => {
    event.preventDefault();
    const target = Number(jumpInput);
    if (!Number.isInteger(target) || target < 1 || target > totalPages) return;
    setSinglePage(target);
    setViewMode('single');
  };

  const handleShowRange = () => {
    setViewMode('window');
  };

  return (
    <div className="section-stack" style={{ gap: 20 }}>
      {document.isLikelyScanned ? (
        <div className="notice-banner" role="alert">
          <AlertTriangle size={18} aria-hidden="true" />
          <div>
            <strong>Scanned PDF Detected — OCR Required</strong>
            <span>
              {document.nonEmptyPageCount === 0
                ? 'No selectable text was found in this PDF. It appears to be scanned/image-based, which requires OCR (Optical Character Recognition is not currently implemented).'
                : `Very little selectable text was found (${document.totalCharacters} characters across ${totalPages} pages). Scanned pages require OCR, which is not currently implemented.`}
            </span>
          </div>
        </div>
      ) : null}

      <Card>
        <div className="card-header">
          <div>
            <h2 className="card-title">Document Overview &amp; Index Summary</h2>
            <p className="card-description">
              Extracted in batches with preserved page numbers and chunked for fast
              scalable retrieval.
            </p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <Badge variant={document.hasSelectableText ? 'success' : 'warning'}>
              <CheckCircle2 size={13} aria-hidden="true" />
              <span>{document.extractionStatus}</span>
            </Badge>
            {documentIndex ? (
              <Badge variant="info">{formatRetrievalLabel(documentIndex)}</Badge>
            ) : null}
            {onSelectAnother ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onSelectAnother}
              >
                Select Another PDF
              </button>
            ) : null}
          </div>
        </div>

        <div className="doc-meta-grid">
          <div className="doc-meta-item">
            <span className="doc-meta-label">Document Filename</span>
            <strong className="doc-meta-value" title={document.fileName}>
              {document.fileName}
            </strong>
          </div>
          <div className="doc-meta-item">
            <span className="doc-meta-label">Total Pages</span>
            <strong className="doc-meta-value">
              {totalPages.toLocaleString()} {totalPages === 1 ? 'Page' : 'Pages'}
            </strong>
          </div>
          <div className="doc-meta-item">
            <span className="doc-meta-label">File Size &amp; Chunks</span>
            <strong className="doc-meta-value">
              {formatFileSize(document.fileSize)} ·{' '}
              {(document.totalChunks || 0).toLocaleString()} chunks
            </strong>
          </div>
          <div className="doc-meta-item">
            <span className="doc-meta-label">Text Coverage</span>
            <strong className="doc-meta-value">
              {document.nonEmptyPageCount.toLocaleString()} of{' '}
              {totalPages.toLocaleString()} pages
            </strong>
          </div>
        </div>

        {documentIndex?.embeddingNote ? (
          <p className="card-description" style={{ marginBottom: 14 }}>
            <strong>Retrieval Index:</strong> {documentIndex.embeddingNote}
            {documentIndex.reusedExisting ? ' (Reused existing server index.)' : ''}
          </p>
        ) : null}

        <div className="doc-preview-box">
          <div className="doc-preview-header">
            <span className="doc-preview-title">
              <BookOpen size={16} aria-hidden="true" />
              <span>Content Preview</span>
            </span>
            <Badge variant="info">
              {document.totalCharacters.toLocaleString()} characters extracted
            </Badge>
          </div>
          {document.hasSelectableText ? (
            <p className="doc-preview-text">{document.previewText}</p>
          ) : (
            <p className="doc-empty-note">
              No selectable text was found in this PDF. Scanned PDFs require OCR to
              extract text from page images.
            </p>
          )}
        </div>
      </Card>

      <Card>
        <div className="card-header">
          <div>
            <h2 className="card-title">Extracted Text by Page</h2>
            <p className="card-description">
              {viewMode === 'single'
                ? `Viewing Page ${singlePage} of ${totalPages.toLocaleString()}`
                : `Viewing Pages ${windowStart.toLocaleString()}–${windowEnd.toLocaleString()} of ${totalPages.toLocaleString()}`}
            </p>
          </div>

          <div className="page-nav-controls">
            <button
              type="button"
              className={`page-pill ${viewMode === 'window' ? 'active' : ''}`}
              onClick={handleShowRange}
            >
              <Layers size={14} aria-hidden="true" />
              <span>
                Pages {windowStart}–{windowEnd}
              </span>
            </button>

            {totalPages > PAGES_PER_WINDOW && viewMode === 'window' ? (
              <>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: '6px 10px', fontSize: '0.82rem' }}
                  disabled={windowStart === 1}
                  onClick={() =>
                    setWindowStart((prev) => Math.max(1, prev - PAGES_PER_WINDOW))
                  }
                >
                  <ChevronLeft size={14} aria-hidden="true" />
                  <span>Prev {PAGES_PER_WINDOW}</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ padding: '6px 10px', fontSize: '0.82rem' }}
                  disabled={windowEnd >= totalPages}
                  onClick={() =>
                    setWindowStart((prev) =>
                      Math.min(
                        Math.max(1, totalPages - PAGES_PER_WINDOW + 1),
                        prev + PAGES_PER_WINDOW
                      )
                    )
                  }
                >
                  <span>Next {PAGES_PER_WINDOW}</span>
                  <ChevronRight size={14} aria-hidden="true" />
                </button>
              </>
            ) : null}

            <form className="page-jump-form" onSubmit={handleJumpSubmit}>
              <label htmlFor="jump-to-page" className="sr-only">
                Jump to page number
              </label>
              <input
                id="jump-to-page"
                type="number"
                min={1}
                max={totalPages}
                value={jumpInput}
                onChange={(event) => setJumpInput(event.target.value)}
                className="page-jump-input"
                aria-label="Page number"
              />
              <button
                type="submit"
                className="btn btn-secondary"
                style={{ padding: '6px 10px', fontSize: '0.82rem' }}
              >
                Go to Page
              </button>
            </form>
          </div>
        </div>

        <div className="extracted-pages-list">
          {visiblePages.map((page) => (
            <article
              key={page.pageNumber}
              className="extracted-page-card"
              aria-label={`Page ${page.pageNumber}`}
            >
              <div className="extracted-page-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <FileText size={16} color="var(--color-primary)" aria-hidden="true" />
                  <strong>Page {page.pageNumber}</strong>
                </div>
                <Badge variant={page.isEmpty ? 'neutral' : 'info'}>
                  {page.isEmpty
                    ? 'Empty / No selectable text'
                    : `${page.characterCount.toLocaleString()} chars`}
                </Badge>
              </div>

              {page.isEmpty ? (
                <p className="doc-empty-note">
                  Page {page.pageNumber} contains no selectable text (this page may be
                  blank or a scanned image requiring OCR).
                </p>
              ) : (
                <pre className="extracted-page-text">{page.text}</pre>
              )}
            </article>
          ))}
        </div>
      </Card>
    </div>
  );
}
