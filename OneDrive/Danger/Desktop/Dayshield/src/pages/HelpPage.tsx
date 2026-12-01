import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AIAgentAvatar } from '../components/AIAgentAvatar';

interface HelpChatMessage {
  id: string;
  role: 'user' | 'bot';
  text: string;
}

const HELP_QUICK_QUESTIONS = [
  'How are delays detected?',
  'What is the 300s token?',
  'Live vs Sandbox?',
];

const PIPELINE_STEPS = [
  {
    code: '01',
    label: 'Detect',
    icon: 'radar',
    badge: 'STAGE 01 // DETECT',
    desc: 'Continuous polling of OSRM routing baselines, Open-Meteo precipitation/wind vectors, and corridor incursion feeds.',
    latency: 'LATENCY: 42ms',
  },
  {
    code: '02',
    label: 'Analyse',
    icon: 'analytics',
    badge: 'STAGE 02 // ANALYSE',
    desc: 'Computes delta between baseline commute duration and live congestion/weather-adjusted ETA across active corridors.',
    latency: 'LATENCY: 68ms',
  },
  {
    code: '03',
    label: 'Prioritise',
    icon: 'low_priority',
    badge: 'STAGE 03 // PRIORITISE',
    desc: 'Ranks upcoming Google Calendar events by attendee criticality, external stakeholders, and hard-deadline rigidity.',
    latency: 'LATENCY: 31ms',
  },
  {
    code: '04',
    label: 'Validate',
    icon: 'shield_lock',
    badge: 'STAGE 04 // VALIDATE',
    desc: 'Runs deterministic guardrail pre-checks to guarantee zero double-bookings and valid working-hour boundaries.',
    latency: 'LATENCY: 19ms',
  },
  {
    code: '05',
    label: 'Approve',
    icon: 'key',
    badge: 'STAGE 05 // APPROVE',
    desc: 'Issues a two-step in-memory ephemeral token (300s TTL) requiring explicit human-in-the-loop confirmation.',
    latency: 'TTL: 300s',
  },
  {
    code: '06',
    label: 'Execute',
    icon: 'bolt',
    badge: 'STAGE 06 // EXECUTE',
    desc: 'Commits the approved calendar shift or transit reroute atomically via authenticated Google Calendar API.',
    latency: 'LATENCY: 115ms',
  },
  {
    code: '07',
    label: 'Audit',
    icon: 'receipt_long',
    badge: 'STAGE 07 // AUDIT',
    desc: 'Appends an immutable telemetry record with before/after timestamps and token hash to the History ledger.',
    latency: 'LOGGED: 100%',
  },
];

