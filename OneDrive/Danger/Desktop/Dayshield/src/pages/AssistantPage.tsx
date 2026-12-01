import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { RobotSpeechState, SpeakingRobot } from '../components/SpeakingRobot';
import { VoiceListenerModal } from '../components/VoiceListenerModal';
import { useDayShield } from '../context/DayShieldContext';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  timestamp: string;
  text: string;
  actionLink?: {
    label: string;
    to: string;
  };
}

const QUICK_PROMPTS = [
  { label: 'Summarise my day', query: 'Summarise my day.' },
  { label: 'Why is Jury Pitch at risk?', query: 'Why is the Jury Pitch flagged as high risk?' },
  { label: 'Explain Plan Alpha', query: 'Explain the recommended Plan Alpha recovery.' },
  { label: 'Actions needing approval', query: 'Which actions need my approval?' },
];

export const AssistantPage: React.FC = () => {
  const { activeScenario, googleConnected } = useDayShield();

  const initialGreeting = `Hi, I'm DayShield AI. ${activeScenario.atRiskEvent.title} is flagged at +${activeScenario.delayMinutes}m delay along ${activeScenario.corridor}. Plan Alpha recommends switching the first 15m to Google Meet and shifting Mentor Sync to preserve 100% day integrity.`;

  const buildInitialMessages = useCallback(
    (): ChatMessage[] => [
      {
        id: 'init-greeting',
        role: 'assistant',
        timestamp: 'Live Briefing',
        text: initialGreeting,
        actionLink: {
          label: `Review Plan Alpha (${activeScenario.id.toUpperCase()})`,
          to: `/analysis/${activeScenario.id}`,
        },
      },
    ],
    [activeScenario.id, initialGreeting]
  );

  const [messages, setMessages] = useState<ChatMessage[]>(buildInitialMessages);
  const [queryInput, setQueryInput] = useState('');
  const [selectedModel, setSelectedModel] = useState('neural-24');
  const [robotState, setRobotState] = useState<RobotSpeechState>('speaking');
  const [robotCaption, setRobotCaption] = useState<string>(initialGreeting);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [isVoiceModalOpen, setIsVoiceModalOpen] = useState(false);

  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const streamIntervalRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (streamIntervalRef.current !== null) {
      window.clearInterval(streamIntervalRef.current);
      streamIntervalRef.current = null;
    }
  }, []);

  const stopSpeechAudio = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const speakAudio = useCallback(
    (text: string, forceAudio = false) => {
      if (!voiceEnabled && !forceAudio) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.03;
      utterance.pitch = 1.05;
      utterance.onend = () => {
        setRobotState('idle');
      };
      window.speechSynthesis.speak(utterance);
    },
    [voiceEnabled]
  );

  // Brief speaking welcome animation when opening the page
  useEffect(() => {
    setRobotState('speaking');
    setRobotCaption(initialGreeting);
    timerRef.current = window.setTimeout(() => {
      setRobotState('idle');
    }, 3200);

    return () => {
      clearTimers();
      stopSpeechAudio();
    };
  }, [clearTimers, initialGreeting, stopSpeechAudio]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const generateReply = (prompt: string): { text: string; includeActionLink: boolean } => {
    const lower = prompt.toLowerCase();

    if (lower.includes('calendar') || lower.includes('connect')) {
      return {
        text: `Google Calendar sync is currently ${
          googleConnected ? 'active and verified' : 'awaiting authorization'
        }. You can review read/draft OAuth scopes in Settings — autonomous writes remain disabled.`,
        includeActionLink: false,
      };
    }

    if (lower.includes('approval') || lower.includes('token')) {
      return {
        text: `All ${activeScenario.actions.length} recovery actions for ${activeScenario.id.toUpperCase()} stay queued until you sign an ephemeral approval token (300s TTL) inside Analysis Detail.`,
        includeActionLink: true,
      };
    }

    if (lower.includes('summarise') || lower.includes('day')) {
      return {
        text: `Today tracks ${activeScenario.timeline.length} commitments. Your primary alert is ${activeScenario.title} (+${activeScenario.delayMinutes}m delay), putting "${activeScenario.atRiskEvent.title}" at ${activeScenario.bufferDeltaMinutes}m deficit. Plan Alpha restores full schedule integrity.`,
        includeActionLink: true,
      };
    }

    if (lower.includes('risk') || lower.includes('pitch') || lower.includes('why')) {
      return {
        text: `${activeScenario.atRiskEvent.title} at ${activeScenario.atRiskEvent.deadlineTime} IST is flagged high risk because corridor speed on ${activeScenario.corridor} dropped to ${activeScenario.averageSpeedKmh} km/h, shifting projected arrival to ${activeScenario.projectedEta} IST.`,
        includeActionLink: true,
      };
    }

    if (lower.includes('plan') || lower.includes('recovery') || lower.includes('explain')) {
      return {
        text: `Plan Alpha protects "${activeScenario.atRiskEvent.title}" with two non-destructive steps: start the first 15m via Google Meet from transit, then shift the secondary Mentor Sync to the afternoon buffer window.`,
        includeActionLink: true,
      };
    }

    return {
      text: `Checked "${prompt}" against live ${activeScenario.corridor} telemetry (+${activeScenario.delayMinutes}m delay, ${activeScenario.averageSpeedKmh} km/h). Plan Alpha remains the safest zero-drop mitigation path.`,
      includeActionLink: true,
    };
  };

  const animateRobotSpeakingText = useCallback(
    (msgId: string, fullText: string, includeActionLink: boolean) => {
      clearTimers();
      setRobotState('speaking');
      setRobotCaption(fullText);
      speakAudio(fullText);

      const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const aiMsg: ChatMessage = {
        id: msgId,
        role: 'assistant',
        timestamp: 'Just now',
        text: prefersReduced ? fullText : '',
        actionLink: includeActionLink
          ? {
              label: 'Open Analysis Detail',
              to: `/analysis/${activeScenario.id}`,
            }
          : undefined,
      };

      setMessages((prev) => [...prev, aiMsg]);

      if (prefersReduced) {
        timerRef.current = window.setTimeout(() => setRobotState('idle'), 1800);
        return;
      }

      const words = fullText.split(' ');
      let wordIndex = 0;

      streamIntervalRef.current = window.setInterval(() => {
        wordIndex += 2;
        const nextSlice = words.slice(0, wordIndex).join(' ');
        setMessages((prev) =>
          prev.map((m) => (m.id === msgId ? { ...m, text: nextSlice } : m))
        );

        if (wordIndex >= words.length) {
          if (streamIntervalRef.current !== null) {
            window.clearInterval(streamIntervalRef.current);
            streamIntervalRef.current = null;
          }
          timerRef.current = window.setTimeout(() => {
            setRobotState('idle');
          }, 900);
        }
      }, 65);
    },
    [activeScenario.id, clearTimers, speakAudio]
  );

  const dispatchQuery = (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;

    clearTimers();
    stopSpeechAudio();

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      timestamp: 'Just now',
      text: trimmed,
    };

    setMessages((prev) => [...prev, userMsg]);
    setQueryInput('');
    setRobotState('thinking');
    setRobotCaption(`Evaluating "${trimmed}" against live telemetry...`);

    const reply = generateReply(trimmed);

    timerRef.current = window.setTimeout(() => {
      animateRobotSpeakingText(`a-${Date.now()}`, reply.text, reply.includeActionLink);
    }, 550);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    dispatchQuery(queryInput);
  };

  const handleReplayMessage = (text: string) => {
    clearTimers();
    setRobotState('speaking');
    setRobotCaption(text);
    speakAudio(text, voiceEnabled);

    if (!voiceEnabled) {
      const duration = Math.min(4800, Math.max(2000, text.length * 32));
      timerRef.current = window.setTimeout(() => {
        setRobotState('idle');
      }, duration);
    }
  };

  const handleToggleVoice = () => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      if (!next) {
        stopSpeechAudio();
      } else {
        const latestAssistant = [...messages]
          .reverse()
          .find((m) => m.role === 'assistant' && m.text.trim().length > 0);
        if (latestAssistant) {
          setRobotState('speaking');
          setRobotCaption(latestAssistant.text);
          speakAudio(latestAssistant.text, true);
        }
      }
      return next;
    });
  };

  const handleResetSession = () => {
    clearTimers();
    stopSpeechAudio();
    setQueryInput('');
    setMessages(buildInitialMessages());
    setRobotState('speaking');
    setRobotCaption(initialGreeting);
    timerRef.current = window.setTimeout(() => setRobotState('idle'), 2800);
  };

  const latestAssistantText =
    [...messages].reverse().find((m) => m.role === 'assistant' && m.text.trim().length > 0)
      ?.text ?? initialGreeting;

  return (
    <div className="flex flex-col w-full">
      <div className="w-full px-margin-mobile lg:px-margin py-space-lg max-w-[1380px] mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter items-stretch">
          {/* LEFT: SPEAKING ROBOT STAGE + ESSENTIAL CONTEXT */}
          <div className="lg:col-span-4 flex flex-col gap-space-md">
            <SpeakingRobot
              status={robotState}
              caption={robotCaption}
              voiceEnabled={voiceEnabled}
              onToggleVoice={handleToggleVoice}
              onReplay={() => handleReplayMessage(latestAssistantText)}
            />

            {/* Single concise telemetry briefing card */}
            <div className="rounded-2xl bg-surface-container border border-outline-variant/25 p-space-md space-y-space-sm">
              <div className="flex items-center justify-between">
                <span className="font-label-mono-sm text-label-mono-sm text-outline uppercase tracking-wider">
                  Active Briefing Context
                </span>
                <span className="font-label-mono-sm text-label-mono-sm text-error">
                  +{activeScenario.delayMinutes}m Shift
                </span>
              </div>

              <div className="rounded-xl bg-surface-container-low px-space-md py-space-sm space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-body-sm">
                  <span className="text-on-surface-variant">Corridor</span>
                  <span className="font-medium text-on-surface truncate">
                    {activeScenario.nodes[0].label} → {activeScenario.nodes[2].label}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-body-sm">
                  <span className="text-on-surface-variant">At-Risk Event</span>
                  <span className="font-medium text-error truncate">
                    {activeScenario.atRiskEvent.title}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-body-sm">
                  <span className="text-on-surface-variant">Guardrail</span>
                  <span className="font-label-mono-sm text-label-mono-sm text-tertiary">
                    Read-Only • Token Gated
                  </span>
                </div>
              </div>

              <Link
                to={`/analysis/${activeScenario.id}`}
                className="w-full flex items-center justify-between px-space-md py-2 rounded-xl bg-surface-container-high hover:bg-surface-bright text-on-surface text-body-sm font-medium transition-colors"
              >
                <span>Open Analysis Detail ({activeScenario.id.toUpperCase()})</span>
                <span className="material-symbols-outlined text-primary text-[18px]">
                  arrow_forward
                </span>
              </Link>
            </div>
          </div>

          {/* RIGHT: CLEAN CONVERSATIONAL STUDIO */}
          <div className="lg:col-span-8 flex flex-col rounded-2xl bg-surface-container border border-outline-variant/25 shadow-2xl overflow-hidden lg:h-[calc(100vh-8.5rem)] lg:min-h-[600px] lg:max-h-[760px]">
            {/* Minimal Header */}
            <div className="flex flex-wrap items-center justify-between gap-space-sm px-space-lg py-space-md border-b border-outline-variant/20 bg-surface-container-low/60">
              <div className="flex items-center gap-space-sm">
                <div className="w-2.5 h-2.5 rounded-full bg-tertiary shadow-[0_0_8px_#7bd0ff]" />
                <h1 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                  DayShield AI Assistant
                </h1>
                <span className="hidden sm:inline-block px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant font-label-mono-sm text-label-mono-sm">
                  Advisory Mode
                </span>
              </div>

              <div className="flex items-center gap-space-sm">
                <select
                  aria-label="Select AI Model"
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  className="bg-surface-container-high border border-outline-variant/25 rounded-lg px-2.5 py-1.5 font-label-mono-sm text-label-mono-sm text-on-surface-variant outline-none cursor-pointer hover:text-on-surface"
                >
                  <option value="neural-24" className="bg-surface-container text-on-surface">
                    DayShield Neural v2.4
                  </option>
                  <option value="defense-agent" className="bg-surface-container text-on-surface">
                    Defense Agent v1.9
                  </option>
                </select>

                <button
                  type="button"
                  onClick={handleResetSession}
                  title="New Intelligence Session"
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-surface-container-high hover:bg-surface-bright text-on-surface-variant hover:text-on-surface font-label-mono-sm text-label-mono-sm transition-colors border border-outline-variant/25"
                >
                  <span className="material-symbols-outlined text-[16px]">refresh</span>
                  <span className="hidden sm:inline">Reset</span>
                </button>
              </div>
            </div>

            {/* Scrollable Chat Messages */}
            <div className="flex-1 overflow-y-auto px-space-lg py-space-lg space-y-space-md">
              {messages.map((msg) =>
                msg.role === 'user' ? (
                  <div key={msg.id} className="flex items-start justify-end gap-space-sm">
                    <div className="max-w-xl rounded-2xl rounded-tr-sm bg-primary-container text-on-primary-container px-space-md py-space-sm shadow-md">
                      <p className="font-body-md text-body-md leading-relaxed font-medium">
                        {msg.text}
                      </p>
                      <div className="mt-1 text-right font-label-mono-sm text-[10px] opacity-75">
                        {msg.timestamp}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div key={msg.id} className="flex items-start gap-space-sm">
                    <div className="w-8 h-8 rounded-full bg-surface-container-highest border border-tertiary/30 flex items-center justify-center shrink-0 mt-0.5">
                      <span className="material-symbols-outlined text-tertiary text-[18px]">
                        smart_toy
                      </span>
                    </div>
                    <div className="max-w-2xl rounded-2xl rounded-tl-sm bg-surface-container-low border border-outline-variant/20 px-space-md py-space-sm shadow-sm space-y-space-sm">
                      <div className="flex items-center justify-between gap-space-md">
                        <span className="font-label-mono-sm text-label-mono-sm text-tertiary">
                          DayShield AI • {msg.timestamp}
                        </span>
                        {msg.text && (
                          <button
                            type="button"
                            onClick={() => handleReplayMessage(msg.text)}
                            title="Speak this response"
                            className="text-on-surface-variant hover:text-tertiary transition-colors"
                          >
                            <span className="material-symbols-outlined text-[16px]">
                              volume_up
                            </span>
                          </button>
                        )}
                      </div>

                      <p className="font-body-md text-body-md text-on-surface leading-relaxed min-h-[1.25rem]">
                        {msg.text || '...'}
                      </p>

                      {msg.actionLink && (
                        <div className="pt-1">
                          <Link
                            to={msg.actionLink.to}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-surface-bright text-primary font-label-mono-sm text-label-mono-sm transition-colors"
                          >
                            <span>{msg.actionLink.label}</span>
                            <span className="material-symbols-outlined text-[14px]">
                              arrow_forward
                            </span>
                          </Link>
                        </div>
                      )}
                    </div>
                  </div>
                )
              )}

              {robotState === 'thinking' && (
                <div className="flex items-center gap-space-sm text-on-surface-variant font-label-mono-sm text-label-mono-sm pl-10">
                  <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                  <span>DayShield AI is preparing a response...</span>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {/* Docked Quick Prompts + Input Composer */}
            <div className="border-t border-outline-variant/20 bg-surface-container-low/75 px-space-lg py-space-md space-y-space-sm">
              <div className="flex flex-wrap items-center gap-1.5">
                {QUICK_PROMPTS.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => dispatchQuery(chip.query)}
                    className="px-3 py-1 rounded-full bg-surface-container-high/80 hover:bg-surface-bright text-on-surface-variant hover:text-on-surface border border-outline-variant/20 font-body-sm text-body-sm transition-colors"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSubmit} className="flex items-center gap-space-sm">
                <input
                  type="text"
                  autoComplete="off"
                  value={queryInput}
                  onChange={(e) => setQueryInput(e.target.value)}
                  placeholder="Ask DayShield AI about delays, schedule risk, or recovery steps..."
                  className="flex-1 bg-surface-container-lowest text-on-surface placeholder:text-outline font-body-md text-body-md rounded-xl px-space-md py-3 border border-outline-variant/25 focus:border-primary/60 outline-none transition-colors"
                />
                <button
                  type="button"
                  title="Speak to DayShield AI"
                  onClick={() => {
                    clearTimers();
                    stopSpeechAudio();
                    setRobotState('idle');
                    setIsVoiceModalOpen(true);
                  }}
                  className="h-11 px-space-md rounded-xl bg-tertiary/15 hover:bg-tertiary/25 text-tertiary border border-tertiary/35 font-body-sm text-body-sm font-medium flex items-center gap-1.5 transition-all active:scale-95"
                >
                  <span className="material-symbols-outlined text-[18px]">mic</span>
                  <span className="hidden sm:inline">Speak</span>
                </button>
                <button
                  type="submit"
                  title="Send Query"
                  disabled={!queryInput.trim()}
                  className="h-11 px-space-md rounded-xl bg-primary hover:bg-primary-fixed-dim disabled:opacity-45 disabled:cursor-not-allowed text-on-primary font-body-sm text-body-sm font-medium flex items-center gap-1.5 transition-all shadow-md active:scale-95"
                >
                  <span className="hidden sm:inline">Ask</span>
                  <span className="material-symbols-outlined text-[18px]">send</span>
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>

      <VoiceListenerModal
        isOpen={isVoiceModalOpen}
        onClose={() => setIsVoiceModalOpen(false)}
        onSubmitTranscript={(spokenText) => dispatchQuery(spokenText)}
      />
    </div>
  );
};
