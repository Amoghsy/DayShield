import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDayShield } from '../context/DayShieldContext';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  timestamp: string;
  text: string;
  isInitialDetailed?: boolean;
}

const PROMPT_CHIPS = [
  { label: 'Summarise my day', query: 'Summarise my day.' },
  { label: 'Why is next event at risk?', query: 'Why is my next commitment at risk?' },
  { label: 'Explain recovery plan', query: 'Explain my latest recovery plan.' },
  { label: 'Which actions need approval?', query: 'Which actions need my approval?' },
  { label: 'Help connect Google Calendar', query: 'Help me connect Google Calendar.' },
];

export const AssistantPage: React.FC = () => {
  const { activeScenario, googleConnected } = useDayShield();
  const [queryInput, setQueryInput] = useState('');
  const [selectedModel, setSelectedModel] = useState('neural-24');
  const [toast, setToast] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'init-user',
      role: 'user',
      timestamp: '18:31 IST',
      text: 'Why is the Jury Pitch flagged as high risk and what is the safest recovery?',
    },
    {
      id: 'init-ai',
      role: 'assistant',
      timestamp: '18:31:14 IST',
      text: '',
      isInitialDetailed: true,
    },
  ]);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const generateReply = (prompt: string): string => {
    const lower = prompt.toLowerCase();
    if (lower.includes('calendar') || lower.includes('connect')) {
      return `Google Calendar bridge is currently ${
        googleConnected ? 'ACTIVE and synced' : 'AWAITING HANDSHAKE'
      }. You can manage OAuth scopes (calendar.events & gmail.compose) in Settings without enabling silent auto-dispatch.`;
    }
    if (lower.includes('approval') || lower.includes('token')) {
      return `All ${activeScenario.actions.length} mitigation actions for ${activeScenario.id.toUpperCase()} require two-step ephemeral token confirmation (300s TTL) inside Analysis Detail before any calendar mutation or draft release occurs.`;
    }
    if (lower.includes('summarise') || lower.includes('day')) {
      return `Today's matrix tracks ${activeScenario.timeline.length} commitments on the Asia/Kolkata node. Active alert: ${activeScenario.title} (+${activeScenario.delayMinutes}m delay) places "${activeScenario.atRiskEvent.title}" at ${activeScenario.bufferDeltaMinutes}m buffer deficit. Plan Alpha restores 100% day integrity.`;
    }
    if (lower.includes('alternative') || lower.includes('route')) {
      return `Bypassing the primary chokepoint (${activeScenario.nodes[1].label}) saves ~14 minutes over baseline road drag, though projected arrival (${activeScenario.projectedEta} IST) still benefits from activating the 1-click Google Meet hybrid bridge.`;
    }
    return `I've cross-checked "${prompt}" against ${activeScenario.corridor} telemetry (+${activeScenario.delayMinutes}m delay, ${activeScenario.averageSpeedKmh} km/h corridor speed). Plan Alpha remains the safest recovery vector without dropping any commitments.`;
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = queryInput.trim();
    if (!trimmed) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      timestamp: 'Just now',
      text: trimmed,
    };

    setMessages((prev) => [...prev, userMsg]);
    setQueryInput('');

    window.setTimeout(() => {
      const aiMsg: ChatMessage = {
        id: `a-${Date.now() + 1}`,
        role: 'assistant',
        timestamp: 'Just now',
        text: generateReply(trimmed),
      };
      setMessages((prev) => [...prev, aiMsg]);
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 350);
  };

  const handleResetSession = () => {
    setQueryInput('');
    setMessages((prev) => prev.slice(0, 2));
    setToast('Intelligence context cache re-indexed. Telemetry fresh.');
    window.setTimeout(() => setToast(null), 2500);
  };

  return (
    <div className="flex flex-col w-full">
      <div className="w-full px-margin-mobile lg:px-margin py-space-xl max-w-[1520px] mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter items-start">
          {/* LEFT TELEMETRY CONTEXT COLUMN */}
          <div className="lg:col-span-4 flex flex-col gap-space-lg">
            <div className="bg-surface-container rounded-xl p-space-lg shadow-xl relative overflow-hidden">
              <div className="absolute -right-8 -top-8 w-28 h-28 rounded-full bg-primary/10 blur-2xl pointer-events-none" />
              <div className="flex items-center justify-between gap-space-sm mb-space-md">
                <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant uppercase tracking-wider">
                  Active Workspace Telemetry
                </span>
                <div className="flex items-center gap-space-xs px-space-sm py-0.5 rounded-full bg-surface-container-high">
                  <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-pulse" />
                  <span className="font-label-mono-sm text-label-mono-sm text-tertiary">
                    Realtime Stream
                  </span>
                </div>
              </div>

              <div className="space-y-space-md">
                <div className="bg-surface-container-low rounded-lg p-space-md">
                  <div className="flex items-center justify-between text-body-sm mb-space-xs">
                    <span className="font-label-mono-sm text-label-mono-sm text-outline">
                      COMMUTE CORRIDOR
                    </span>
                    <span className="font-label-mono-sm text-label-mono-sm text-error font-medium">
                      +{activeScenario.delayMinutes}m Critical Delay
                    </span>
                  </div>
                  <div className="flex items-center gap-space-sm">
                    <span className="material-symbols-outlined text-secondary text-[18px]">
                      commute
                    </span>
                    <span className="font-headline-sm text-headline-sm text-on-surface">
                      {activeScenario.nodes[0].label} → {activeScenario.nodes[2].label}
                    </span>
                  </div>
                  <div className="font-label-mono-sm text-label-mono-sm text-on-surface-variant mt-space-xs">
                    Speed: {activeScenario.averageSpeedKmh} km/h • Density Index:{' '}
                    {activeScenario.densityIndex}
                  </div>
                </div>

                <div className="bg-surface-container-low rounded-lg p-space-md">
                  <div className="flex items-center justify-between text-body-sm mb-space-xs">
                    <span className="font-label-mono-sm text-label-mono-sm text-outline">
                      AT-RISK COMMITMENT
                    </span>
                    <span className="px-space-xs py-0.5 rounded text-[10px] bg-error-container text-on-error-container font-label-mono-sm">
                      Impact Imminent
                    </span>
                  </div>
                  <div className="flex items-start gap-space-sm">
                    <span className="material-symbols-outlined text-error text-[20px] mt-0.5">
                      event_busy
                    </span>
                    <div>
                      <div className="font-headline-sm text-headline-sm text-on-surface">
                        {activeScenario.atRiskEvent.title}
                      </div>
                      <div className="font-label-mono-sm text-label-mono-sm text-on-surface-variant mt-0.5">
                        {activeScenario.atRiskEvent.deadlineTime} IST •{' '}
                        {activeScenario.atRiskEvent.location}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-space-sm">
                  <div className="bg-surface-container-low rounded-lg p-space-sm">
                    <div className="font-label-mono-sm text-label-mono-sm text-outline">
                      ANALYSIS ID
                    </div>
                    <div className="font-label-mono-md text-label-mono-md text-primary mt-space-xs uppercase">
                      {activeScenario.id}
                    </div>
                  </div>
                  <div className="bg-surface-container-low rounded-lg p-space-sm">
                    <div className="font-label-mono-sm text-label-mono-sm text-outline">
                      ESTIMATED DELAY
                    </div>
                    <div className="font-label-mono-md text-label-mono-md text-error mt-space-xs">
                      +{activeScenario.delayMinutes} Min Shift
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-space-lg pt-space-md">
                <button
                  type="button"
                  onClick={handleResetSession}
                  className="w-full flex items-center justify-center gap-space-sm px-space-md py-space-sm rounded-lg bg-surface-container-high hover:bg-surface-bright text-on-surface transition-all font-body-sm text-body-sm shadow-sm group"
                >
                  <span className="material-symbols-outlined text-secondary text-[18px] group-hover:rotate-180 transition-transform duration-300">
                    refresh
                  </span>
                  <span>New Intelligence Session</span>
                </button>
              </div>
            </div>

            {/* Security Guardrail Advisory Card */}
            <div className="bg-surface-container rounded-xl p-space-lg shadow-xl relative overflow-hidden">
              <div className="flex items-start gap-space-md">
                <div className="w-9 h-9 rounded-lg bg-surface-container-high flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-tertiary text-[20px]">
                    verified_user
                  </span>
                </div>
                <div>
                  <div className="flex items-center gap-space-xs">
                    <span className="font-headline-sm text-headline-sm text-on-surface">
                      Security Policy
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-tertiary" />
                  </div>
                  <div className="font-label-mono-sm text-label-mono-sm text-tertiary mt-space-xs">
                    Read-Only Advisory Mode • Safety Gated
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant mt-space-sm leading-relaxed">
                    DayShield Assistant cannot mutate your calendar or commit real-time recovery
                    actions unilaterally. Any mitigation requires cryptographic token signing inside
                    the Analysis Detail cockpit.
                  </p>
                </div>
              </div>

              <div className="mt-space-md space-y-space-xs pt-space-md">
                <div className="flex items-center justify-between text-on-surface-variant">
                  <span className="font-label-mono-sm text-label-mono-sm">
                    Calendar Token State
                  </span>
                  <span className="font-label-mono-sm text-label-mono-sm text-primary">
                    Ephemeral Valid (28m)
                  </span>
                </div>
                <div className="flex items-center justify-between text-on-surface-variant">
                  <span className="font-label-mono-sm text-label-mono-sm">
                    Transit Geo-Pipeline
                  </span>
                  <span className="font-label-mono-sm text-label-mono-sm text-on-surface">
                    HERE • TomTom • ORR Cams
                  </span>
                </div>
                <div className="flex items-center justify-between text-on-surface-variant">
                  <span className="font-label-mono-sm text-label-mono-sm">
                    Autonomous Interventions
                  </span>
                  <span className="font-label-mono-sm text-label-mono-sm text-error">
                    Strictly Disabled (Policy 4A)
                  </span>
                </div>
              </div>
            </div>

            {/* Geo-Corridor Heatmap Preview */}
            <div className="bg-surface-container rounded-xl p-space-md shadow-xl flex flex-col gap-space-sm">
              <div className="flex items-center justify-between">
                <span className="font-label-mono-sm text-label-mono-sm text-outline">
                  BOTTLENECK GEO-CORRIDOR
                </span>
                <span className="font-label-mono-sm text-label-mono-sm text-tertiary">
                  Live Heatmap
                </span>
              </div>
              <div className="w-full h-36 bg-surface-container-low rounded-lg flex items-end p-space-sm relative overflow-hidden">
                <div
                  className="absolute inset-0 opacity-25"
                  style={{
                    backgroundImage:
                      'radial-gradient(circle at 55% 48%, rgba(255,180,171,0.55) 0%, rgba(208,188,255,0.2) 35%, transparent 70%)',
                  }}
                />
                <svg className="absolute inset-0 w-full h-full opacity-75" viewBox="0 0 320 140">
                  <path
                    d="M 20 110 Q 95 40 165 75 T 300 30"
                    stroke="#d0bcff"
                    strokeWidth="2.5"
                    fill="none"
                  />
                  <circle cx="165" cy="75" r="14" fill="#ffb4ab" fillOpacity="0.25" />
                  <circle cx="165" cy="75" r="5" fill="#ffb4ab" />
                </svg>
                <div className="absolute inset-0 bg-gradient-to-t from-surface-container-lowest/90 via-transparent to-transparent" />
                <div className="relative z-10 flex items-center gap-space-xs">
                  <span className="material-symbols-outlined text-error text-[16px]">warning</span>
                  <span className="font-label-mono-sm text-label-mono-sm text-on-surface">
                    Silk Board • {activeScenario.nodes[1].label} Gridlock Alert
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* MAIN CONVERSATIONAL WORKSPACE */}
          <div className="lg:col-span-8 flex flex-col gap-space-lg">
            {/* Welcome Banner */}
            <div className="bg-surface-container rounded-xl p-space-lg shadow-xl relative overflow-hidden">
              <div className="absolute -right-16 -bottom-16 w-56 h-56 rounded-full bg-gradient-to-tr from-primary-container/20 to-tertiary/10 blur-3xl pointer-events-none" />
              <div className="flex items-start gap-space-md relative z-10">
                <div className="w-14 h-14 rounded-full bg-gradient-to-br from-primary-container via-surface-variant to-tertiary flex items-center justify-center shrink-0 shadow-[0_0_24px_rgba(160,120,255,0.35)] animate-pulse">
                  <span className="material-symbols-outlined text-on-primary-container text-[28px]">
                    neurology
                  </span>
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-space-sm flex-wrap">
                    <h1 className="font-headline-md text-headline-md text-on-surface font-semibold tracking-tight">
                      DayShield Conversational Command
                    </h1>
                    <span className="px-space-sm py-0.5 rounded-full bg-surface-container-high text-tertiary font-label-mono-sm text-label-mono-sm">
                      v2.4 Active
                    </span>
                  </div>
                  <p className="font-body-lg text-body-lg text-on-surface-variant mt-space-xs leading-relaxed max-w-2xl">
                    Hi, I&apos;m DayShield AI. I analyze your commute physics, highlight at-risk
                    schedule nodes, and compute zero-stress mitigation blueprints.
                  </p>
                </div>
              </div>

              <div className="mt-space-lg pt-space-md relative z-10">
                <div className="font-label-mono-sm text-label-mono-sm text-outline uppercase tracking-wider mb-space-sm">
                  High-Leverage Inquiries
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-space-sm">
                  {PROMPT_CHIPS.map((chip) => (
                    <button
                      key={chip.label}
                      type="button"
                      onClick={() => setQueryInput(chip.query)}
                      className="text-left p-space-sm rounded-lg bg-surface-container-low hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface transition-all flex items-center justify-between group"
                    >
                      <span className="font-body-sm text-body-sm line-clamp-1">{chip.label}</span>
                      <span className="material-symbols-outlined text-secondary text-[16px] opacity-0 group-hover:opacity-100 transition-opacity">
                        arrow_forward
                      </span>
                    </button>
                  ))}
                  <div className="hidden lg:flex items-center justify-center p-space-sm rounded-lg bg-surface-container-lowest/60 text-outline font-label-mono-sm text-label-mono-sm">
                    Press Enter ↵ to dispatch
                  </div>
                </div>
              </div>
            </div>

            {/* Chat Stream */}
            <div className="flex flex-col gap-space-lg min-h-[380px]">
              {messages.map((msg) =>
                msg.role === 'user' ? (
                  <div key={msg.id} className="flex items-start justify-end gap-space-md">
                    <div className="max-w-xl bg-primary-container text-on-primary-container rounded-2xl rounded-tr-sm p-space-md shadow-md">
                      <div className="flex items-center justify-between gap-space-md mb-space-xs opacity-80">
                        <span className="font-label-mono-sm text-label-mono-sm text-on-primary-container uppercase">
                          User Query
                        </span>
                        <span className="font-label-mono-sm text-label-mono-sm text-on-primary-container">
                          {msg.timestamp}
                        </span>
                      </div>
                      <p className="font-body-lg text-body-lg leading-relaxed text-on-primary-container font-medium">
                        {msg.text}
                      </p>
                    </div>
                    <div className="w-9 h-9 rounded-full bg-primary flex items-center justify-center shrink-0 shadow-sm">
                      <span className="material-symbols-outlined text-on-primary text-[18px]">
                        person
                      </span>
                    </div>
                  </div>
                ) : msg.isInitialDetailed ? (
                  <div key={msg.id} className="flex items-start gap-space-md">
                    <div className="w-9 h-9 rounded-full bg-surface-container-highest flex items-center justify-center shrink-0 shadow-sm">
                      <span className="material-symbols-outlined text-primary text-[20px]">
                        neurology
                      </span>
                    </div>
                    <div className="max-w-3xl bg-surface-container rounded-2xl rounded-tl-sm p-space-lg shadow-xl space-y-space-md">
                      <div className="flex items-center justify-between gap-space-md pb-space-xs">
                        <div className="flex items-center gap-space-xs">
                          <span className="font-headline-sm text-headline-sm text-on-surface">
                            DayShield Neural Analysis
                          </span>
                          <span className="px-space-xs py-0.5 rounded text-[10px] bg-surface-container-high text-tertiary font-label-mono-sm">
                            Confidence 96.8%
                          </span>
                        </div>
                        <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                          {msg.timestamp}
                        </span>
                      </div>

                      <div className="font-body-lg text-body-lg text-on-surface leading-relaxed">
                        The{' '}
                        <span className="text-error font-medium">
                          {activeScenario.atRiskEvent.title}
                        </span>{' '}
                        is flagged as <span className="text-error font-medium">High Risk</span> due
                        to a rapid deceleration cascade along the {activeScenario.corridor}.
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-space-sm bg-surface-container-low p-space-md rounded-lg">
                        <div>
                          <div className="font-label-mono-sm text-label-mono-sm text-outline">
                            ORIGINAL ARRIVAL
                          </div>
                          <div className="font-label-mono-md text-label-mono-md text-on-surface mt-space-xs">
                            {activeScenario.originalEta} IST
                          </div>
                          <div className="font-body-sm text-body-sm text-secondary font-medium">
                            18m buffer intact
                          </div>
                        </div>
                        <div>
                          <div className="font-label-mono-sm text-label-mono-sm text-outline">
                            CURRENT ARRIVAL ETA
                          </div>
                          <div className="font-label-mono-md text-label-mono-md text-error mt-space-xs">
                            {activeScenario.projectedEta} IST
                          </div>
                          <div className="font-body-sm text-body-sm text-error font-medium">
                            {activeScenario.bufferDeltaMinutes}m late deficit
                          </div>
                        </div>
                        <div>
                          <div className="font-label-mono-sm text-label-mono-sm text-outline">
                            COMMUTE CORRIDOR SPEED
                          </div>
                          <div className="font-label-mono-md text-label-mono-md text-tertiary mt-space-xs">
                            {activeScenario.averageSpeedKmh} km/h
                          </div>
                          <div className="font-body-sm text-body-sm text-on-surface-variant font-medium">
                            Heavy congestion
                          </div>
                        </div>
                      </div>

                      <div className="bg-surface-container-high/60 rounded-xl p-space-md space-y-space-sm">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-space-xs">
                            <span className="material-symbols-outlined text-secondary text-[20px]">
                              shield_with_heart
                            </span>
                            <span className="font-headline-sm text-headline-sm text-on-surface">
                              Recommended Plan Alpha
                            </span>
                          </div>
                          <span className="px-space-sm py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label-mono-sm text-label-mono-sm">
                            100% Day Integrity
                          </span>
                        </div>
                        <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
                          Rather than canceling or arriving late, Plan Alpha activates two
                          synchronized interventions:
                        </p>
                        <div className="space-y-space-xs">
                          <div className="flex items-start gap-space-sm text-body-md text-on-surface">
                            <span className="material-symbols-outlined text-tertiary text-[18px] shrink-0 mt-0.5">
                              check_circle
                            </span>
                            <span>
                              <strong>Switch First 15m to Stream Teleconference:</strong> Initiates
                              your visual pitch over Google Meet from mobile station, transitioning
                              to in-person arrival at {activeScenario.projectedEta} IST.
                            </span>
                          </div>
                          <div className="flex items-start gap-space-sm text-body-md text-on-surface">
                            <span className="material-symbols-outlined text-tertiary text-[18px] shrink-0 mt-0.5">
                              check_circle
                            </span>
                            <span>
                              <strong>Re-anchor Mentor Sync:</strong> Shifts secondary 1:1
                              checkpoint to afternoon buffer window, reclaiming lost margins without
                              dropping commitments.
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="p-space-md rounded-lg bg-surface-container-low flex items-start gap-space-sm">
                        <span className="material-symbols-outlined text-secondary text-[20px] shrink-0 mt-0.5">
                          lock_clock
                        </span>
                        <div className="flex-1">
                          <div className="font-label-mono-sm text-label-mono-sm text-secondary uppercase font-medium">
                            Safe Execution Protocol
                          </div>
                          <div className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                            To apply Plan Alpha, open{' '}
                            <Link
                              to={`/analysis/${activeScenario.id}`}
                              className="text-primary hover:underline font-medium"
                            >
                              Analysis Detail [{activeScenario.id.toUpperCase()}]
                            </Link>{' '}
                            and authorize with your ephemeral approval token.
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-space-sm pt-space-xs">
                        <Link
                          to={`/analysis/${activeScenario.id}`}
                          className="flex items-center gap-space-xs px-space-md py-space-sm rounded-lg bg-primary hover:bg-primary-fixed-dim text-on-primary font-body-sm text-body-sm font-medium transition-all shadow-md"
                        >
                          <span className="material-symbols-outlined text-[18px]">verified</span>
                          <span>Review Plan Alpha in Detail</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() =>
                            setQueryInput('Simulate alternative routes bypassing Hebbal.')
                          }
                          className="flex items-center gap-space-xs px-space-md py-space-sm rounded-lg bg-surface-container-high hover:bg-surface-bright text-on-surface font-body-sm text-body-sm transition-all"
                        >
                          <span className="material-symbols-outlined text-[18px]">alt_route</span>
                          <span>Simulate Alternative Routes</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div key={msg.id} className="flex items-start gap-space-md">
                    <div className="w-9 h-9 rounded-full bg-surface-container-highest flex items-center justify-center shrink-0 shadow-sm">
                      <span className="material-symbols-outlined text-primary text-[20px]">
                        neurology
                      </span>
                    </div>
                    <div className="max-w-3xl bg-surface-container rounded-2xl rounded-tl-sm p-space-lg shadow-xl space-y-space-md">
                      <div className="flex items-center justify-between gap-space-md pb-space-xs">
                        <div className="flex items-center gap-space-xs">
                          <span className="font-headline-sm text-headline-sm text-on-surface">
                            DayShield Neural Analysis
                          </span>
                          <span className="px-space-xs py-0.5 rounded text-[10px] bg-surface-container-high text-tertiary font-label-mono-sm">
                            Telemetry Computed
                          </span>
                        </div>
                        <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                          {msg.timestamp}
                        </span>
                      </div>
                      <div className="font-body-lg text-body-lg text-on-surface leading-relaxed">
                        {msg.text}
                      </div>
                      <div className="p-space-sm rounded-lg bg-surface-container-low flex items-center justify-between text-body-sm">
                        <span className="font-label-mono-sm text-label-mono-sm text-outline">
                          STATUS: ADVISORY ONLY
                        </span>
                        <Link
                          to={`/analysis/${activeScenario.id}`}
                          className="text-primary hover:underline font-label-mono-sm text-label-mono-sm font-medium"
                        >
                          Verify in Analysis Detail →
                        </Link>
                      </div>
                    </div>
                  </div>
                )
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Composer */}
            <div className="bg-surface-container rounded-xl p-space-md shadow-2xl space-y-space-sm sticky bottom-4 z-20 backdrop-blur-xl">
              <form onSubmit={handleSend} className="relative flex flex-col gap-space-xs">
                <div className="relative flex items-center">
                  <input
                    type="text"
                    autoComplete="off"
                    value={queryInput}
                    onChange={(e) => setQueryInput(e.target.value)}
                    placeholder="Ask DayShield about commute delays, schedule defense, or recovery options..."
                    className="w-full bg-surface-container-low text-on-surface placeholder:text-outline font-body-lg text-body-lg rounded-xl pl-space-md pr-20 py-space-md outline-none focus:bg-surface-container-lowest transition-all"
                  />
                  <div className="absolute right-space-sm flex items-center gap-space-xs">
                    <button
                      type="submit"
                      title="Send Query"
                      className="w-10 h-10 rounded-lg bg-primary hover:bg-primary-fixed-dim text-on-primary flex items-center justify-center transition-all shadow-md active:scale-95"
                    >
                      <span className="material-symbols-outlined text-[20px]">send</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-xs pt-space-xs px-space-xs">
                  <div className="flex items-center gap-space-md text-on-surface-variant flex-wrap">
                    <div className="flex items-center gap-space-xs">
                      <span className="w-2 h-2 rounded-full bg-tertiary" />
                      <span className="font-label-mono-sm text-label-mono-sm text-tertiary uppercase">
                        Demo Advisory Mode
                      </span>
                    </div>
                    <span className="hidden sm:inline text-outline">•</span>
                    <div className="flex items-center gap-space-xs">
                      <span className="material-symbols-outlined text-outline text-[14px]">
                        tune
                      </span>
                      <select
                        aria-label="Select AI Model"
                        value={selectedModel}
                        onChange={(e) => setSelectedModel(e.target.value)}
                        className="bg-transparent font-label-mono-sm text-label-mono-sm text-on-surface-variant outline-none cursor-pointer hover:text-on-surface"
                      >
                        <option value="neural-24" className="bg-surface-container text-on-surface">
                          DayShield Neural v2.4 (Latency-Optimized)
                        </option>
                        <option
                          value="defense-agent"
                          className="bg-surface-container text-on-surface"
                        >
                          Deterministic Defense Agent v1.9
                        </option>
                      </select>
                    </div>
                  </div>
                  <div className="font-label-mono-sm text-label-mono-sm text-outline">
                    Action execution is guarded by two-step cryptographic tokens.
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>

      {toast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 bg-surface-bright text-on-surface px-space-md py-space-sm rounded-lg font-label-mono-sm text-label-mono-sm shadow-xl z-50">
          {toast}
        </div>
      )}
    </div>
  );
};
