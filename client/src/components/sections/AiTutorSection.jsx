import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  FileText,
  Info,
  Languages,
  Loader2,
  MessageSquareText,
  Pause,
  Play,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Sparkles,
  Square,
  User,
  Volume2,
  XCircle,
} from 'lucide-react';
import { TUTOR_STARTER_PROMPTS } from '../../data/mockData';
import { askTutor, checkServerHealth } from '../../services/tutorService';
import { Badge } from '../ui/Badge';
import { Card } from '../ui/Card';
import { SectionHeader } from '../ui/SectionHeader';

const LANGUAGES = [
  { value: 'English', label: 'English' },
  { value: 'Telugu', label: 'తెలుగు (Telugu)' },
];

const DIFFICULTIES = ['Beginner', 'Intermediate', 'Advanced'];

function formatRetrievalMode(mode) {
  if (mode === 'semantic-embeddings') return 'Semantic Search';
  if (mode === 'hybrid-bm25-semantic') return 'Hybrid (BM25 + Semantic)';
  if (mode === 'keyword-bm25') return 'Keyword Search (BM25)';
  return null;
}

function cleanTextForSpeech(text) {
  return String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/^\s*---+\s*$/gm, ' ')
    .replace(/\[Page\s+(\d+)\]/gi, 'Page $1')
    .replace(/\s+/g, ' ')
    .trim();
}

function findMatchingVoice(voices, targetLanguage) {
  if (!Array.isArray(voices) || voices.length === 0) return null;
  if (targetLanguage === 'Telugu') {
    return (
      voices.find((v) => v.lang?.toLowerCase() === 'te-in') ||
      voices.find((v) => v.lang?.toLowerCase().startsWith('te')) ||
      null
    );
  }
  return (
    voices.find((v) => v.lang?.toLowerCase() === 'en-in') ||
    voices.find((v) => v.lang?.toLowerCase() === 'en-us') ||
    voices.find((v) => v.lang?.toLowerCase().startsWith('en')) ||
    null
  );
}

