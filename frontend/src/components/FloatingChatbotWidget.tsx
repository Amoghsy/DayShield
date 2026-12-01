import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDayShield } from '../context/DayShieldContext';
import { ApiError } from '../lib/apiClient';
import { dayShieldApi } from '../lib/dayShieldApi';
import { AIAgentAvatar } from './AIAgentAvatar';
import { VoiceListenerModal } from './VoiceListenerModal';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  timestamp: string;
  text: string;
  actionLink?: { label: string; to: string };
}

const QUICK_PROMPTS = [
  "What are today's events?",
  'Whole-day impact?',
  'Approve & send email',
  'Execute reschedule',
];

export const FloatingChatbotWidget: React.FC = () => {
  const {
    activeAnalysis,
    selectedDate,
    approvalTokens,
    setApprovalToken,
    refreshCalendar,
  } = useDayShield();

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'popup-init',
      role: 'assistant',
      timestamp: 'Ready',
      text: 'Hi! Tap Speak or type to ask about today’s events, whole-day impact, or approved emails, WhatsApp messages, and reschedules.',
    },
  ]);
  const [queryInput, setQueryInput] = useState('');
  const [sending, setSending] = useState(false);
  const [robotState, setRobotState] = useState<'idle' | 'thinking' | 'speaking'>('idle');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const speakAudio = useCallback(
    (text: string) => {
      if (!voiceEnabled) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'en-IN';
      utterance.rate = 1.02;
      utterance.onstart = () => setRobotState('speaking');
      utterance.onend = () => setRobotState('idle');
      window.speechSynthesis.speak(utterance);
    },
    [voiceEnabled]
  );

  useEffect(() => {
    if (isOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleSendMessage = async (textOverride?: string) => {
    const text = (textOverride ?? queryInput).trim();
    if (!text || sending) return;
    setQueryInput('');
    setSending(true);
    setRobotState('thinking');

    setMessages((prev) => [
      ...prev,
      {
        id: `u-${Date.now()}`,
        role: 'user',
        timestamp: new Date().toLocaleTimeString(),
        text,
      },
    ]);

    try {
      const res = await dayShieldApi.sendChatMessage({
        message: text,
        analysis_id: activeAnalysis?.analysis_id ?? null,
        date: selectedDate,
        approval_tokens: approvalTokens,
      });

      if (res.issued_tokens) {
        Object.entries(res.issued_tokens).forEach(([k, v]) => setApprovalToken(k, v));
      }
      if (res.executed_results?.length) {
        refreshCalendar().catch(() => {});
      }

      setRobotState('speaking');
      speakAudio(res.reply);

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          timestamp: new Date().toLocaleTimeString(),
          text: res.reply,
          actionLink: activeAnalysis
            ? { label: 'View Approval Center', to: `/analysis/${activeAnalysis.analysis_id}` }
            : undefined,
        },
      ]);
    } catch (err) {
      const msg = err instanceof ApiError ? err.detail : 'Chatbot request failed.';
      setRobotState('idle');
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          timestamp: new Date().toLocaleTimeString(),
          text: `Error: ${msg}`,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleToggleMic = async () => {
    setVoiceStatus(null);
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setIsVoiceModalOpen(true);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      chunksRef.current = [];
      const mime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
      const recorder = mime
        ? new MediaRecorder(stream, { mimeType: mime })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        setIsRecording(false);
        stream.getTracks().forEach((t) => t.stop());
        setVoiceStatus('Transcribing voice...');
        try {
          const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
          const reader = new FileReader();
          reader.onloadend = async () => {
            const b64 = String(reader.result || '').split(',')[1] || '';
            const tr = await dayShieldApi.transcribeAudio({
              audio_base64: b64,
              mime_type: blob.type || 'audio/webm',
            });
            if (tr.ok && tr.transcript) {
              setVoiceStatus(null);
              await handleSendMessage(tr.transcript);
            } else {
              setVoiceStatus(tr.error || 'Could not transcribe audio.');
            }
          };
          reader.readAsDataURL(blob);
        } catch (err) {
          setVoiceStatus(err instanceof ApiError ? err.detail : 'Transcription failed.');
        }
      };
      recorder.start();
      setIsRecording(true);
      setVoiceStatus('Recording... tap Stop Mic when finished.');
    } catch (err) {
      setVoiceStatus(
        err instanceof Error ? `Mic permission denied: ${err.message}` : 'Microphone denied.'
      );
    }
  };

  return (
    <aside className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 flex flex-col items-end gap-space-sm">
      {isOpen && (
        <div className="w-[92vw] sm:w-[420px] h-[min(520px,calc(100vh-8.5rem))] bg-surface-container/95 backdrop-blur-xl border border-primary/35 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          {/* Header */}
          <div className="p-space-md bg-surface-container-low/95 border-b border-outline-variant/25 flex items-center justify-between gap-space-sm shrink-0">
            <div className="flex items-center gap-space-sm min-w-0">
              <div className="w-10 h-10 shrink-0 rounded-full bg-surface-container-high flex items-center justify-center border border-primary/30">
                <AIAgentAvatar sizeClass="w-9 h-9" />
              </div>
              <div className="min-w-0">
                <div className="font-headline-sm text-headline-sm text-on-surface truncate">
                  DayShield Voice Assistant
                </div>
                <div className="font-label-mono-sm text-label-mono-sm text-tertiary truncate">
                  {robotState === 'speaking'
                    ? 'Speaking...'
                    : robotState === 'thinking'
                      ? 'Thinking...'
                      : 'Ready • Calendar & Actions'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const next = !voiceEnabled;
                  setVoiceEnabled(next);
                  if (!next) window.speechSynthesis?.cancel();
                }}
                className="px-2 py-1 rounded-lg bg-surface-container-high text-on-surface font-label-mono-sm text-label-mono-sm"
                title="Toggle spoken replies"
              >
                {voiceEnabled ? 'TTS On' : 'TTS Off'}
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close chatbot"
                className="w-8 h-8 rounded-lg bg-surface-container-high text-on-surface-variant hover:text-on-surface flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>
          </div>

          {/* Quick Prompts */}
          <div className="px-space-md py-space-xs flex flex-wrap gap-1 shrink-0 border-b border-outline-variant/15">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => handleSendMessage(q)}
                className="px-2 py-0.5 rounded-full bg-surface-container-low hover:bg-surface-container-high text-on-surface font-label-mono-sm text-label-mono-sm"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Messages */}
          <div className="flex-1 min-h-0 overflow-y-auto px-space-md py-space-sm flex flex-col gap-2">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`p-space-sm rounded-lg text-body-sm max-w-[90%] ${
                  m.role === 'user'
                    ? 'self-end bg-primary/20 text-on-surface'
                    : 'self-start bg-surface-container-low text-on-surface'
                }`}
              >
                <div className="font-label-mono-sm text-label-mono-sm text-on-surface-variant mb-0.5">
                  {m.role === 'user' ? 'You' : 'DayShield'} • {m.timestamp}
                </div>
                <div className="whitespace-pre-wrap">{m.text}</div>
                {m.actionLink && (
                  <Link
                    to={m.actionLink.to}
                    onClick={() => setIsOpen(false)}
                    className="inline-block mt-1 font-label-mono-sm text-label-mono-sm text-primary underline"
                  >
                    {m.actionLink.label} →
                  </Link>
                )}
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          {/* Input + Voice Controls */}
          <div className="p-space-md border-t border-outline-variant/25 bg-surface-container-low/80 flex flex-col gap-2">
            {voiceStatus && (
              <div className="font-label-mono-sm text-label-mono-sm text-tertiary">
                {voiceStatus}
              </div>
            )}
            <div className="flex gap-2">
              <input
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                placeholder="Ask about events, delays, or approve..."
                className="flex-1 px-space-sm py-space-xs rounded-lg bg-surface-container border border-outline-variant/40 text-on-surface text-body-sm"
              />
              <button
                type="button"
                onClick={handleToggleMic}
                title="Voice input"
                className={`px-3 py-space-xs rounded-lg font-label-mono-sm text-label-mono-sm font-semibold ${
                  isRecording
                    ? 'bg-error text-on-error'
                    : 'bg-surface-container-high text-primary hover:bg-surface-bright'
                }`}
              >
                {isRecording ? 'Stop' : 'Mic'}
              </button>
              <button
                type="button"
                disabled={sending || !queryInput.trim()}
                onClick={() => handleSendMessage()}
                className="px-3 py-space-xs rounded-lg bg-primary text-on-primary font-label-mono-sm text-label-mono-sm font-semibold disabled:opacity-50"
              >
                {sending ? '...' : 'Send'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Robo Icon Trigger */}
      <div className="group flex items-center gap-space-md">
        {!isOpen && (
          <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none px-space-md py-space-xs rounded-lg bg-surface-container-highest shadow-xl">
            <span className="font-label-mono-sm text-label-mono-sm text-on-surface">
              Ask DayShield AI
            </span>
          </div>
        )}
        <button
          type="button"
          onClick={() => setIsOpen((v) => !v)}
          aria-label={isOpen ? 'Close DayShield AI Chatbot' : 'Open DayShield AI Chatbot'}
          className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-surface-container-high/95 backdrop-blur-md border border-primary/40 flex items-center justify-center shadow-[0_0_36px_rgba(160,120,255,0.45),0_0_16px_rgba(123,208,255,0.35)] hover:scale-110 active:scale-95 transition-all overflow-hidden"
        >
          <AIAgentAvatar sizeClass="w-14 h-14 sm:w-[70px] sm:h-[70px]" />
        </button>
      </div>

      <VoiceListenerModal
        isOpen={isVoiceModalOpen}
        onClose={() => setIsVoiceModalOpen(false)}
        onSubmitTranscript={(transcript: string) => {
          setIsVoiceModalOpen(false);
          handleSendMessage(transcript);
        }}
      />
    </aside>
  );
};
