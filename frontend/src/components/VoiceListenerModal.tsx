import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../lib/apiClient';
import { dayShieldApi } from '../lib/dayShieldApi';

interface VoiceListenerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmitTranscript: (text: string) => void;
}

interface SpeechAlternativeLike {
  transcript: string;
}

interface SpeechResultLike {
  isFinal: boolean;
  0: SpeechAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechResultLike>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onstart: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

interface BrowserSpeechWindow extends Window {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
}

type ListenPhase = 'listening' | 'transcribing' | 'captured' | 'unsupported' | 'error';

const SEND_COMMAND_REGEX = /[\s,]*\bsend[\s.,!?]*$/i;

const LISTENING_BAR_CLASSES = [
  'animate-robo-bar-1',
  'animate-robo-bar-3',
  'animate-robo-bar-2',
  'animate-robo-bar-5',
  'animate-robo-bar-4',
  'animate-robo-bar-2',
  'animate-robo-bar-1',
];

export const VoiceListenerModal: React.FC<VoiceListenerModalProps> = ({
  isOpen,
  onClose,
  onSubmitTranscript,
}) => {
  const [phase, setPhase] = useState<ListenPhase>('listening');
  const [finalTranscript, setFinalTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [statusNote, setStatusNote] = useState('Waiting to hear what you say...');

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const vadTimerRef = useRef<number | null>(null);
  const audioChunksRef = useRef<BlobPart[]>([]);
  const finalTextRef = useRef('');
  const hasSubmittedRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const onSubmitRef = useRef(onSubmitTranscript);
  onSubmitRef.current = onSubmitTranscript;

  const stopFallbackStream = useCallback(() => {
    if (vadTimerRef.current !== null) {
      window.clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore stop error
      }
    }
    mediaRecorderRef.current = null;
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    audioChunksRef.current = [];
  }, []);

  const stopRecognition = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onstart = null;
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // Ignore cleanup errors from already-stopped instances
      }
      recognitionRef.current = null;
    }
    stopFallbackStream();
  }, [stopFallbackStream]);

  const startFallbackRecording = useCallback(async () => {
    stopFallbackStream();
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setPhase('unsupported');
      setStatusNote(
        'Browser speech recognition hit a network error and mic recording is unavailable. Type below.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = mime
        ? new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 32000 })
        : new MediaRecorder(stream, { audioBitsPerSecond: 32000 });
      mediaRecorderRef.current = recorder;

      // Silence auto-stop (VAD): stop automatically ~1.3s after user finishes speaking
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioContextRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 512;
          src.connect(analyser);
          const buf = new Uint8Array(analyser.fftSize);
          let hasSpoken = false;
          let lastSpeechAt = Date.now();
          vadTimerRef.current = window.setInterval(() => {
            if (!mediaRecorderRef.current || mediaRecorderRef.current.state !== 'recording') return;
            analyser.getByteTimeDomainData(buf);
            let maxDev = 0;
            for (let i = 0; i < buf.length; i += 1) {
              const dev = Math.abs(buf[i] - 128) / 128;
              if (dev > maxDev) maxDev = dev;
            }
            if (maxDev > 0.03) {
              hasSpoken = true;
              lastSpeechAt = Date.now();
            } else if (hasSpoken && Date.now() - lastSpeechAt > 1300) {
              try {
                mediaRecorderRef.current.stop();
              } catch {
                // Ignore stop error
              }
            }
          }, 150);
        }
      } catch {
        // Ignore AudioContext errors; user can still click Stop Mic
      }

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        if (vadTimerRef.current !== null) {
          window.clearInterval(vadTimerRef.current);
          vadTimerRef.current = null;
        }
        if (audioContextRef.current) {
          void audioContextRef.current.close().catch(() => {});
          audioContextRef.current = null;
        }
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        mediaRecorderRef.current = null;
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        audioChunksRef.current = [];
        if (blob.size === 0) {
          setPhase('captured');
          setStatusNote("Didn't catch any audio. Click Listen Again or type below.");
          return;
        }
        setPhase('transcribing');
        setStatusNote('Transcribing your voice via DayShield STT...');
        const reader = new FileReader();
        reader.onloadend = async () => {
          try {
            const b64 = String(reader.result || '').split(',')[1] || '';
            const cleanMime = (blob.type || 'audio/webm').split(';')[0].trim() || 'audio/webm';
            const tr = await dayShieldApi.transcribeAudio({
              audio_base64: b64,
              mime_type: cleanMime,
            });
            if (tr.ok && tr.transcript) {
              const rawText = tr.transcript.trim();
              const hasSendCommand = SEND_COMMAND_REGEX.test(rawText);
              const cleaned = rawText.replace(SEND_COMMAND_REGEX, '').trim();
              if (hasSendCommand && cleaned && !hasSubmittedRef.current) {
                hasSubmittedRef.current = true;
                stopRecognition();
                onSubmitRef.current(cleaned);
                onCloseRef.current();
                return;
              }
              finalTextRef.current = cleaned || rawText;
              setFinalTranscript(cleaned || rawText);
              setInterimTranscript('');
              setPhase('captured');
              setStatusNote('Transcribed your voice message. Ready to send.');
            } else {
              setPhase('error');
              setStatusNote(tr.error || 'Could not transcribe audio. Try typing below.');
            }
          } catch (err) {
            setPhase('error');
            setStatusNote(
              err instanceof ApiError
                ? `Transcription failed: ${err.detail}`
                : 'Transcription failed. Try typing below.'
            );
          }
        };
        reader.readAsDataURL(blob);
      };

      recorder.start();
      setPhase('listening');
      setStatusNote('Listening... Pause or say "send" when finished.');
    } catch {
      setPhase('error');
      setStatusNote('Microphone access was blocked. Allow mic permission or type below.');
    }
  }, [stopFallbackStream]);

  const startListening = useCallback(() => {
    stopRecognition();
    hasSubmittedRef.current = false;
    finalTextRef.current = '';
    setFinalTranscript('');
    setInterimTranscript('');

    if (typeof window === 'undefined') {
      setPhase('unsupported');
      setStatusNote('Voice input is unavailable in this environment.');
      return;
    }

    const speechWin = window as BrowserSpeechWindow;
    const Recognition = speechWin.SpeechRecognition || speechWin.webkitSpeechRecognition;

    if (!Recognition) {
      void startFallbackRecording();
      return;
    }

    try {
      const recognition = new Recognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = navigator.language || 'en-US';

      recognition.onstart = () => {
        setPhase('listening');
        setStatusNote('Listening... Say "send" when finished.');
      };

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let fullFinal = '';
        let fullInterim = '';

        for (let i = 0; i < event.results.length; i += 1) {
          const result = event.results[i];
          const text = result[0]?.transcript ?? '';
          if (result.isFinal) {
            fullFinal += `${text} `;
          } else {
            fullInterim += `${text} `;
          }
        }

        const cleanedFinal = fullFinal.trim();
        const cleanedInterim = fullInterim.trim();
        const combined = [cleanedFinal, cleanedInterim].filter(Boolean).join(' ').trim();

        if (SEND_COMMAND_REGEX.test(combined)) {
          const strippedMessage = combined.replace(SEND_COMMAND_REGEX, '').trim();
          if (strippedMessage && !hasSubmittedRef.current) {
            hasSubmittedRef.current = true;
            stopRecognition();
            onSubmitRef.current(strippedMessage);
            onCloseRef.current();
            return;
          }
          if (!strippedMessage) {
            setStatusNote('Say your question first, then say "send".');
          }
        }

        finalTextRef.current = cleanedFinal;
        setFinalTranscript(cleanedFinal);
        setInterimTranscript(cleanedInterim);
        if (combined && !SEND_COMMAND_REGEX.test(combined)) {
          setStatusNote('Hearing you clearly... Say "send" to submit.');
        }
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        if (event.error === 'aborted') return;
        if (event.error === 'no-speech') {
          setPhase('captured');
          setStatusNote("Didn't catch any audio. Click Listen Again or type below.");
          return;
        }
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setPhase('error');
          setStatusNote('Microphone access was blocked. Allow mic permission or type below.');
          return;
        }
        if (event.error === 'network') {
          stopRecognition();
          void startFallbackRecording();
          return;
        }
        setPhase('error');
        setStatusNote(`Voice capture paused (${event.error}). You can retry or type below.`);
      };

      recognition.onend = () => {
        recognitionRef.current = null;
        setInterimTranscript('');
        setPhase((current) => {
          if (current === 'error' || current === 'unsupported') return current;
          return 'captured';
        });
        setStatusNote((prev) =>
          finalTextRef.current.trim()
            ? 'Captured your voice message. Ready to send.'
            : prev.includes('blocked') || prev.includes('paused')
              ? prev
              : 'Ready — send your query or tap Listen Again.'
        );
      };

      recognitionRef.current = recognition;
      setPhase('listening');
      setStatusNote('Waiting to hear what you say...');
      recognition.start();
    } catch {
      setPhase('error');
      setStatusNote('Unable to access microphone right now. You can type your message below.');
    }
  }, [startFallbackRecording, stopRecognition]);

  useEffect(() => {
    if (!isOpen) {
      stopRecognition();
      return;
    }

    startListening();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopRecognition();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      stopRecognition();
    };
  }, [isOpen, startListening, stopRecognition]);

  if (!isOpen) return null;

  const displayedTranscript = [finalTranscript, interimTranscript].filter(Boolean).join(' ');
  const isListening = phase === 'listening';

  const handleStopAndReview = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        stopFallbackStream();
      }
      return;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        stopRecognition();
      }
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = displayedTranscript.trim();
    if (!cleaned || hasSubmittedRef.current) return;
    hasSubmittedRef.current = true;
    stopRecognition();
    onSubmitTranscript(cleaned);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Voice Command Listener"
      onClick={() => {
        stopRecognition();
        onClose();
      }}
      className="fixed inset-0 z-50 bg-surface-container-lowest/80 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-gradient-to-b from-surface-container to-surface-container-low border border-outline-variant/30 shadow-2xl overflow-hidden"
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between px-space-lg py-space-md border-b border-outline-variant/20 bg-surface-container-low/70">
          <div className="flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                isListening ? 'bg-tertiary animate-ping' : 'bg-primary'
              }`}
            />
            <span className="font-headline-sm text-headline-sm text-on-surface font-semibold">
              Voice Listener
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              stopRecognition();
              onClose();
            }}
            aria-label="Close voice listener"
            className="w-8 h-8 rounded-lg bg-surface-container-high hover:bg-surface-bright text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        {/* Dedicated Listening Robot Stage */}
        <div className="px-space-lg pt-space-lg pb-space-md flex flex-col items-center relative overflow-hidden">
          <div
            className={`pointer-events-none absolute top-10 w-52 h-52 rounded-full blur-3xl transition-opacity duration-500 ${
              isListening ? 'bg-tertiary/20 opacity-100' : 'bg-primary/15 opacity-60'
            }`}
          />

          <div className="relative flex items-center justify-center w-52 h-48">
            {isListening && (
              <>
                <div className="pointer-events-none absolute w-40 h-40 rounded-full border border-tertiary/45 animate-robo-sonar" />
                <div className="pointer-events-none absolute w-40 h-40 rounded-full border border-primary/40 animate-robo-sonar-delay" />
              </>
            )}

            {/* New Acoustic Listener Robo SVG */}
            <div className="animate-robo-listen relative z-10">
              <svg
                viewBox="0 0 200 180"
                className="w-48 h-44 drop-shadow-[0_12px_24px_rgba(0,0,0,0.55)]"
                fill="none"
                role="img"
                aria-label="DayShield listening robot waiting for user speech"
              >
                <defs>
                  <radialGradient id="listenShell" cx="35%" cy="22%" r="78%">
                    <stop offset="0%" stopColor="#434b63" />
                    <stop offset="55%" stopColor="#1e2333" />
                    <stop offset="100%" stopColor="#0d1018" />
                  </radialGradient>
                  <linearGradient id="listenRim" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#7bd0ff" stopOpacity="0.8" />
                    <stop offset="100%" stopColor="#d0bcff" stopOpacity="0.5" />
                  </linearGradient>
                  <radialGradient id="listenVisor" cx="45%" cy="30%" r="80%">
                    <stop offset="0%" stopColor="#121827" />
                    <stop offset="100%" stopColor="#05070d" />
                  </radialGradient>
                </defs>

                {/* Hover shadow */}
                <ellipse cx="100" cy="166" rx="36" ry="6" fill="#000000" fillOpacity="0.4" />

                {/* Attentive Body / Mic Core */}
                <path
                  d="M68 118 C68 112 132 112 132 118 L124 152 C122 160 78 160 76 152 Z"
                  fill="url(#listenShell)"
                  stroke="url(#listenRim)"
                  strokeWidth="1.5"
                />
                <circle
                  cx="100"
                  cy="136"
                  r="11"
                  fill="#090c14"
                  stroke="#7bd0ff"
                  strokeOpacity="0.45"
                  strokeWidth="1.4"
                />
                <circle
                  cx="100"
                  cy="136"
                  r={isListening ? '5' : '3.5'}
                  fill={isListening ? '#7bd0ff' : '#d0bcff'}
                />

                {/* Dual Acoustic Ear Dishes (flared to catch sound) */}
                <path
                  d="M44 52 C31 54 27 88 44 96 Z"
                  fill="#171d2c"
                  stroke={isListening ? '#7bd0ff' : '#d0bcff'}
                  strokeWidth="2"
                />
                <path
                  d="M156 52 C169 54 173 88 156 96 Z"
                  fill="#171d2c"
                  stroke={isListening ? '#7bd0ff' : '#d0bcff'}
                  strokeWidth="2"
                />

                {/* Incoming Sound Arcs around Left & Right Ears */}
                {isListening && (
                  <g stroke="#7bd0ff" strokeLinecap="round" strokeWidth="1.8" opacity="0.85">
                    <path d="M27 64 C22 70 22 78 27 84" />
                    <path d="M20 58 C13 68 13 80 20 90" opacity="0.55" />
                    <path d="M173 64 C178 70 178 78 173 84" />
                    <path d="M180 58 C187 68 187 80 180 90" opacity="0.55" />
                  </g>
                )}

                {/* Twin Sensor Antennas */}
                <line
                  x1="78"
                  y1="26"
                  x2="72"
                  y2="14"
                  stroke="#958ea0"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <circle cx="71" cy="12" r="3.5" fill={isListening ? '#7bd0ff' : '#958ea0'} />
                <line
                  x1="122"
                  y1="26"
                  x2="128"
                  y2="14"
                  stroke="#958ea0"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <circle cx="129" cy="12" r="3.5" fill={isListening ? '#d0bcff' : '#958ea0'} />

                {/* Rounded Head */}
                <rect
                  x="48"
                  y="26"
                  width="104"
                  height="82"
                  rx="36"
                  fill="url(#listenShell)"
                  stroke="url(#listenRim)"
                  strokeWidth="1.8"
                />

                {/* Visor */}
                <rect
                  x="60"
                  y="38"
                  width="80"
                  height="58"
                  rx="24"
                  fill="url(#listenVisor)"
                  stroke="#ffffff"
                  strokeOpacity="0.08"
                  strokeWidth="1"
                />

                {/* Curious Attentive Eyes */}
                <g
                  className="animate-agent-blink"
                  style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
                >
                  <circle cx="83" cy="60" r="8.5" fill="#7bd0ff" fillOpacity="0.2" />
                  <circle cx="83" cy="60" r="5.5" fill="#ffffff" />
                  <circle cx="84.5" cy="58.5" r="2" fill="#00354a" />

                  <circle cx="117" cy="60" r="8.5" fill="#7bd0ff" fillOpacity="0.2" />
                  <circle cx="117" cy="60" r="5.5" fill="#ffffff" />
                  <circle cx="118.5" cy="58.5" r="2" fill="#00354a" />
                </g>

                {/* Listening Sensor Mouth Line / Dots */}
                {isListening ? (
                  <g>
                    <circle cx="88" cy="80" r="2.2" fill="#7bd0ff" />
                    <circle cx="100" cy="80" r="3" fill="#ffffff" />
                    <circle cx="112" cy="80" r="2.2" fill="#d0bcff" />
                  </g>
                ) : (
                  <path
                    d="M91 79 C96 84 104 84 109 79"
                    stroke="#7bd0ff"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                )}
              </svg>
            </div>
          </div>

          {/* Live Listening Waveform */}
          <div className="flex items-center justify-center gap-1.5 h-6 mb-2" aria-hidden="true">
            {LISTENING_BAR_CLASSES.map((cls, idx) => (
              <span
                key={idx}
                className={`w-1 rounded-full transition-all ${
                  isListening
                    ? `h-5 bg-tertiary ${cls}`
                    : 'h-1.5 bg-outline-variant/60'
                }`}
              />
            ))}
          </div>

          <p className="font-label-mono-sm text-label-mono-sm text-tertiary text-center">
            {statusNote}
          </p>
        </div>

        {/* Captured Transcript + Actions */}
        <form onSubmit={handleSend} className="px-space-lg pb-space-lg space-y-space-md">
          <div className="space-y-1.5">
            <label
              htmlFor="voice-transcript-input"
              className="flex items-center justify-between gap-2 font-label-mono-sm text-label-mono-sm text-outline uppercase tracking-wider"
            >
              <span>What You Said</span>
              <span className="text-tertiary/90 normal-case tracking-normal">
                Say &ldquo;send&rdquo; to submit
              </span>
            </label>
            <textarea
              id="voice-transcript-input"
              rows={3}
              value={displayedTranscript}
              onChange={(e) => {
                setInterimTranscript('');
                finalTextRef.current = e.target.value;
                setFinalTranscript(e.target.value);
              }}
              placeholder={
                isListening
                  ? 'Speak now — your words will appear here...'
                  : 'Type or speak a question for DayShield AI...'
              }
              className="w-full rounded-xl bg-surface-container-lowest border border-outline-variant/25 focus:border-primary/60 px-space-md py-space-sm font-body-md text-body-md text-on-surface placeholder:text-outline outline-none resize-none"
            />
          </div>

          <div className="flex items-center justify-between gap-space-sm">
            {isListening ? (
              <button
                type="button"
                onClick={handleStopAndReview}
                className="px-space-md py-2 rounded-xl bg-surface-container-high hover:bg-surface-bright text-on-surface font-body-sm text-body-sm flex items-center gap-1.5 transition-colors"
              >
                <span className="material-symbols-outlined text-[18px] text-error">stop_circle</span>
                <span>Stop Mic</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={startListening}
                className="px-space-md py-2 rounded-xl bg-surface-container-high hover:bg-surface-bright text-tertiary font-body-sm text-body-sm flex items-center gap-1.5 transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]">mic</span>
                <span>Listen Again</span>
              </button>
            )}

            <div className="flex items-center gap-space-sm">
              <button
                type="button"
                onClick={() => {
                  stopRecognition();
                  onClose();
                }}
                className="px-space-md py-2 rounded-xl bg-surface-container-high hover:bg-surface-bright text-on-surface-variant font-body-sm text-body-sm transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!displayedTranscript.trim()}
                className="px-space-md py-2 rounded-xl bg-primary hover:bg-primary-fixed-dim disabled:opacity-45 disabled:cursor-not-allowed text-on-primary font-body-sm text-body-sm font-medium flex items-center gap-1.5 transition-all shadow-md"
              >
                <span>Send Query</span>
                <span className="material-symbols-outlined text-[18px]">send</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