export function AiTutorSection({
  language,
  onChangeLanguage,
  difficulty,
  onChangeDifficulty,
  studyDocument,
  documentIndex,
  onIndexRecovered,
  messages,
  onMessagesChange,
  inputText,
  onChangeInputText,
}) {
  const [isLoading, setIsLoading] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');
  const [failedRequest, setFailedRequest] = useState(null);
  const [usePdfContext, setUsePdfContext] = useState(true);
  const [ttsState, setTtsState] = useState({
    messageId: null,
    status: 'idle', // 'idle' | 'speaking' | 'paused'
  });
  const [ttsNotice, setTtsNotice] = useState('');
  const [voices, setVoices] = useState([]);
  const [serverStatus, setServerStatus] = useState({
    state: 'checking',
    geminiConfigured: false,
    model: '',
  });

  const inFlightRef = useRef(false);
  const abortControllerRef = useRef(null);
  const activeUtteranceIdRef = useRef(0);

  useEffect(() => {
    let active = true;
    checkServerHealth()
      .then((health) => {
        if (!active) return;
        setServerStatus({
          state: health.geminiConfigured ? 'ready' : 'unconfigured',
          geminiConfigured: Boolean(health.geminiConfigured),
          model: health.model || '',
        });
      })
      .catch(() => {
        if (!active) return;
        setServerStatus({
          state: 'offline',
          geminiConfigured: false,
          model: '',
        });
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isLoading) {
      return undefined;
    }

    const interval = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    return () => clearInterval(interval);
  }, [isLoading]);

  useEffect(() => {
    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window)
    ) {
      return undefined;
    }

    const synth = window.speechSynthesis;
    const syncVoices = () => {
      setVoices(synth.getVoices());
    };

    syncVoices();
    synth.addEventListener?.('voiceschanged', syncVoices);

    return () => {
      synth.removeEventListener?.('voiceschanged', syncVoices);
      activeUtteranceIdRef.current += 1;
      synth.cancel();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const stopSpeech = () => {
    activeUtteranceIdRef.current += 1;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setTtsState({ messageId: null, status: 'idle' });
  };

  const handlePlayAnswer = (message) => {
    if (
      typeof window === 'undefined' ||
      !('speechSynthesis' in window) ||
      typeof window.SpeechSynthesisUtterance !== 'function'
    ) {
      setTtsNotice(
        'Text-to-Speech is not supported in this browser. Try Chrome, Edge, or Safari.'
      );
      return;
    }

    const spokenText = cleanTextForSpeech(message.text);
    if (!spokenText) return;

    const synth = window.speechSynthesis;
    const wasActive = synth.speaking || synth.pending;

    // Stop any previous speech before starting the new answer.
    activeUtteranceIdRef.current += 1;
    const utteranceId = activeUtteranceIdRef.current;
    if (wasActive) {
      synth.cancel();
    }

    const availableVoices = voices.length > 0 ? voices : synth.getVoices();
    const matchedVoice = findMatchingVoice(availableVoices, language);

    if (language === 'Telugu' && !matchedVoice) {
      setTtsNotice(
        'No Telugu (te-IN) voice was found on this device. Install a Telugu speech pack in your browser or OS settings if audio does not play.'
      );
    } else {
      setTtsNotice('');
    }

    const utterance = new window.SpeechSynthesisUtterance(spokenText);
    utterance.lang = language === 'Telugu' ? 'te-IN' : 'en-US';
    if (matchedVoice) {
      utterance.voice = matchedVoice;
      utterance.lang = matchedVoice.lang;
    }

    let speakStart = Date.now();

    utterance.onstart = () => {
      if (activeUtteranceIdRef.current !== utteranceId) return;
      speakStart = Date.now();
    };

    utterance.onend = () => {
      if (activeUtteranceIdRef.current !== utteranceId) return;
      setTtsState({ messageId: null, status: 'idle' });
      if (Date.now() - speakStart < 120 && spokenText.length > 25) {
        setTtsNotice(
          language === 'Telugu'
            ? 'No Telugu (te-IN) speech output is available in this browser environment. Open in desktop Chrome or Edge with a Telugu voice installed.'
            : 'Speech audio output is unavailable in this browser environment. Open VIDYA BRIDGE in desktop Chrome or Edge to hear answers.'
        );
      }
    };

    utterance.onerror = (event) => {
      if (activeUtteranceIdRef.current !== utteranceId) return;
      setTtsState({ messageId: null, status: 'idle' });
      if (event?.error && event.error !== 'canceled' && event.error !== 'interrupted') {
        setTtsNotice(
          language === 'Telugu'
            ? 'Unable to play Telugu speech on this device. Verify a Telugu (te-IN) voice is installed.'
            : 'Unable to play speech audio in this browser.'
        );
      }
    };

    setTtsState({ messageId: message.id, status: 'speaking' });

    const startSpeaking = () => {
      if (activeUtteranceIdRef.current !== utteranceId) return;
      speakStart = Date.now();
      synth.speak(utterance);
    };

    if (wasActive) {
      setTimeout(startSpeaking, 50);
    } else {
      startSpeaking();
    }
  };

  const handlePauseSpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.pause();
    setTtsState((prev) =>
      prev.messageId ? { ...prev, status: 'paused' } : prev
    );
  };

  const handleResumeSpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.resume();
    setTtsState((prev) =>
      prev.messageId ? { ...prev, status: 'speaking' } : prev
    );
  };

  const executeTutorRequest = async (requestPayload, { appendUserMessage }) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;

    const controller = new AbortController();
    abortControllerRef.current = controller;

    if (appendUserMessage) {
      const timestamp = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });

      onMessagesChange((prev) => [
        ...prev,
        {
          id: `user-${Date.now()}`,
          role: 'user',
          text: requestPayload.question,
          meta: `${requestPayload.language} · ${requestPayload.level} · ${timestamp}`,
        },
      ]);
      onChangeInputText('');
    }

    setErrorMessage('');
    setFailedRequest(null);
    setElapsedSeconds(0);
    setIsLoading(true);

    try {
      const data = await askTutor({
        question: requestPayload.question,
        language: requestPayload.language,
        level: requestPayload.level,
        studyDocument: requestPayload.studyDocument,
        includeDocument: requestPayload.includeDocument,
        onIndexRecovered,
        signal: controller.signal,
      });

      const replyTime = new Date(data.timestamp || Date.now()).toLocaleTimeString(
        [],
        {
          hour: '2-digit',
          minute: '2-digit',
        }
      );

      let sourceLabel = 'General Educational Knowledge';
      if (data.documentUsed) {
        const retrievedPages =
          data.retrieval?.chunks?.map((c) => c.pageLabel).join(', ') || '';
        const modeLabel = formatRetrievalMode(data.retrieval?.mode);
        sourceLabel = `PDF: ${data.documentName}${
          retrievedPages ? ` (${retrievedPages})` : ''
        }${modeLabel ? ` · ${modeLabel}` : ''}`;
      } else if (data.sourceMode === 'not-found-in-document') {
        const modeLabel = formatRetrievalMode(data.retrieval?.mode);
        sourceLabel = `Not found in ${data.documentName}${
          modeLabel ? ` (${modeLabel})` : ''
        }`;
      }

      const durationSeconds = ((data.clientDurationMs || 0) / 1000).toFixed(1);

      const retrievedPages =
        data.documentUsed && Array.isArray(data.retrieval?.chunks)
          ? data.retrieval.chunks.map((c) => c.pageLabel).filter(Boolean)
          : [];

      onMessagesChange((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          text: data.answer,
          citations: retrievedPages,
          sourceLabel,
          meta: `Gemini AI (${data.model}) · ${data.language} · ${data.level} · ${sourceLabel} · ${durationSeconds}s · ${replyTime}`,
        },
      ]);

      setServerStatus({
        state: 'ready',
        geminiConfigured: true,
        model: data.model || serverStatus.model,
      });
    } catch (error) {
      if (error?.code === 'REQUEST_CANCELLED') {
        setErrorMessage('Request cancelled. You can retry or ask a new question.');
        setFailedRequest(requestPayload);
      } else {
        setErrorMessage(
          error instanceof Error
            ? error.message
            : 'Unable to get a response from the AI Learning Tutor.'
        );
        setFailedRequest(requestPayload);
      }
    } finally {
      inFlightRef.current = false;
      abortControllerRef.current = null;
      setIsLoading(false);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed || isLoading || inFlightRef.current) return;

    executeTutorRequest(
      {
        question: trimmed,
        language,
        level: difficulty,
        studyDocument,
        includeDocument: Boolean(
          studyDocument && studyDocument.hasSelectableText && usePdfContext
        ),
      },
      { appendUserMessage: true }
    );
  };

  const handleRetry = () => {
    if (!failedRequest || isLoading || inFlightRef.current) return;
    executeTutorRequest(failedRequest, { appendUserMessage: false });
  };

  const handleCancel = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
  };

  const starterPrompts =
    TUTOR_STARTER_PROMPTS[language] || TUTOR_STARTER_PROMPTS.English;

  const statusBadge = () => {
    if (serverStatus.state === 'ready') {
      return (
        <Badge variant="success">
          <Sparkles size={13} aria-hidden="true" />
          <span>Gemini AI Ready</span>
        </Badge>
      );
    }
    if (serverStatus.state === 'unconfigured') {
      return <Badge variant="warning">API Key Missing</Badge>;
    }
    if (serverStatus.state === 'offline') {
      return <Badge variant="danger">Backend Offline</Badge>;
    }
    return <Badge variant="neutral">Checking Backend...</Badge>;
  };

  const activeRetrievalLabel = formatRetrievalMode(documentIndex?.retrievalMode);

  return (
    <div className="section-stack">
      <SectionHeader
        title="AI Learning Tutor"
        subtitle="Ask questions in English or Telugu and tailor explanations to Beginner, Intermediate, or Advanced depth."
        action={statusBadge()}
      />

      {serverStatus.state === 'offline' ? (
        <div className="notice-banner" role="status">
          <Info size={18} aria-hidden="true" />
          <div>
            <strong>Backend Server Not Reachable</strong>
            Start the Express server in <code>server/</code> (port 5000) to enable
            live Gemini AI responses.
          </div>
        </div>
      ) : (
        <div className="notice-banner notice-info" role="status">
          <Info size={18} aria-hidden="true" />
          <div>
            <strong>Indexed Document Retrieval + Gemini AI</strong>
            {studyDocument && studyDocument.hasSelectableText && usePdfContext
              ? `Searches "${studyDocument.fileName}" (${studyDocument.totalPages.toLocaleString()} pages) and sends only the top 3–5 relevant passages with source page numbers to Gemini.`
              : 'Ask any general learning question now, or upload a text-based PDF in Study Material to ground answers in your textbook.'}
          </div>
        </div>
      )}

      <Card padded={false} className="tutor-card">
        <div className="tutor-toolbar">
          <div className="tutor-controls">
            <div className="control-group">
              <span className="control-label">
                <Languages
                  size={15}
                  style={{ verticalAlign: 'text-bottom', marginRight: 6 }}
                  aria-hidden="true"
                />
                Language:
              </span>
              <div className="segmented" role="group" aria-label="Tutor language">
                {LANGUAGES.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    className={`segmented-btn ${
                      language === item.value ? 'active' : ''
                    }`}
                    onClick={() => onChangeLanguage(item.value)}
                    aria-pressed={language === item.value}
                    disabled={isLoading}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="control-group">
              <span className="control-label">
                <SlidersHorizontal
                  size={15}
                  style={{ verticalAlign: 'text-bottom', marginRight: 6 }}
                  aria-hidden="true"
                />
                Difficulty:
              </span>
              <div className="segmented" role="group" aria-label="Difficulty level">
                {DIFFICULTIES.map((level) => (
                  <button
                    key={level}
                    type="button"
                    className={`segmented-btn ${difficulty === level ? 'active' : ''}`}
                    onClick={() => onChangeDifficulty(level)}
                    aria-pressed={difficulty === level}
                    disabled={isLoading}
                  >
                    {level}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {studyDocument && studyDocument.hasSelectableText ? (
            <div className="tutor-context-bar">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Badge variant={usePdfContext ? 'accent' : 'neutral'}>
                  <FileText size={13} aria-hidden="true" />
                  <span>
                    {usePdfContext ? 'Active PDF Context' : 'PDF Context Paused'}:{' '}
                    {studyDocument.fileName} ({studyDocument.totalPages.toLocaleString()}{' '}
                    {studyDocument.totalPages === 1 ? 'page' : 'pages'})
                  </span>
                </Badge>
                {activeRetrievalLabel ? (
                  <Badge variant="violet">{activeRetrievalLabel}</Badge>
                ) : null}
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                onClick={() => setUsePdfContext((prev) => !prev)}
                disabled={isLoading}
                aria-pressed={usePdfContext}
              >
                {usePdfContext ? 'Use PDF: On' : 'Use PDF: Off'}
              </button>
            </div>
          ) : null}
        </div>

        <div className="chat-window" aria-live="polite" aria-label="Tutor conversation">
          {messages.length === 0 ? (
            <div className="chat-empty">
              <div className="chat-empty-icon" aria-hidden="true">
                <MessageSquareText size={26} />
              </div>
              <h3>
                Ready for {language === 'Telugu' ? 'తెలుగు (Telugu)' : 'English'} ·{' '}
                {difficulty} Mode
              </h3>
              <p>
                Ask a study question below or choose a starter prompt to query
                Gemini AI in your chosen language and difficulty level.
              </p>

              <div className="prompt-chips">
                {starterPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    className="prompt-chip"
                    onClick={() => onChangeInputText(prompt)}
                    disabled={isLoading}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg) => {
              const isAssistant = msg.role === 'assistant';
              const isActiveTts = ttsState.messageId === msg.id;
              const isSpeaking = isActiveTts && ttsState.status === 'speaking';
              const isPaused = isActiveTts && ttsState.status === 'paused';

              return (
                <div key={msg.id} className={`chat-msg-row ${msg.role}`}>
                  <div
                    className={`chat-avatar ${isAssistant ? 'assistant' : 'user'}`}
                    aria-hidden="true"
                  >
                    {isAssistant ? <Bot size={17} /> : <User size={16} />}
                  </div>

                  <div className={`chat-msg ${msg.role}`}>
                    <div className="chat-bubble">{msg.text}</div>

                    {isAssistant &&
                    Array.isArray(msg.citations) &&
                    msg.citations.length > 0 ? (
                      <div className="chat-actions-bar">
                        {msg.citations.map((pageLabel) => (
                          <Badge key={pageLabel} variant="info">
                            <FileText size={11} aria-hidden="true" />
                            <span>{pageLabel}</span>
                          </Badge>
                        ))}
                      </div>
                    ) : null}

                    {isAssistant ? (
                      <div className="chat-actions-bar">
                        {!isActiveTts ? (
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ padding: '4px 11px', fontSize: '0.78rem' }}
                            onClick={() => handlePlayAnswer(msg)}
                            aria-label={`Listen to answer in ${language}`}
                            title={`Listen in ${language}`}
                          >
                            <Volume2 size={14} aria-hidden="true" />
                            <span>Listen</span>
                          </button>
                        ) : (
                          <>
                            {isSpeaking ? (
                              <button
                                type="button"
                                className="btn btn-secondary"
                                style={{ padding: '4px 11px', fontSize: '0.78rem' }}
                                onClick={handlePauseSpeech}
                                aria-label="Pause speech playback"
                                title="Pause"
                              >
                                <Pause size={14} aria-hidden="true" />
                                <span>Pause</span>
                              </button>
                            ) : null}
                            {isPaused ? (
                              <button
                                type="button"
                                className="btn btn-secondary"
                                style={{ padding: '4px 11px', fontSize: '0.78rem' }}
                                onClick={handleResumeSpeech}
                                aria-label="Resume speech playback"
                                title="Resume"
                              >
                                <Play size={14} aria-hidden="true" />
                                <span>Resume</span>
                              </button>
                            ) : null}
                            <button
                              type="button"
                              className="btn btn-ghost"
                              style={{ padding: '4px 11px', fontSize: '0.78rem' }}
                              onClick={stopSpeech}
                              aria-label="Stop speech playback"
                              title="Stop"
                            >
                              <Square size={13} aria-hidden="true" />
                              <span>Stop</span>
                            </button>
                          </>
                        )}
                      </div>
                    ) : null}
                    <div className="chat-meta">{msg.meta}</div>
                  </div>
                </div>
              );
            })
          )}

          {isLoading ? (
            <div className="chat-msg-row assistant" aria-label="Generating AI response">
              <div className="chat-avatar assistant" aria-hidden="true">
                <Bot size={17} />
              </div>
              <div className="chat-msg assistant">
                <div className="chat-bubble chat-loading-bubble">
                  <Loader2 size={16} className="spin-icon" aria-hidden="true" />
                  <span>
                    {language === 'Telugu'
                      ? `తెలుగులో (${difficulty}) సమాధానం సిద్ధమవుతోంది... (${elapsedSeconds}s)`
                      : `Generating ${difficulty} explanation in English... (${elapsedSeconds}s)`}
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    style={{ padding: '4px 8px', fontSize: '0.8rem' }}
                    onClick={handleCancel}
                    aria-label="Cancel AI request"
                  >
                    <XCircle size={14} aria-hidden="true" />
                    <span>Cancel</span>
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {ttsNotice ? (
          <div
            className="notice-banner"
            style={{ margin: '0 22px 12px' }}
            role="status"
          >
            <Info size={18} aria-hidden="true" />
            <div>
              <strong>Audio Playback Notice</strong>
              <span>{ttsNotice}</span>
            </div>
          </div>
        ) : null}

        {errorMessage ? (
          <div className="tutor-error-banner" role="alert">
            <AlertCircle size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
            <div style={{ flex: 1 }}>
              <strong>Tutor Request Error</strong>
              <span>{errorMessage}</span>
            </div>
            {failedRequest ? (
              <button
                type="button"
                className="btn btn-secondary"
                style={{ padding: '6px 12px', fontSize: '0.82rem', flexShrink: 0 }}
                onClick={handleRetry}
                disabled={isLoading}
              >
                <RotateCcw size={14} aria-hidden="true" />
                <span>Retry</span>
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="chat-composer-dock">
          <form className="chat-form" onSubmit={handleSubmit}>
            <label htmlFor="tutor-question-input" className="sr-only">
              Ask a learning question
            </label>
            <input
              id="tutor-question-input"
              type="text"
              className="chat-input"
              value={inputText}
              onChange={(event) => onChangeInputText(event.target.value)}
              disabled={isLoading}
              placeholder={
                language === 'Telugu'
                  ? 'తెలుగులో లేదా ఇంగ్లీష్‌లో మీ ప్రశ్నను ఇక్కడ టైప్ చేయండి...'
                  : 'Ask anything about your study material or topic...'
              }
            />
            <button
              type="submit"
              className="btn btn-primary"
              disabled={!inputText.trim() || isLoading}
            >
              {isLoading ? (
                <>
                  <Loader2 size={16} className="spin-icon" aria-hidden="true" />
                  <span>Sending...</span>
                </>
              ) : (
                <>
                  <Send size={16} aria-hidden="true" />
                  <span>Send</span>
                </>
              )}
            </button>
          </form>
        </div>
      </Card>
    </div>
  );
}
