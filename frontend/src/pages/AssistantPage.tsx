import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { RobotSpeechState, SpeakingRobot } from '../components/SpeakingRobot';
import { VoiceListenerModal } from '../components/VoiceListenerModal';
import { useDayShield } from '../context/DayShieldContext';
import { ApiError } from '../lib/apiClient';
import { dayShieldApi } from '../lib/dayShieldApi';
import type { DetectScenariosResponse } from '../types/api';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  timestamp: string;
  text: string;
  actionLink?: { label: string; to: string };
}

const QUICK_PROMPTS = [
  'What are my events today and free slots?',
  'How will delays affect my whole day plan?',
  'Approve and send email',
  'Execute approved reschedule',
];

export const AssistantPage: React.FC = () => {
  const {
    activeAnalysis,
    selectedDate,
    origin,
    approvalTokens,
    setApprovalToken,
    refreshCalendar,
  } = useDayShield();

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'init',
      role: 'assistant',
      timestamp: 'Ready',
      text: 'Hi, I am DayShield AI. Ask me by voice or text about today’s calendar events, whole-day impact, or approved emails, WhatsApp messages, and reschedules.',
      actionLink: activeAnalysis
        ? { label: `Open Analysis (${activeAnalysis.analysis_id.slice(0, 8)})`, to: `/analysis/${activeAnalysis.analysis_id}` }
        : undefined,
    },
  ]);
  const [queryInput, setQueryInput] = useState('');
  const [sending, setSending] = useState(false);
  const [robotState, setRobotState] = useState<RobotSpeechState>('idle');
  const [robotCaption, setRobotCaption] = useState('Listening for calendar or recovery queries.');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);

  // MediaRecorder fallback state for browsers where SpeechRecognition hits network error
  const [isRecording, setIsRecording] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);

  // Proactive detect & explicit dispatch
  const [detectResult, setDetectResult] = useState<DetectScenariosResponse | null>(null);
  const [detectLoading, setDetectLoading] = useState(false);
  const [detectError, setDetectError] = useState<string | null>(null);
  const [dispatchChannel, setDispatchChannel] = useState<'gmail_draft' | 'gmail_send' | 'whatsapp_test'>('whatsapp_test');
  const [dispatchRecipient, setDispatchRecipient] = useState('');
  const [dispatchSubject, setDispatchSubject] = useState('Possible Delay Due to Travel Disruption');
  const [dispatchBody, setDispatchBody] = useState('');
  const [dispatchConfirmed, setDispatchConfirmed] = useState(false);
  const [dispatchResult, setDispatchResult] = useState<string | null>(null);

  const chatContainerRef = useRef<HTMLDivElement | null>(null);

  const speakAudio = useCallback(
    (text: string) => {
      if (!voiceEnabled) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        const synth = window.speechSynthesis;
        synth.cancel();
        if (synth.paused) synth.resume();

        const utterance = new SpeechSynthesisUtterance(text);
        const voices = synth.getVoices();
        const chosen =
          voices.find((v) => v.lang.toLowerCase() === 'en-in') ||
          voices.find((v) => v.lang.toLowerCase().startsWith('en')) ||
          voices[0];
        if (chosen) {
          utterance.voice = chosen;
          utterance.lang = chosen.lang;
        } else {
          utterance.lang = 'en-US';
        }
        utterance.rate = 1.02;
        utterance.onstart = () => setRobotState('speaking');
        utterance.onend = () => setRobotState('idle');
        utterance.onerror = () => setRobotState('idle');
        synth.speak(utterance);
        if (synth.paused) synth.resume();
      } catch {
        setRobotState('idle');
      }
    },
    [voiceEnabled]
  );

  useEffect(() => {
    if (messages.length > 1 && chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages]);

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

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      timestamp: new Date().toLocaleTimeString(),
      text,
    };
    setMessages((prev) => [...prev, userMsg]);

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

      setRobotCaption(res.reply);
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

  const handleToggleMicFallback = async () => {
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
        setVoiceStatus('Transcribing audio via /api/chatbot/transcribe...');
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
      setVoiceStatus('Recording... click Stop Mic when finished.');
    } catch (err) {
      setVoiceStatus(
        err instanceof Error ? `Mic permission denied: ${err.message}` : 'Microphone denied.'
      );
    }
  };

  const handleDetectScenarios = async () => {
    setDetectLoading(true);
    setDetectError(null);
    try {
      const res = await dayShieldApi.detectDynamicScenarios({
        date: selectedDate,
        origin_latitude: origin?.latitude ?? null,
        origin_longitude: origin?.longitude ?? null,
      });
      setDetectResult(res);
      if (res.draft_previews?.whatsapp?.message && !dispatchBody) {
        setDispatchBody(res.draft_previews.whatsapp.message);
      }
      if (res.draft_previews?.whatsapp?.recipient && !dispatchRecipient) {
        setDispatchRecipient(res.draft_previews.whatsapp.recipient);
      }
    } catch (err) {
      setDetectError(err instanceof ApiError ? err.detail : 'Detection failed.');
    } finally {
      setDetectLoading(false);
    }
  };

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setDispatchResult(null);
    if (!dispatchConfirmed) {
      setDispatchResult('Explicit user approval checkbox is required before dispatching.');
      return;
    }
    try {
      const res = await dayShieldApi.dispatchCommunication({
        channel: dispatchChannel,
        recipient: dispatchRecipient.trim(),
        subject: dispatchSubject.trim(),
        body: dispatchBody.trim(),
        approved_by_user: true,
      });
      setDispatchResult(`Dispatched (${res.channel}): ${JSON.stringify(res.result)}`);
      setDispatchConfirmed(false);
    } catch (err) {
      setDispatchResult(err instanceof ApiError ? `Error: ${err.detail}` : 'Dispatch failed.');
    }
  };

  return (
    <div className="flex flex-col w-full px-margin-mobile lg:px-margin py-space-xl max-w-[1440px] mx-auto gap-space-xl">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-xl items-start">
        {/* Left: Speaking Robot & Active Briefing Context */}
        <div className="lg:col-span-4 flex flex-col gap-space-md">
          <SpeakingRobot
            status={robotState}
            caption={robotCaption}
            voiceEnabled={voiceEnabled}
            onToggleVoice={() => setVoiceEnabled((v) => !v)}
            onReplay={() => speakAudio(robotCaption)}
          />

          <div className="bg-surface-container p-space-lg rounded-xl shadow-lg flex flex-col gap-space-sm">
            <div className="flex items-center justify-between">
              <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant uppercase tracking-wider">
                Active Briefing Context
              </span>
              <span className="font-label-mono-sm text-label-mono-sm text-tertiary">
                {activeAnalysis
                  ? `+${activeAnalysis.commute_assessment?.delay_minutes ?? 0}m Shift`
                  : 'Live Ready'}
              </span>
            </div>
            <div className="flex justify-between text-body-sm">
              <span className="text-on-surface-variant">Origin</span>
              <span className="text-on-surface font-medium truncate max-w-[60%]">
                {origin?.label || 'Not set'}
              </span>
            </div>
            <div className="flex justify-between text-body-sm">
              <span className="text-on-surface-variant">Guardrail</span>
              <span className="text-tertiary font-label-mono-sm">Read-Only • Token Gated</span>
            </div>
            {activeAnalysis ? (
              <Link
                to={`/analysis/${activeAnalysis.analysis_id}`}
                className="mt-1 w-full py-space-xs px-space-md rounded-lg bg-surface-container-high hover:bg-surface-bright text-primary font-label-mono-sm text-label-mono-sm flex items-center justify-between"
              >
                <span>Open Analysis Detail ({activeAnalysis.analysis_id.slice(0, 8)})</span>
                <span>→</span>
              </Link>
            ) : (
              <Link
                to="/run"
                className="mt-1 w-full py-space-xs px-space-md rounded-lg bg-surface-container-high hover:bg-surface-bright text-primary font-label-mono-sm text-label-mono-sm flex items-center justify-between"
              >
                <span>Run Live Analysis</span>
                <span>→</span>
              </Link>
            )}
          </div>
        </div>

        {/* Right: DayShield AI Assistant */}
        <div className="lg:col-span-8 bg-surface-container p-space-xl rounded-xl shadow-lg flex flex-col gap-space-md min-h-[540px]">
          <div className="flex items-center justify-between flex-wrap gap-space-sm border-b border-outline-variant/20 pb-space-sm">
            <div className="flex items-center gap-space-sm">
              <span className="w-2.5 h-2.5 rounded-full bg-tertiary animate-pulse" />
              <h1 className="font-headline-md text-headline-md text-on-surface">
                DayShield AI Assistant
              </h1>
              <span className="px-2 py-0.5 rounded-full bg-surface-container-high font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                Advisory Mode
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                setMessages([
                  {
                    id: 'init',
                    role: 'assistant',
                    timestamp: 'Ready',
                    text: 'Hi, I am DayShield AI. Ask me by voice or text about today’s calendar events, whole-day impact, or approved emails, WhatsApp messages, and reschedules.',
                  },
                ])
              }
              className="px-3 py-1 rounded-lg bg-surface-container-high hover:bg-surface-bright text-on-surface font-label-mono-sm text-label-mono-sm"
            >
              Reset
            </button>
          </div>

          <div
            ref={chatContainerRef}
            className="flex-1 min-h-[280px] max-h-[380px] overflow-y-auto bg-surface-container-low p-space-md rounded-xl flex flex-col gap-space-sm"
          >
            {messages.map((m) => (
              <div
                key={m.id}
                className={`p-space-md rounded-lg max-w-[85%] ${
                  m.role === 'user'
                    ? 'self-end bg-primary/20 text-on-surface'
                    : 'self-start bg-surface-container text-on-surface'
                }`}
              >
                <div className="font-label-mono-sm text-label-mono-sm text-on-surface-variant mb-1 flex items-center justify-between gap-2">
                  <span>
                    {m.role === 'user' ? 'You' : 'DayShield AI'} • {m.timestamp}
                  </span>
                  {m.role === 'assistant' && (
                    <button
                      type="button"
                      onClick={() => speakAudio(m.text)}
                      title="Speak message"
                      className="text-tertiary hover:text-primary"
                    >
                      <span className="material-symbols-outlined text-[15px]">volume_up</span>
                    </button>
                  )}
                </div>
                <div className="text-body-md whitespace-pre-wrap">{m.text}</div>
                {m.actionLink && (
                  <Link
                    to={m.actionLink.to}
                    className="inline-block mt-2 font-label-mono-sm text-label-mono-sm text-primary underline"
                  >
                    {m.actionLink.label} →
                  </Link>
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-space-xs">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => handleSendMessage(q)}
                className="px-space-sm py-1 rounded-full bg-surface-container-low hover:bg-surface-container-high text-on-surface font-label-mono-sm text-label-mono-sm"
              >
                {q}
              </button>
            ))}
          </div>

          {voiceStatus && (
            <div className="text-body-sm text-tertiary">{voiceStatus}</div>
          )}

          <div className="flex gap-space-sm flex-wrap sm:flex-nowrap">
            <input
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
              placeholder="Ask DayShield AI about delays, schedule risk, or recovery steps..."
              className="flex-1 px-space-md py-space-sm rounded-lg bg-surface-container-low border border-outline-variant/40 text-on-surface"
            />
            <button
              type="button"
              onClick={() => setIsVoiceModalOpen(true)}
              className="px-space-md py-space-sm rounded-lg bg-secondary/20 text-secondary hover:bg-secondary/30 font-label-mono-sm text-label-mono-sm font-semibold flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[16px]">mic</span>
              <span>Speak</span>
            </button>
            <button
              type="button"
              onClick={handleToggleMicFallback}
              className={`px-space-md py-space-sm rounded-lg font-label-mono-sm text-label-mono-sm font-semibold ${
                isRecording
                  ? 'bg-error text-on-error'
                  : 'bg-surface-container-high text-on-surface hover:bg-surface-bright'
              }`}
              title="Backend audio transcription fallback"
            >
              {isRecording ? 'Stop Mic' : 'Rec STT'}
            </button>
            <button
              type="button"
              disabled={sending || !queryInput.trim()}
              onClick={() => handleSendMessage()}
              className="px-space-lg py-space-sm rounded-lg bg-primary text-on-primary font-label-mono-sm text-label-mono-sm font-semibold disabled:opacity-50"
            >
              {sending ? '...' : 'Ask'}
            </button>
          </div>
        </div>
      </div>

      {/* Proactive Scenario Detection & Explicit Dispatch */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-space-xl">
        <div className="bg-surface-container p-space-xl rounded-xl shadow-lg flex flex-col gap-space-md">
          <div className="flex items-center justify-between">
            <h2 className="font-headline-sm text-headline-sm text-on-surface">
              Dynamic Scenario Detection
            </h2>
            <button
              type="button"
              disabled={detectLoading}
              onClick={handleDetectScenarios}
              className="px-space-md py-space-xs rounded-lg bg-primary text-on-primary font-label-mono-sm text-label-mono-sm font-semibold disabled:opacity-50"
            >
              {detectLoading ? 'Detecting...' : 'Detect Scenarios'}
            </button>
          </div>
          {detectError && <div className="text-error text-body-sm">{detectError}</div>}
          {!detectResult ? (
            <div className="text-on-surface-variant text-body-sm">
              Calls <code>POST /api/assistant/detect</code> using your calendar, origin, weather,
              OSRM, and Gmail signals.
            </div>
          ) : (
            <div className="flex flex-col gap-space-sm">
              <div className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                Date: {detectResult.date} • Calendar: {detectResult.calendar_source} (
                {detectResult.events_count} events)
              </div>
              {detectResult.detected_scenarios.length === 0 ? (
                <div className="text-tertiary text-body-sm">No dynamic disruptions detected.</div>
              ) : (
                detectResult.detected_scenarios.map((s, idx) => (
                  <div key={idx} className="p-space-md rounded-lg bg-surface-container-low">
                    <div className="font-semibold text-on-surface">{s.title}</div>
                    <div className="text-body-sm text-on-surface-variant">{s.trigger}</div>
                    <div className="text-body-sm text-tertiary mt-1">{s.recommended_next_step}</div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        <form
          onSubmit={handleDispatch}
          className="bg-surface-container p-space-xl rounded-xl shadow-lg flex flex-col gap-space-sm"
        >
          <h2 className="font-headline-sm text-headline-sm text-on-surface">
            Approval-Gated Communication Dispatch
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-sm">
            <div>
              <label className="block font-label-mono-sm text-label-mono-sm text-on-surface-variant mb-1">
                Channel
              </label>
              <select
                value={dispatchChannel}
                onChange={(e) =>
                  setDispatchChannel(
                    e.target.value as 'gmail_draft' | 'gmail_send' | 'whatsapp_test'
                  )
                }
                className="w-full px-space-sm py-space-xs rounded-lg bg-surface-container-low border border-outline-variant/40 text-on-surface"
              >
                <option value="whatsapp_test">whatsapp_test</option>
                <option value="gmail_draft">gmail_draft</option>
                <option value="gmail_send">gmail_send</option>
              </select>
            </div>
            <div>
              <label className="block font-label-mono-sm text-label-mono-sm text-on-surface-variant mb-1">
                Recipient
              </label>
              <input
                value={dispatchRecipient}
                onChange={(e) => setDispatchRecipient(e.target.value)}
                placeholder="+919876543210 or email@example.com"
                className="w-full px-space-sm py-space-xs rounded-lg bg-surface-container-low border border-outline-variant/40 text-on-surface"
              />
            </div>
          </div>
          {dispatchChannel !== 'whatsapp_test' && (
            <input
              value={dispatchSubject}
              onChange={(e) => setDispatchSubject(e.target.value)}
              placeholder="Subject"
              className="w-full px-space-sm py-space-xs rounded-lg bg-surface-container-low border border-outline-variant/40 text-on-surface"
            />
          )}
          <textarea
            rows={3}
            value={dispatchBody}
            onChange={(e) => setDispatchBody(e.target.value)}
            placeholder="Message body..."
            className="w-full px-space-sm py-space-xs rounded-lg bg-surface-container-low border border-outline-variant/40 text-on-surface"
          />
          <label className="flex items-center gap-2 text-body-sm text-on-surface">
            <input
              type="checkbox"
              checked={dispatchConfirmed}
              onChange={(e) => setDispatchConfirmed(e.target.checked)}
            />
            I explicitly approve sending/saving this communication (`approved_by_user=true`)
          </label>
          <button
            type="submit"
            disabled={!dispatchConfirmed || !dispatchRecipient.trim() || !dispatchBody.trim()}
            className="px-space-lg py-space-xs rounded-lg bg-tertiary text-on-tertiary font-label-mono-sm text-label-mono-sm font-semibold disabled:opacity-40 self-start"
          >
            Dispatch Approved Communication
          </button>
          {dispatchResult && (
            <div className="text-body-sm text-on-surface-variant mt-1 break-all whitespace-pre-wrap overflow-x-auto">
              {dispatchResult}
            </div>
          )}
        </form>
      </section>

      <VoiceListenerModal
        isOpen={isVoiceModalOpen}
        onClose={() => setIsVoiceModalOpen(false)}
        onSubmitTranscript={(transcript: string) => {
          setIsVoiceModalOpen(false);
          handleSendMessage(transcript);
        }}
      />
    </div>
  );
};
