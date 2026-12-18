import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  FileUp,
  Info,
  Loader2,
  RotateCcw,
  Trash2,
  XCircle,
} from 'lucide-react';
import { formatFileSize } from '../../services/pdfService';
import { ExtractedDocumentView } from '../study/ExtractedDocumentView';
import { Badge } from '../ui/Badge';
import { Card } from '../ui/Card';
import { SectionHeader } from '../ui/SectionHeader';

export function StudyMaterialSection({
  studyDocument,
  documentIndex,
  indexError,
  extractionState,
  onProcessPdf,
  onCancelProcessing,
  onRetryIndex,
  onClearDocument,
}) {
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const isProcessing = extractionState.status === 'extracting';
  const hasError = extractionState.status === 'error';
  const progress = extractionState.progress;

  const triggerFilePicker = () => {
    if (isProcessing) return;
    fileInputRef.current?.click();
  };

  const handleFileSelection = (file) => {
    if (!file || isProcessing) return;
    onProcessPdf(file);
  };

  const handleInputChange = (event) => {
    const file = event.target.files?.[0];
    handleFileSelection(file);
    event.target.value = '';
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    handleFileSelection(file);
  };

  const handleDragOver = (event) => {
    event.preventDefault();
    if (!isDragging && !isProcessing) setIsDragging(true);
  };

  const handleDragLeave = (event) => {
    event.preventDefault();
    setIsDragging(false);
  };

  const handleDropzoneKeyDown = (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      triggerFilePicker();
    }
  };

  const statusBadge = () => {
    if (isProcessing) {
      return (
        <Badge variant="info">
          {progress?.phase === 'indexing'
            ? 'Indexing...'
            : progress?.phase === 'chunking'
              ? 'Chunking...'
              : 'Extracting...'}
        </Badge>
      );
    }
    if (hasError) return <Badge variant="danger">Extraction Failed</Badge>;
    if (studyDocument) {
      if (indexError) return <Badge variant="warning">Extracted · Index Pending</Badge>;
      if (documentIndex) return <Badge variant="success">Extracted &amp; Indexed</Badge>;
      return <Badge variant="warning">Extracted</Badge>;
    }
    return <Badge variant="neutral">Idle</Badge>;
  };

  return (
    <div className="section-stack">
      <SectionHeader
        title="Study Material"
        subtitle="Upload PDF notes or full 1,000+ page textbooks. Pages are extracted in batches, chunked, and indexed for retrieval."
        action={statusBadge()}
      />

      <div className="notice-banner notice-info" role="status">
        <Info size={18} aria-hidden="true" />
        <div>
          <strong>Scalable Batched Extraction &amp; Retrieval Index</strong>
          Large PDFs are processed in non-blocking batches with sentence-aware
          chunking (500–800 tokens, ~100 token overlap) and indexed so only relevant
          passages are sent to Gemini AI.
        </div>
      </div>

      <Card>
        <div className="card-header">
          <div>
            <h2 className="card-title">Upload Study Document (PDF)</h2>
            <p className="card-description">
              Drag and drop a PDF file below, or browse from your device. Only{' '}
              <code>.pdf</code> files up to 150 MB are accepted.
            </p>
          </div>
        </div>

        <input
          ref={fileInputRef}
          id="pdf-upload-input"
          type="file"
          accept=".pdf,application/pdf"
          className="sr-only"
          onChange={handleInputChange}
          aria-label="Choose a PDF study material file"
        />

        <div
          role="button"
          tabIndex={isProcessing ? -1 : 0}
          aria-disabled={isProcessing}
          className={`dropzone ${isDragging ? 'dragging' : ''} ${
            isProcessing ? 'disabled' : ''
          }`}
          onClick={triggerFilePicker}
          onKeyDown={handleDropzoneKeyDown}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          aria-label="PDF upload dropzone. Press Enter or Space to select a PDF file, or drag and drop a PDF here."
        >
          <div className="dropzone-icon" aria-hidden="true">
            {isProcessing ? (
              <Loader2 size={26} className="spin-icon" />
            ) : (
              <FileUp size={26} />
            )}
          </div>
          <h3>
            {isProcessing
              ? progress?.phase === 'indexing'
                ? 'Indexing PDF chunks for search...'
                : progress?.phase === 'chunking'
                  ? 'Chunking extracted text...'
                  : 'Extracting PDF pages in batches...'
              : isDragging
                ? 'Drop your PDF file here'
                : 'Drag & drop your PDF here'}
          </h3>
          <p>
            {isProcessing && progress?.message
              ? progress.message
              : 'Supports small notes and 1,000+ page unencrypted text PDFs. Click anywhere in this area or use the button below.'}
          </p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={isProcessing}
              onClick={(event) => {
                event.stopPropagation();
                triggerFilePicker();
              }}
            >
              <FileUp size={16} aria-hidden="true" />
              <span>{studyDocument ? 'Select Another PDF' : 'Browse PDF File'}</span>
            </button>
            {isProcessing && onCancelProcessing ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={(event) => {
                  event.stopPropagation();
                  onCancelProcessing();
                }}
              >
                <XCircle size={16} aria-hidden="true" />
                <span>Cancel</span>
              </button>
            ) : null}
          </div>
        </div>

        {isProcessing && progress ? (
          <div className="upload-progress-box" aria-live="polite">
            <div className="upload-progress-header">
              <span>{progress.message || 'Processing...'}</span>
              <strong>{progress.percent || 0}%</strong>
            </div>
            <div
              className="progress-track"
              role="progressbar"
              aria-label="PDF extraction and indexing progress"
              aria-valuenow={progress.percent || 0}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="progress-fill"
                style={{ width: `${progress.percent || 0}%` }}
              />
            </div>
            <div
              style={{
                display: 'flex',
                gap: 8,
                flexWrap: 'wrap',
                marginTop: 4,
              }}
            >
              <Badge
                variant={
                  progress.phase === 'extracting' || progress.phase === 'reading'
                    ? 'info'
                    : 'success'
                }
              >
                1. Extract Pages
              </Badge>
              <Badge
                variant={
                  progress.phase === 'chunking'
                    ? 'info'
                    : progress.phase === 'indexing'
                      ? 'success'
                      : 'neutral'
                }
              >
                2. Chunk Text
              </Badge>
              <Badge variant={progress.phase === 'indexing' ? 'info' : 'neutral'}>
                3. Build Retrieval Index
              </Badge>
            </div>
          </div>
        ) : null}

        {hasError ? (
          <div
            className="upload-status-panel"
            role="alert"
            style={{
              borderColor: 'var(--color-danger-border)',
              backgroundColor: 'var(--color-danger-soft)',
            }}
          >
            <div className="upload-file-details">
              <AlertCircle
                size={20}
                color="var(--color-danger)"
                aria-hidden="true"
              />
              <div>
                <div className="upload-file-name">Unable to Process PDF</div>
                <div className="upload-file-meta">{extractionState.error}</div>
              </div>
            </div>
            <Badge variant="danger">Error</Badge>
          </div>
        ) : null}

        {indexError && !isProcessing ? (
          <div
            className="upload-status-panel"
            role="alert"
            style={{
              borderColor: 'var(--color-warning-border)',
              backgroundColor: 'var(--color-warning-soft)',
            }}
          >
            <div className="upload-file-details">
              <AlertCircle
                size={20}
                color="var(--color-warning)"
                aria-hidden="true"
              />
              <div>
                <div className="upload-file-name">Backend Indexing Incomplete</div>
                <div className="upload-file-meta">{indexError}</div>
              </div>
            </div>
            {onRetryIndex ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onRetryIndex}
              >
                <RotateCcw size={15} aria-hidden="true" />
                <span>Retry Indexing</span>
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="upload-status-panel" aria-live="polite">
          <div className="upload-file-details">
            {isProcessing ? (
              <Loader2
                size={22}
                color="var(--color-primary)"
                className="spin-icon"
                aria-hidden="true"
              />
            ) : studyDocument ? (
              <CheckCircle2
                size={22}
                color="var(--color-success)"
                aria-hidden="true"
              />
            ) : (
              <FileText
                size={22}
                color="var(--color-text-muted)"
                aria-hidden="true"
              />
            )}
            <div>
              <div className="upload-file-name">
                {isProcessing
                  ? extractionState.fileName || 'Processing PDF...'
                  : studyDocument
                    ? studyDocument.fileName
                    : 'No document uploaded yet'}
              </div>
              <div className="upload-file-meta">
                {isProcessing
                  ? progress?.message || 'Processing PDF document...'
                  : studyDocument
                    ? `${formatFileSize(studyDocument.fileSize)} · ${studyDocument.totalPages.toLocaleString()} ${
                        studyDocument.totalPages === 1 ? 'page' : 'pages'
                      } · ${(studyDocument.totalChunks || 0).toLocaleString()} chunks · Status: ${studyDocument.extractionStatus} (${
                        studyDocument.uploadedAt
                      })`
                    : 'Status: Waiting for PDF selection'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {statusBadge()}
            {studyDocument && !isProcessing ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClearDocument}
                aria-label="Clear uploaded PDF document"
              >
                <Trash2 size={15} aria-hidden="true" />
                <span>Clear</span>
              </button>
            ) : null}
          </div>
        </div>
      </Card>

      {studyDocument && !isProcessing ? (
        <ExtractedDocumentView
          key={studyDocument.id}
          document={studyDocument}
          documentIndex={documentIndex}
          onSelectAnother={triggerFilePicker}
        />
      ) : null}
    </div>
  );
}