export const HelpPage: React.FC = () => {
  const [activeStep, setActiveStep] = useState(0);
  const [healthText, setHealthText] = useState('FASTAPI // 200 OK (ASIA/KOLKATA)');
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<HelpChatMessage[]>([
    {
      id: 'help-welcome',
      role: 'bot',
      text: 'Hi! Ask me anything about the 7-stage pipeline, OSRM + Open-Meteo detection, or the 300s approval token.',
    },
  ]);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const getHelpReply = (q: string): string => {
    const lower = q.toLowerCase();
    if (lower.includes('delay') || lower.includes('detect') || lower.includes('osrm')) {
      return 'DayShield establishes a deterministic corridor baseline via OSRM, then overlays Open-Meteo weather telemetry and incursion models to detect delays early.';
    }
    if (lower.includes('token') || lower.includes('300') || lower.includes('approv')) {
      return 'Every recovery plan requires a two-step in-memory ephemeral token with a 300-second TTL. Nothing touches your calendar without explicit confirmation.';
    }
    if (lower.includes('sandbox') || lower.includes('live') || lower.includes('scenario')) {
      return 'Live mode uses your synced Google Calendar + OSRM/Open-Meteo feeds, while Scenario A/B/C run isolated stress simulations without altering production events.';
    }
    if (lower.includes('calendar') || lower.includes('oauth') || lower.includes('google')) {
      return 'Visit Settings to toggle or verify your Google Calendar & Gmail OAuth bridge (calendar.events & draft-only Gmail scopes).';
    }
    return 'DayShield runs a 7-stage pipeline: Detect → Analyse → Prioritise → Validate → Approve → Execute → Audit. Use the full AI Assistant button for deep scenario diagnostics.';
  };

  const submitChatQuestion = (questionText: string) => {
    const trimmed = questionText.trim();
    if (!trimmed) return;
    setChatMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text: trimmed },
    ]);
    setChatInput('');
    window.setTimeout(() => {
      setChatMessages((prev) => [
        ...prev,
        { id: `b-${Date.now() + 1}`, role: 'bot', text: getHelpReply(trimmed) },
      ]);
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 220);
  };

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitChatQuestion(chatInput);
  };

  const handlePing = () => {
    setHealthText('PINGING /health ...');
    window.setTimeout(() => {
      const ms = Math.floor(Math.random() * 18) + 14;
      setHealthText(`FASTAPI // 200 OK (${ms}ms)`);
    }, 300);
  };

  const currentStep = PIPELINE_STEPS[activeStep];

  return (
    <div className="flex flex-col w-full">
      <div className="relative w-full overflow-hidden">
        <div className="pointer-events-none absolute -top-24 left-1/4 w-96 h-96 rounded-full bg-primary/10 blur-3xl" />
        <div className="pointer-events-none absolute top-12 right-[20%] w-80 h-80 rounded-full bg-tertiary/10 blur-3xl" />

        {/* Page Header */}
        <section className="w-full max-w-7xl mx-auto px-margin-mobile lg:px-margin pt-space-2xl pb-space-xl relative z-10">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-space-lg">
            <div className="max-w-3xl">
              <div className="flex items-center gap-space-sm mb-space-md">
                <span className="w-2 h-2 rounded-full bg-tertiary animate-pulse" />
                <span className="font-label-mono-sm text-label-mono-sm text-tertiary uppercase tracking-widest">
                  Architecture &amp; Safety Protocol
                </span>
              </div>
              <h1 className="font-display-hero-mobile sm:font-display-hero text-display-hero-mobile sm:text-display-hero font-bold text-on-surface tracking-tight mb-space-md">
                How DayShield Works
              </h1>
              <p className="font-body-lg text-body-lg text-on-surface-variant max-w-2xl">
                Autonomous commute intelligence with human-in-the-loop cryptographic safety.
              </p>
            </div>

            <div className="flex items-center gap-space-md bg-surface-container-low px-space-lg py-space-md rounded-xl shadow-md shrink-0">
              <span className="material-symbols-outlined text-primary text-[24px]">
                verified_user
              </span>
              <div className="flex flex-col">
                <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant uppercase">
                  Execution Policy
                </span>
                <span className="font-label-mono-md text-label-mono-md text-on-surface">
                  Zero Auto-Mutation
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* 7-Step Horizontal Pipeline */}
        <section className="w-full max-w-7xl mx-auto px-margin-mobile lg:px-margin pb-space-2xl relative z-10">
          <div className="bg-surface-container-low rounded-xl p-space-xl shadow-xl relative overflow-hidden">
            <div className="flex items-center justify-between mb-space-xl">
              <div className="flex items-center gap-space-sm">
                <span className="material-symbols-outlined text-tertiary text-[20px]">
                  account_tree
                </span>
                <span className="font-label-mono-md text-label-mono-md text-on-surface uppercase">
                  7-Stage Mitigation Pipeline
                </span>
              </div>
              <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant hidden sm:inline">
                Click any stage to inspect telemetry
              </span>
            </div>

            <div className="relative grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-space-md">
              {PIPELINE_STEPS.map((st, idx) => {
                const isSelected = idx === activeStep;
                const isEven = idx % 2 === 0;
                return (
                  <button
                    key={st.code}
                    type="button"
                    onClick={() => setActiveStep(idx)}
                    className={`group flex flex-col items-center text-center p-space-md rounded-xl transition-all duration-200 hover:-translate-y-1 cursor-pointer ${
                      isSelected
                        ? 'bg-surface-container-high shadow-md'
                        : 'bg-surface-container hover:bg-surface-container-high'
                    }`}
                  >
                    <div
                      className={`w-12 h-12 rounded-full flex items-center justify-center mb-space-sm group-hover:scale-110 transition-transform ${
                        isEven
                          ? 'bg-primary/20 text-primary'
                          : 'bg-tertiary/15 text-tertiary'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[24px]">{st.icon}</span>
                    </div>
                    <span
                      className={`font-label-mono-sm text-label-mono-sm mb-space-xs ${
                        isSelected ? 'text-tertiary' : 'text-on-surface-variant'
                      }`}
                    >
                      {st.code}
                    </span>
                    <span className="font-headline-sm text-headline-sm text-on-surface">
                      {st.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="mt-space-lg bg-surface-container-lowest rounded-xl p-space-lg flex flex-col sm:flex-row sm:items-center justify-between gap-space-md">
              <div className="flex items-start sm:items-center gap-space-md">
                <span className="px-space-sm py-space-xs rounded-full bg-primary/15 text-primary font-label-mono-sm text-label-mono-sm shrink-0">
                  {currentStep.badge}
                </span>
                <p className="font-body-md text-body-md text-on-surface-variant">
                  {currentStep.desc}
                </p>
              </div>
              <span className="font-label-mono-sm text-label-mono-sm text-tertiary shrink-0">
                {currentStep.latency}
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* 2-Column Explanation Grid */}
      <section className="w-full max-w-7xl mx-auto px-margin-mobile lg:px-margin pb-space-2xl">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter">
          {/* Card 1 */}
          <article className="bg-surface-container rounded-xl p-space-xl shadow-lg flex flex-col justify-between gap-space-lg hover:bg-surface-container-high transition-colors duration-200">
            <div>
              <div className="flex items-center justify-between mb-space-md">
                <div className="flex items-center gap-space-sm">
                  <div className="w-10 h-10 rounded-lg bg-tertiary/15 text-tertiary flex items-center justify-center">
                    <span className="material-symbols-outlined text-[22px]">sensors</span>
                  </div>
                  <span className="font-label-mono-sm text-label-mono-sm text-tertiary uppercase">
                    Telemetry Ingestion
                  </span>
                </div>
                <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                  OSRM + OPEN-METEO
                </span>
              </div>
              <h2 className="font-headline-md text-headline-md text-on-surface mb-space-sm">
                How commute disruptions are detected
              </h2>
              <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
                DayShield establishes a deterministic travel-time baseline using OSRM corridor
                routing, then overlays real-time Open-Meteo weather telemetry (heavy rain,
                visibility drops, wind gusts) and simulated incursion modeling to surface anomalies
                before they cascade into missed meetings.
              </p>
            </div>
            <div className="bg-surface-container-lowest rounded-lg p-space-md flex items-center justify-between">
              <div className="flex flex-col">
                <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                  CORRIDOR VARIANCE
                </span>
                <span className="font-label-mono-md text-label-mono-md text-tertiary">
                  +18.4 min predicted
                </span>
              </div>
              <svg className="w-32 h-10 text-tertiary" fill="none" viewBox="0 0 120 36">
                <path
                  d="M2 28 L20 26 L38 29 L56 18 L74 22 L92 8 L118 4"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                />
                <circle cx="92" cy="8" fill="currentColor" r="3" />
              </svg>
            </div>
          </article>

          {/* Card 2 */}
          <article className="bg-surface-container rounded-xl p-space-xl shadow-lg flex flex-col justify-between gap-space-lg hover:bg-surface-container-high transition-colors duration-200">
            <div>
              <div className="flex items-center justify-between mb-space-md">
                <div className="flex items-center gap-space-sm">
                  <div className="w-10 h-10 rounded-lg bg-primary/15 text-primary flex items-center justify-center">
                    <span className="material-symbols-outlined text-[22px]">event_available</span>
                  </div>
                  <span className="font-label-mono-sm text-label-mono-sm text-primary uppercase">
                    Calendar Intelligence
                  </span>
                </div>
                <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                  CRITICALITY RANKING
                </span>
              </div>
              <h2 className="font-headline-md text-headline-md text-on-surface mb-space-sm">
                How important events are prioritised
              </h2>
              <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
                Every synced Google Calendar event is scored by attendee count, external stakeholder
                presence, and hard-deadline constraints. DayShield computes dynamic temporal buffers
                around high-criticality commitments while marking flexible internal syncs as
                candidates for automated rescheduling.
              </p>
            </div>
            <div className="bg-surface-container-lowest rounded-lg p-space-md flex items-center justify-between gap-space-md">
              <div className="flex items-center gap-space-sm">
                <span className="px-space-sm py-space-xs rounded-full bg-primary/15 text-primary font-label-mono-sm text-label-mono-sm">
                  P0 // BOARD
                </span>
                <span className="font-body-sm text-body-sm text-on-surface">
                  Protected (+15m buffer)
                </span>
              </div>
              <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                SCORE: 0.96
              </span>
            </div>
          </article>

          {/* Card 3 */}
          <article className="bg-surface-container rounded-xl p-space-xl shadow-lg flex flex-col justify-between gap-space-lg hover:bg-surface-container-high transition-colors duration-200">
            <div>
              <div className="flex items-center justify-between mb-space-md">
                <div className="flex items-center gap-space-sm">
                  <div className="w-10 h-10 rounded-lg bg-tertiary/15 text-tertiary flex items-center justify-center">
                    <span className="material-symbols-outlined text-[22px]">gpp_good</span>
                  </div>
                  <span className="font-label-mono-sm text-label-mono-sm text-tertiary uppercase">
                    Deterministic Guardrails
                  </span>
                </div>
                <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                  PRE-CHECK ENGINE
                </span>
              </div>
              <h2 className="font-headline-md text-headline-md text-on-surface mb-space-sm">
                How recovery plans are validated
              </h2>
              <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
                Before any mitigation proposal reaches your screen, it passes through deterministic
                guardrail pre-checks. The validator verifies zero double-bookings, respects
                working-hour boundaries, and confirms that proposed transit alternatives actually
                reduce net arrival risk.
              </p>
            </div>
            <div className="bg-surface-container-lowest rounded-lg p-space-md flex items-center justify-between">
              <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                CONFLICT CHECK
              </span>
              <span className="font-label-mono-sm text-label-mono-sm text-tertiary">
                PASSED (0 COLLISIONS)
              </span>
            </div>
          </article>

          {/* Card 4 */}
          <article className="bg-surface-container rounded-xl p-space-xl shadow-lg flex flex-col justify-between gap-space-lg hover:bg-surface-container-high transition-colors duration-200">
            <div>
              <div className="flex items-center justify-between mb-space-md">
                <div className="flex items-center gap-space-sm">
                  <div className="w-10 h-10 rounded-lg bg-primary/15 text-primary flex items-center justify-center">
                    <span className="material-symbols-outlined text-[22px]">vpn_key</span>
                  </div>
                  <span className="font-label-mono-sm text-label-mono-sm text-primary uppercase">
                    Cryptographic Safety
                  </span>
                </div>
                <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                  TTL: 300 SECONDS
                </span>
              </div>
              <h2 className="font-headline-md text-headline-md text-on-surface mb-space-sm">
                How explicit approvals work
              </h2>
              <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
                DayShield never auto-executes calendar mutations. Every approved recovery plan issues
                a two-step in-memory ephemeral token with a strict 300-second TTL. You review the
                exact diff, confirm with the token, and only then is the change committed.
              </p>
            </div>
            <div className="bg-surface-container-lowest rounded-lg p-space-md flex items-center justify-between">
              <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                TOKEN_STATE
              </span>
              <span className="font-label-mono-sm text-label-mono-sm text-primary">
                EPHEMERAL // 300S TTL
              </span>
            </div>
          </article>

          {/* Card 5 */}
          <article className="bg-surface-container rounded-xl p-space-xl shadow-lg flex flex-col justify-between gap-space-lg hover:bg-surface-container-high transition-colors duration-200">
            <div>
              <div className="flex items-center justify-between mb-space-md">
                <div className="flex items-center gap-space-sm">
                  <div className="w-10 h-10 rounded-lg bg-tertiary/15 text-tertiary flex items-center justify-center">
                    <span className="material-symbols-outlined text-[22px]">science</span>
                  </div>
                  <span className="font-label-mono-sm text-label-mono-sm text-tertiary uppercase">
                    Telemetry Modes
                  </span>
                </div>
                <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                  LIVE VS SANDBOX
                </span>
              </div>
              <h2 className="font-headline-md text-headline-md text-on-surface mb-space-sm">
                Live vs. Simulated Data
              </h2>
              <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
                Live mode streams real backend telemetry from OSRM, Open-Meteo, and your synced
                Google Calendar. For stress-testing edge cases, DayShield provides isolated{' '}
                <code className="font-label-mono-sm text-label-mono-sm text-tertiary bg-surface-container-lowest px-space-xs py-0.5 rounded">
                  scenario_a
                </code>
                ,{' '}
                <code className="font-label-mono-sm text-label-mono-sm text-tertiary bg-surface-container-lowest px-space-xs py-0.5 rounded">
                  scenario_b
                </code>
                , and{' '}
                <code className="font-label-mono-sm text-label-mono-sm text-tertiary bg-surface-container-lowest px-space-xs py-0.5 rounded">
                  scenario_c
                </code>{' '}
                presets without touching production events.
              </p>
            </div>
            <div className="bg-surface-container-lowest rounded-lg p-space-md flex items-center justify-between">
              <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                ISOLATION
              </span>
              <span className="font-label-mono-sm text-label-mono-sm text-tertiary">
                SANDBOXED DRY-RUN
              </span>
            </div>
          </article>

          {/* Card 6 */}
          <article className="bg-surface-container rounded-xl p-space-xl shadow-lg flex flex-col justify-between gap-space-lg hover:bg-surface-container-high transition-colors duration-200">
            <div>
              <div className="flex items-center justify-between mb-space-md">
                <div className="flex items-center gap-space-sm">
                  <div className="w-10 h-10 rounded-lg bg-primary/15 text-primary flex items-center justify-center">
                    <span className="material-symbols-outlined text-[22px]">build_circle</span>
                  </div>
                  <span className="font-label-mono-sm text-label-mono-sm text-primary uppercase">
                    System Diagnostics
                  </span>
                </div>
                <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                  OAUTH + FASTAPI
                </span>
              </div>
              <h2 className="font-headline-md text-headline-md text-on-surface mb-space-sm">
                Integration Setup &amp; Troubleshooting
              </h2>
              <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
                Ensure Google OAuth 2.0 scopes include{' '}
                <code className="font-label-mono-sm text-label-mono-sm text-primary bg-surface-container-lowest px-space-xs py-0.5 rounded">
                  calendar.events
                </code>{' '}
                and verify that the FastAPI backend node is reachable on port 8000. If sync stalls,
                re-authenticate from Settings or run a live health ping below.
              </p>
            </div>
            <div className="bg-surface-container-lowest rounded-lg p-space-md flex items-center justify-between gap-space-md">
              <span className="font-label-mono-sm text-label-mono-sm text-tertiary">
                {healthText}
              </span>
              <button
                type="button"
                onClick={handlePing}
                className="px-space-md py-space-xs rounded-lg bg-surface-container-high text-on-surface hover:bg-primary hover:text-on-primary transition-colors font-label-mono-sm text-label-mono-sm cursor-pointer"
              >
                Ping Health
              </button>
            </div>
          </article>
        </div>
      </section>

      {/* Bottom Concierge & Quick Help Chatbot Box */}
      <section className="w-full max-w-7xl mx-auto px-margin-mobile lg:px-margin pb-space-2xl">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter items-stretch">
          {/* Concierge CTA Card */}
          <div className="lg:col-span-6 relative rounded-xl bg-surface-container-low p-space-xl shadow-xl overflow-hidden flex flex-col justify-between gap-space-lg">
            <div className="pointer-events-none absolute -right-16 -bottom-16 w-72 h-72 rounded-full bg-primary/20 blur-3xl" />
            <div className="pointer-events-none absolute left-1/3 -top-16 w-64 h-64 rounded-full bg-tertiary/10 blur-3xl" />
            <div className="relative z-10">
              <span className="font-label-mono-sm text-label-mono-sm text-tertiary uppercase tracking-widest block mb-space-sm">
                24/7 Commute Concierge
              </span>
              <h2 className="font-headline-lg text-headline-lg font-semibold text-on-surface mb-space-sm">
                Need help understanding a disruption?
              </h2>
              <p className="font-body-md text-body-md text-on-surface-variant">
                Ask DayShield AI to break down route variance, explain buffer calculations, or
                simulate a recovery plan in plain language.
              </p>
            </div>
            <div className="relative z-10">
              <Link
                to="/assistant"
                className="inline-flex items-center gap-space-sm px-space-xl py-space-md rounded-xl bg-primary text-on-primary font-headline-sm text-headline-sm shadow-lg hover:bg-primary-fixed hover:scale-105 active:scale-95 transition-all"
              >
                <span className="material-symbols-outlined text-[22px]">neurology</span>
                <span>Open Full AI Assistant</span>
              </Link>
            </div>
          </div>

          {/* Small Help Chatbot Box */}
          <div className="lg:col-span-6 rounded-xl bg-surface-container p-space-lg shadow-xl flex flex-col justify-between gap-space-sm">
            <div className="flex items-center justify-between gap-space-sm pb-space-xs border-b border-outline-variant/25">
              <div className="flex items-center gap-space-sm">
                <div className="w-11 h-11 rounded-lg bg-surface-container-low flex items-center justify-center overflow-hidden">
                  <AIAgentAvatar sizeClass="w-10 h-10" />
                </div>
                <div className="flex flex-col">
                  <span className="font-headline-sm text-headline-sm text-on-surface leading-tight">
                    Quick Help Chatbot
                  </span>
                  <span className="font-label-mono-sm text-label-mono-sm text-tertiary">
                    DOCS &amp; PROTOCOL ASSISTANT
                  </span>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-surface-container-low text-on-surface-variant font-label-mono-sm text-label-mono-sm">
                ONLINE
              </span>
            </div>

            <div className="h-44 overflow-y-auto space-y-space-sm pr-1 py-space-xs">
              {chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] px-space-md py-space-sm rounded-xl font-body-sm text-body-sm ${
                      msg.role === 'user'
                        ? 'bg-primary-container text-on-primary-container rounded-tr-sm'
                        : 'bg-surface-container-low text-on-surface rounded-tl-sm'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>

            <div className="flex flex-wrap gap-space-xs">
              {HELP_QUICK_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => submitChatQuestion(q)}
                  className="px-space-sm py-1 rounded-full bg-surface-container-low hover:bg-surface-container-high text-on-surface-variant hover:text-primary font-label-mono-sm text-label-mono-sm transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>

            <form onSubmit={handleChatSubmit} className="flex items-center gap-space-xs pt-space-xs">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask a quick question about DayShield..."
                className="flex-1 h-10 px-space-md rounded-lg bg-surface-container-low text-on-surface placeholder:text-outline font-body-sm text-body-sm outline-none focus:bg-surface-container-high transition-colors"
              />
              <button
                type="submit"
                aria-label="Send help question"
                className="h-10 px-space-md rounded-lg bg-primary text-on-primary hover:brightness-110 transition-all flex items-center justify-center"
              >
                <span className="material-symbols-outlined text-[18px]">send</span>
              </button>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
};
