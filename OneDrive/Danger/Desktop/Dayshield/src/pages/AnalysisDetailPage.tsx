import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useDayShield } from '../context/DayShieldContext';
import { MitigationAction } from '../data/scenarios';

type TabKey = 'overview' | 'recovery' | 'audit';

export const AnalysisDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { getAnalysisById, executedIds, rejectedIds, markExecuted, markRejected } = useDayShield();

  const scenario = getAnalysisById(id);
  const [activeTab, setActiveTab] = useState<TabKey>('recovery');
  const [ttl, setTtl] = useState(284);
  const [showExecModal, setShowExecModal] = useState(false);
  const [showDiffModal, setShowDiffModal] = useState(false);
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [previewEmail, setPreviewEmail] = useState<MitigationAction | null>(null);
  const [lastTxHash, setLastTxHash] = useState<string>('0x88c4...fa91');

  const isExecuted = Boolean(executedIds[scenario.id]);
  const isRejected = Boolean(rejectedIds[scenario.id]);

  useEffect(() => {
    setTtl(284);
  }, [scenario.id]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setTtl((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const handleAuthorizeExecute = () => {
    const hash = markExecuted(scenario.id);
    setLastTxHash(hash);
    setShowExecModal(true);
  };

  const handleConfirmReject = () => {
    markRejected(scenario.id);
    setShowRejectModal(false);
  };

  return (
    <div className="flex flex-col w-full">
      <div className="relative w-full px-margin-mobile lg:px-margin py-space-xl max-w-7xl mx-auto flex flex-col gap-space-xl overflow-hidden">
        <div className="absolute -top-32 -left-32 w-96 h-96 bg-primary-container/10 rounded-full blur-[120px] pointer-events-none" />
        <div className="absolute top-1/3 -right-24 w-80 h-80 bg-tertiary-container/10 rounded-full blur-[100px] pointer-events-none" />

        {/* Telemetry Header Strip */}
        <div className="flex flex-col gap-space-md relative z-10">
          <div className="flex flex-wrap items-center justify-between gap-space-sm">
            <div className="flex items-center gap-space-sm font-label-mono-md text-label-mono-md text-on-surface-variant">
              <Link to="/history" className="hover:text-primary transition-colors">
                INCIDENTS
              </Link>
              <span>/</span>
              <span className="text-tertiary font-medium uppercase">{scenario.id}</span>
              <span>/</span>
              <span className="text-on-surface">ANALYSIS PIPELINE</span>
            </div>

            <div className="flex items-center gap-space-sm">
              <div
                className={`flex items-center gap-space-xs px-3 py-1 rounded-full ${
                  isExecuted
                    ? 'bg-tertiary/20 text-tertiary'
                    : isRejected
                      ? 'bg-surface-container-highest text-outline'
                      : 'bg-error-container/20 text-error'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    isExecuted
                      ? 'bg-tertiary'
                      : isRejected
                        ? 'bg-outline'
                        : 'bg-error animate-ping'
                  }`}
                />
                <span className="font-label-mono-sm text-label-mono-sm font-semibold tracking-wider uppercase">
                  {isExecuted
                    ? 'Mitigation Executed'
                    : isRejected
                      ? 'Plan Overridden'
                      : `High Disruption (+${scenario.delayMinutes}m Delay)`}
                </span>
              </div>

              <div className="hidden sm:flex items-center gap-space-xs px-3 py-1 rounded-full bg-surface-container-high text-on-surface-variant font-label-mono-sm text-label-mono-sm">
                <span className="material-symbols-outlined text-[15px] text-tertiary">
                  schedule
                </span>
                <span>Detected 09:12 IST</span>
              </div>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-space-lg">
            <div className="space-y-space-xs max-w-3xl">
              <div className="flex items-center gap-space-xs font-label-mono-sm text-label-mono-sm text-primary uppercase tracking-widest">
                <span className="material-symbols-outlined text-[16px]">navigation</span>
                <span>{scenario.corridorRegion} Autonomous Mitigation</span>
              </div>
              <h1 className="font-headline-lg text-headline-lg text-on-surface font-semibold tracking-tight">
                {scenario.corridor} vs. {scenario.atRiskEvent.title}
              </h1>
              <p className="font-body-md text-body-md text-on-surface-variant leading-relaxed">
                {scenario.advisoryBody} Probability of transit breach is{' '}
                {scenario.breachProbability}. DayShield Neural Guardrail has pre-calculated a
                lossless calendar recovery vector.
              </p>
            </div>

            <div className="flex flex-wrap lg:flex-col items-start lg:items-end gap-space-xs shrink-0 font-label-mono-sm text-label-mono-sm">
              <span className="text-outline uppercase text-[10px] tracking-wider mb-1">
                Live Ingestion Feeds
              </span>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-1 rounded bg-surface-container-high text-tertiary flex items-center gap-1.5 shadow-sm">
                  <span className="material-symbols-outlined text-[14px]">route</span> OSRM Routing
                </span>
                <span className="px-2.5 py-1 rounded bg-surface-container-high text-secondary flex items-center gap-1.5 shadow-sm">
                  <span className="material-symbols-outlined text-[14px]">cloud</span> Open-Meteo
                </span>
                <span className="px-2.5 py-1 rounded bg-surface-container-high text-primary flex items-center gap-1.5 shadow-sm">
                  <span className="material-symbols-outlined text-[14px]">event_available</span>{' '}
                  G-Cal API
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Navigation Tabs Segment */}
        <div className="w-full bg-surface-container-lowest p-1.5 rounded-xl shadow-inner flex items-center gap-1 overflow-x-auto relative z-10">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`px-6 py-2.5 rounded-lg font-headline-sm text-headline-sm transition-all whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'overview'
                ? 'bg-surface-container-high text-primary font-medium shadow-md'
                : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">query_stats</span>
            Overview
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('recovery')}
            className={`px-6 py-2.5 rounded-lg font-headline-sm text-headline-sm transition-all whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'recovery'
                ? 'bg-surface-container-high text-primary font-medium shadow-md'
                : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">healing</span>
            Recovery Plan
            <span className="px-2 py-0.5 rounded-full bg-primary/20 text-primary font-label-mono-sm text-label-mono-sm ml-1">
              {scenario.actions.length} Actions
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`px-6 py-2.5 rounded-lg font-headline-sm text-headline-sm transition-all whitespace-nowrap flex items-center gap-2 ${
              activeTab === 'audit'
                ? 'bg-surface-container-high text-primary font-medium shadow-md'
                : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">verified_user</span>
            Audit Trail
          </button>
        </div>

        {/* TAB 1: OVERVIEW */}
        {activeTab === 'overview' && (
          <div className="flex flex-col gap-space-lg w-full relative z-10">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-space-md">
              <div className="bg-surface-container-low p-space-lg rounded-xl flex flex-col justify-between shadow-sm">
                <div className="flex items-center justify-between text-on-surface-variant mb-space-sm">
                  <span className="font-label-mono-sm text-label-mono-sm">NOMINAL TRAVERSAL</span>
                  <span className="material-symbols-outlined text-tertiary">speed</span>
                </div>
                <div className="font-display-hero-mobile text-on-surface font-bold">
                  {scenario.baselineMinutes}m
                </div>
                <span className="font-body-sm text-body-sm text-outline mt-1">
                  Average corridor speed: {scenario.averageSpeedKmh} km/h
                </span>
              </div>

              <div className="bg-surface-container-low p-space-lg rounded-xl flex flex-col justify-between shadow-sm">
                <div className="flex items-center justify-between text-on-surface-variant mb-space-sm">
                  <span className="font-label-mono-sm text-label-mono-sm">
                    ACTIVE DELAY FORECAST
                  </span>
                  <span className="material-symbols-outlined text-error">warning</span>
                </div>
                <div className="font-display-hero-mobile text-error font-bold">
                  +{scenario.delayMinutes}m
                </div>
                <span className="font-body-sm text-body-sm text-error/80 mt-1">
                  Total projected transit: {Math.floor(scenario.currentEstimateMinutes / 60)}h{' '}
                  {scenario.currentEstimateMinutes % 60}m
                </span>
              </div>

              <div className="bg-surface-container-low p-space-lg rounded-xl flex flex-col justify-between shadow-sm">
                <div className="flex items-center justify-between text-on-surface-variant mb-space-sm">
                  <span className="font-label-mono-sm text-label-mono-sm">
                    COMMITMENT ARRIVAL DRIFT
                  </span>
                  <span className="material-symbols-outlined text-secondary">acute</span>
                </div>
                <div className="font-display-hero-mobile text-secondary font-bold">
                  {scenario.projectedEta} <span className="text-headline-sm">IST</span>
                </div>
                <span className="font-body-sm text-body-sm text-on-surface-variant mt-1">
                  Deadline was {scenario.atRiskEvent.deadlineTime} IST sharp
                </span>
              </div>
            </div>

            <div className="relative w-full h-80 rounded-xl overflow-hidden bg-surface-container shadow-md flex items-center justify-center p-space-lg">
              <div
                className="absolute inset-0 opacity-20 pointer-events-none"
                style={{
                  backgroundImage: 'radial-gradient(circle at 1px 1px, #7bd0ff 1px, transparent 0)',
                  backgroundSize: '24px 24px',
                }}
              />
              <svg className="w-full h-full max-w-2xl" viewBox="0 0 600 220" fill="none">
                <path
                  d="M 50 150 C 160 60, 260 170, 360 100 C 440 45, 500 90, 550 65"
                  stroke="#494454"
                  strokeWidth="8"
                  strokeDasharray="6 6"
                  strokeLinecap="round"
                />
                <path
                  d="M 50 150 C 160 60, 260 170, 360 100 C 440 45, 500 90, 550 65"
                  stroke="#d0bcff"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
                <circle cx="50" cy="150" r="8" fill="#7bd0ff" />
                <circle cx="315" cy="122" r="24" fill="#ffb4ab" fillOpacity="0.18" />
                <circle cx="315" cy="122" r="7" fill="#ffb4ab" />
                <circle cx="550" cy="65" r="8" fill="#d0bcff" />
              </svg>

              <div className="absolute bottom-space-md left-space-md right-space-md p-space-md rounded-lg bg-surface-container-high/90 backdrop-blur-md flex flex-wrap items-center justify-between gap-space-sm">
                <div className="flex items-center gap-space-sm">
                  <span className="material-symbols-outlined text-tertiary">alt_route</span>
                  <span className="font-body-md text-body-md text-on-surface font-medium">
                    {scenario.corridor}
                  </span>
                </div>
                <span className="font-label-mono-sm text-label-mono-sm text-tertiary">
                  Realtime Segment Congestion: Level 4 Severe
                </span>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: RECOVERY PLAN */}
        {activeTab === 'recovery' && (
          <div className="flex flex-col gap-space-xl w-full relative z-10">
            {/* Validation Pre-Check Summary Card */}
            <div className="w-full bg-surface-container-low p-space-lg rounded-xl shadow-lg relative overflow-hidden">
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-tertiary via-primary to-secondary" />
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-space-md pb-space-md">
                <div className="flex items-center gap-space-md">
                  <div className="w-12 h-12 rounded-xl bg-tertiary-container/20 text-tertiary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[28px]">shield_lock</span>
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-headline-md text-headline-md text-on-surface font-semibold">
                        Guardrail Pre-Check Engine
                      </h2>
                      <span className="px-2 py-0.5 rounded-full bg-tertiary/15 text-tertiary font-label-mono-sm text-label-mono-sm font-bold">
                        ALL PASS
                      </span>
                    </div>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">
                      Deterministic verification of 3 structural safety axioms before authorizing
                      mutations.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-space-xs font-label-mono-sm text-label-mono-sm text-outline">
                  <span className="w-2 h-2 rounded-full bg-tertiary" />
                  <span>Policy: STRICT_NON_DESTRUCTIVE_V3</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-space-md pt-space-md">
                {[
                  {
                    title: 'Zero Destructive Deletions',
                    desc: 'No calendar entries will be deleted or purged permanently.',
                  },
                  {
                    title: '15m Buffer Preserved',
                    desc: 'Subsequent commitments maintain minimum transit pad.',
                  },
                  {
                    title: 'Stakeholder Notification Drafted',
                    desc: 'Automated non-dispatch draft created for user review.',
                  },
                ].map((axiom) => (
                  <div
                    key={axiom.title}
                    className="bg-surface-container p-space-md rounded-lg flex items-start gap-space-sm"
                  >
                    <div className="w-6 h-6 rounded-full bg-primary/20 text-primary flex items-center justify-center shrink-0 mt-0.5">
                      <span className="material-symbols-outlined text-[16px]">check</span>
                    </div>
                    <div className="flex flex-col">
                      <span className="font-body-md text-body-md text-on-surface font-semibold">
                        {axiom.title}
                      </span>
                      <span className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                        {axiom.desc}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Proposed Action Cards */}
            <div className="flex flex-col gap-space-md">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-space-sm">
                  <span className="font-label-mono-md text-label-mono-md text-tertiary">
                    MITIGATION SEQUENCE
                  </span>
                  <span className="text-outline">•</span>
                  <span className="font-body-sm text-body-sm text-on-surface-variant">
                    Recommended 3-step coordinated payload
                  </span>
                </div>
                <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                  Strategy ID:{' '}
                  <code className="text-primary font-label-mono-sm">HYBRID_TRANSIT_REVISE</code>
                </span>
              </div>

              <div className="flex flex-col gap-space-md">
                {scenario.actions.map((action, idx) => {
                  const isJoin = action.type === 'suggest_online_join';
                  const isReschedule = action.type === 'reschedule_event';

                  return (
                    <div
                      key={action.id}
                      className="w-full bg-surface-container p-space-lg rounded-xl shadow-md transition-all duration-200 hover:shadow-xl flex flex-col lg:flex-row items-start lg:items-center justify-between gap-space-lg"
                    >
                      <div className="flex items-start gap-space-md max-w-3xl">
                        <div
                          className={`w-11 h-11 rounded-lg flex items-center justify-center shrink-0 ${
                            isJoin
                              ? 'bg-tertiary-container/30 text-tertiary'
                              : isReschedule
                                ? 'bg-secondary-container/30 text-secondary'
                                : 'bg-primary-container/30 text-primary'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[24px]">
                            {isJoin ? 'videocam' : isReschedule ? 'update' : 'drafts'}
                          </span>
                        </div>

                        <div className="space-y-2">
                          <div className="flex flex-wrap items-center gap-space-xs">
                            <span
                              className={`font-label-mono-sm text-label-mono-sm uppercase px-2 py-0.5 rounded font-medium ${
                                isJoin
                                  ? 'text-tertiary bg-tertiary/10'
                                  : isReschedule
                                    ? 'text-secondary bg-secondary/10'
                                    : 'text-primary bg-primary/10'
                              }`}
                            >
                              {action.badgeLabel}
                            </span>
                            <span className="font-label-mono-sm text-label-mono-sm text-outline">
                              Action #{idx + 1}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary font-label-mono-sm text-label-mono-sm flex items-center gap-1">
                              <span className="material-symbols-outlined text-[13px]">
                                {action.type === 'create_email_draft' ? 'lock' : 'verified'}
                              </span>
                              {isJoin
                                ? 'Guardrail Passed'
                                : isReschedule
                                  ? 'Conflict-Free Slot'
                                  : 'Zero Dispatch Without Signoff'}
                            </span>
                          </div>

                          <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold pt-1">
                            {action.title}
                          </h3>

                          {isReschedule && action.beforeSlot && action.afterSlot && (
                            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-space-sm p-space-md rounded-lg bg-surface-container-low">
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded bg-error-container/20 text-error font-label-mono-sm text-label-mono-sm uppercase">
                                  Before
                                </span>
                                <span className="font-label-mono-md text-label-mono-md text-on-surface-variant line-through">
                                  {action.beforeSlot}
                                </span>
                              </div>
                              <span className="material-symbols-outlined text-outline text-[18px] hidden sm:block">
                                arrow_forward
                              </span>
                              <div className="flex items-center gap-2">
                                <span className="px-2 py-0.5 rounded bg-primary/20 text-primary font-label-mono-sm text-label-mono-sm uppercase font-semibold">
                                  After
                                </span>
                                <span className="font-label-mono-md text-label-mono-md text-primary font-semibold">
                                  {action.afterSlot}
                                </span>
                              </div>
                            </div>
                          )}

                          {action.type === 'create_email_draft' && (
                            <>
                              <div className="p-space-md rounded-lg bg-surface-container-low font-label-mono-sm text-label-mono-sm text-on-surface-variant flex flex-col gap-1">
                                <div className="flex items-center gap-2 text-outline">
                                  <span>TO:</span>
                                  <span className="text-on-surface">{action.emailTo}</span>
                                </div>
                                <div className="flex items-center gap-2 text-outline">
                                  <span>SUBJECT:</span>
                                  <span className="text-on-surface">{action.emailSubject}</span>
                                </div>
                                <div className="text-on-surface-variant italic mt-1 font-body-sm text-body-sm">
                                  {action.emailSnippet}
                                </div>
                              </div>
                              <div className="flex items-center gap-2 px-3 py-1 rounded bg-surface-container-highest text-on-surface text-body-sm font-body-sm">
                                <span className="material-symbols-outlined text-secondary text-[16px]">
                                  info
                                </span>
                                <span className="font-medium text-secondary">Explicit Notice:</span>{' '}
                                {action.description}
                              </div>
                            </>
                          )}

                          {action.type !== 'create_email_draft' && (
                            <p className="font-body-md text-body-md text-on-surface-variant">
                              {action.description}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row lg:flex-col items-end gap-space-xs shrink-0 w-full sm:w-auto">
                        {action.type === 'create_email_draft' ? (
                          <button
                            type="button"
                            onClick={() => setPreviewEmail(action)}
                            className="px-3 py-1.5 rounded-lg bg-surface-container-high hover:bg-surface-bright text-primary font-label-mono-sm text-label-mono-sm flex items-center gap-1.5 transition-colors"
                          >
                            <span className="material-symbols-outlined text-[16px]">
                              visibility
                            </span>
                            Preview Mail Full Body
                          </button>
                        ) : (
                          <span className="px-3 py-1.5 rounded-lg bg-surface-container-high text-on-surface font-label-mono-sm text-label-mono-sm flex items-center gap-1.5">
                            <span className="material-symbols-outlined text-[16px] text-primary">
                              verified
                            </span>
                            {action.statusLabel}
                          </span>
                        )}
                        <span className="font-label-mono-sm text-label-mono-sm text-outline">
                          {action.metaLabel}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Mandatory Two-Step Approval Workflow Console */}
            <div className="w-full bg-surface-container-low p-space-xl rounded-xl shadow-2xl relative overflow-hidden flex flex-col gap-space-lg">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm pb-space-sm">
                <div>
                  <div className="flex items-center gap-space-xs font-label-mono-sm text-label-mono-sm text-secondary uppercase tracking-wider">
                    <span className="material-symbols-outlined text-[16px]">security</span>
                    <span>Cryptographic Governance Protocol</span>
                  </div>
                  <h3 className="font-headline-md text-headline-md text-on-surface font-semibold mt-1">
                    Two-Step Cryptographic Execution
                  </h3>
                </div>
                <span className="font-label-mono-sm text-label-mono-sm text-outline">
                  MUTATION PIPELINE LEVEL 2
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md">
                <div className="p-space-lg rounded-xl bg-surface-container flex flex-col justify-between gap-space-md">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-label-mono-sm text-label-mono-sm text-tertiary uppercase font-semibold">
                        Stage 01
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-tertiary/15 text-tertiary font-label-mono-sm text-label-mono-sm font-medium">
                        COMPLETED
                      </span>
                    </div>
                    <h4 className="font-headline-sm text-headline-sm text-on-surface font-semibold pt-1">
                      Request Ephemeral Token
                    </h4>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">
                      Originates signed ephemeral token bound to active session, route identifier{' '}
                      {scenario.id.toUpperCase()}, and user auth scope.
                    </p>
                  </div>
                  <div className="flex items-center gap-space-sm pt-2">
                    <button
                      type="button"
                      disabled
                      className="px-4 py-2 rounded-lg bg-surface-container-high text-outline cursor-not-allowed font-label-mono-sm text-label-mono-sm flex items-center gap-2"
                    >
                      <span className="material-symbols-outlined text-[16px]">done_all</span>
                      Token Handshake Sealed
                    </button>
                  </div>
                </div>

                <div className="p-space-lg rounded-xl bg-surface-container flex flex-col justify-between gap-space-md">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-label-mono-sm text-label-mono-sm text-primary uppercase font-semibold">
                        Stage 02
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-primary/20 text-primary font-label-mono-sm text-label-mono-sm animate-pulse font-medium">
                        {isExecuted ? 'EXECUTED' : isRejected ? 'OVERRIDDEN' : 'AWAITING SIGN-OFF'}
                      </span>
                    </div>
                    <h4 className="font-headline-sm text-headline-sm text-on-surface font-semibold pt-1">
                      Volatile In-Memory Authentication
                    </h4>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">
                      Executing triggers approved-execution endpoint. No calendar mutation occurs
                      without server cryptographic validation.
                    </p>
                  </div>

                  <div className="p-space-md rounded-lg bg-surface-container-lowest flex items-center justify-between gap-space-sm">
                    <div className="flex items-center gap-space-sm min-w-0">
                      <span className="material-symbols-outlined text-secondary text-[20px] shrink-0">
                        key
                      </span>
                      <div className="flex flex-col min-w-0">
                        <span className="font-label-mono-sm text-label-mono-sm text-outline">
                          EPHEMERAL SESSION KEY
                        </span>
                        <span
                          className={`font-label-mono-md text-label-mono-md font-bold truncate ${
                            ttl === 0 ? 'text-error' : 'text-primary'
                          }`}
                        >
                          TOKEN: DSP-VAL-7729-AUTH
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 px-2.5 py-1 rounded bg-surface-container-high font-label-mono-sm text-label-mono-sm text-tertiary">
                      <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-pulse" />
                      <span>TTL: {ttl > 0 ? `${ttl}s` : 'EXPIRED'}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-space-md rounded-lg bg-surface-container-high/60 flex items-start gap-space-sm">
                <span className="material-symbols-outlined text-secondary text-[20px] shrink-0 mt-0.5">
                  verified_user
                </span>
                <p className="font-body-sm text-body-sm text-on-surface-variant">
                  <strong className="text-on-surface">Architectural Isolation Guarantee:</strong>{' '}
                  Token resides strictly in volatile memory. If execution is abandoned or TTL
                  elapses, the token invalidates instantly with zero state change. DayShield
                  guarantees zero automated mutations without verified signature.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-between gap-space-md pt-space-sm">
                <div className="flex items-center gap-space-xs font-label-mono-sm text-label-mono-sm text-outline">
                  <span className="material-symbols-outlined text-[16px]">info</span>
                  <span>Target Server: ingress.dayshield.internal/v2/plan/execute</span>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-space-sm w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setShowRejectModal(true)}
                    className="px-5 py-2.5 rounded-lg bg-error-container/20 hover:bg-error-container/40 text-error transition-all font-body-sm text-body-sm font-medium flex items-center gap-2"
                  >
                    <span className="material-symbols-outlined text-[18px]">cancel</span>
                    Reject / Override Plan
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDiffModal(true)}
                    className="px-5 py-2.5 rounded-lg bg-surface-container hover:bg-surface-bright text-on-surface transition-all font-body-sm text-body-sm font-medium flex items-center gap-2 shadow-sm"
                  >
                    <span className="material-symbols-outlined text-[18px]">difference</span>
                    Review Diff Details
                  </button>
                  <button
                    type="button"
                    disabled={ttl === 0}
                    onClick={handleAuthorizeExecute}
                    className="px-7 py-2.5 rounded-lg bg-gradient-to-r from-primary to-primary-container text-on-primary hover:brightness-110 active:scale-95 transition-all font-body-md text-body-md font-semibold flex items-center gap-2 shadow-[0_0_24px_rgba(208,188,255,0.3)] disabled:opacity-50"
                  >
                    <span className="material-symbols-outlined text-[20px]">bolt</span>
                    {isExecuted ? 'Executed • Re-Verify' : 'Authorize & Execute Plan'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: AUDIT TRAIL */}
        {activeTab === 'audit' && (
          <div className="flex flex-col gap-space-md w-full relative z-10">
            <div className="w-full bg-surface-container-low p-space-lg rounded-xl shadow-md">
              <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold mb-space-md">
                Live Transaction Log
              </h3>
              <div className="space-y-space-md">
                {scenario.auditTrail.map((entry, idx) => {
                  const toneColor =
                    entry.tone === 'tertiary'
                      ? 'text-tertiary'
                      : entry.tone === 'secondary'
                        ? 'text-secondary'
                        : entry.tone === 'primary'
                          ? 'text-primary'
                          : 'text-on-surface';
                  return (
                    <div
                      key={`${entry.timestamp}-${idx}`}
                      className="flex items-start gap-space-md p-space-md rounded-lg bg-surface-container"
                    >
                      <span
                        className={`font-label-mono-sm text-label-mono-sm shrink-0 mt-0.5 ${toneColor}`}
                      >
                        {entry.timestamp}
                      </span>
                      <div className="flex flex-col">
                        <span className="font-body-md text-body-md text-on-surface font-medium">
                          {entry.title}
                        </span>
                        <span className="font-body-sm text-body-sm text-on-surface-variant">
                          {entry.detail}
                        </span>
                      </div>
                    </div>
                  );
                })}
                {isExecuted && (
                  <div className="flex items-start gap-space-md p-space-md rounded-lg bg-tertiary/10">
                    <span className="font-label-mono-sm text-label-mono-sm text-tertiary shrink-0 mt-0.5">
                      EXECUTED
                    </span>
                    <div className="flex flex-col">
                      <span className="font-body-md text-body-md text-on-surface font-medium">
                        Cryptographic Recovery Execution Committed
                      </span>
                      <span className="font-body-sm text-body-sm text-on-surface-variant">
                        Transaction {executedIds[scenario.id]?.txHash || lastTxHash} sealed across
                        Google Calendar &amp; Gmail draft outbox.
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Execution Success Modal */}
      {showExecModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-surface-dim/80 backdrop-blur-md p-4">
          <div className="bg-surface-container-high p-space-xl rounded-2xl max-w-lg w-full shadow-2xl flex flex-col gap-space-md relative overflow-hidden">
            <div className="w-14 h-14 rounded-full bg-primary/20 text-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-[32px]">task_alt</span>
            </div>
            <div className="space-y-1">
              <h3 className="font-headline-md text-headline-md text-on-surface font-semibold">
                Recovery Plan Executed
              </h3>
              <p className="font-body-md text-body-md text-on-surface-variant">
                Mutations committed successfully. Google Meet link embedded into opening remarks,
                secondary sync rescheduled, and draft email staged in your outbox for final visual
                inspection.
              </p>
            </div>
            <div className="p-space-md rounded-lg bg-surface-container-low font-label-mono-sm text-label-mono-sm text-on-surface flex flex-col gap-1">
              <div>
                TRANSACTION: <span className="text-tertiary">{lastTxHash}</span>
              </div>
              <div>
                TIMESTAMP:{' '}
                <span className="text-on-surface-variant">Asia/Kolkata Node 09:14:22 IST</span>
              </div>
              <div>
                STATUS: <span className="text-primary font-semibold">ALL CALENDAR HOOKS SYNCED</span>
              </div>
            </div>
            <div className="flex justify-end gap-space-sm pt-space-xs">
              <button
                type="button"
                onClick={() => setShowExecModal(false)}
                className="px-5 py-2.5 rounded-lg bg-surface-container text-on-surface font-body-md text-body-md hover:bg-surface-bright transition-all"
              >
                Stay Here
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowExecModal(false);
                  navigate('/');
                }}
                className="px-6 py-2.5 rounded-lg bg-primary text-on-primary font-body-md text-body-md font-medium hover:brightness-110 transition-all"
              >
                Return to Dashboard
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Diff Details Modal */}
      {showDiffModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-surface-dim/80 backdrop-blur-md p-4">
          <div className="bg-surface-container-high p-space-xl rounded-2xl max-w-lg w-full shadow-2xl flex flex-col gap-space-md">
            <h3 className="font-headline-md text-headline-md text-on-surface font-semibold">
              Visual Schedule Diff Viewer
            </h3>
            <div className="space-y-space-sm font-label-mono-sm text-label-mono-sm">
              <div className="p-space-md rounded-lg bg-surface-container-low">
                <div className="text-tertiary mb-1">+ HYBRID BRIDGE ATTACHED</div>
                <div className="text-on-surface">{scenario.atRiskEvent.title}</div>
                <div className="text-on-surface-variant mt-1">
                  {scenario.atRiskEvent.timeRange} → Google Meet link pinned
                </div>
              </div>
              {scenario.actions
                .filter((a) => a.type === 'reschedule_event')
                .map((a) => (
                  <div key={a.id} className="p-space-md rounded-lg bg-surface-container-low">
                    <div className="text-primary mb-1">~ RESCHEDULE MUTATION</div>
                    <div className="text-on-surface">{a.title}</div>
                    <div className="text-error line-through mt-1">{a.beforeSlot}</div>
                    <div className="text-tertiary">{a.afterSlot}</div>
                  </div>
                ))}
              <div className="p-space-md rounded-lg bg-surface-container-low text-secondary">
                Conflict checks: 0 collisions detected • Non-destructive
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowDiffModal(false)}
                className="px-5 py-2 rounded-lg bg-primary text-on-primary font-body-sm text-body-sm font-medium"
              >
                Close Diff
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Email Draft Preview Modal */}
      {previewEmail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-surface-dim/80 backdrop-blur-md p-4">
          <div className="bg-surface-container-high p-space-xl rounded-2xl max-w-lg w-full shadow-2xl flex flex-col gap-space-md">
            <div className="flex items-center justify-between">
              <h3 className="font-headline-md text-headline-md text-on-surface font-semibold">
                RFC-2822 Draft Preview
              </h3>
              <span className="px-2 py-0.5 rounded bg-secondary/20 text-secondary font-label-mono-sm text-label-mono-sm">
                NON-DISPATCHED
              </span>
            </div>
            <div className="p-space-md rounded-lg bg-surface-container-low font-label-mono-sm text-label-mono-sm space-y-2">
              <div>
                <span className="text-outline">TO:</span>{' '}
                <span className="text-on-surface">{previewEmail.emailTo}</span>
              </div>
              <div>
                <span className="text-outline">SUBJECT:</span>{' '}
                <span className="text-primary">{previewEmail.emailSubject}</span>
              </div>
              <pre className="whitespace-pre-wrap font-body-sm text-body-sm text-on-surface-variant pt-2 border-t border-outline-variant/30">
                {previewEmail.emailFullBody}
              </pre>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPreviewEmail(null)}
                className="px-5 py-2 rounded-lg bg-primary text-on-primary font-body-sm text-body-sm font-medium"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Confirmation Modal */}
      {showRejectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-surface-dim/80 backdrop-blur-md p-4">
          <div className="bg-surface-container-high p-space-xl rounded-2xl max-w-md w-full shadow-2xl flex flex-col gap-space-md">
            <h3 className="font-headline-md text-headline-md text-error font-semibold">
              Override Recovery Plan?
            </h3>
            <p className="font-body-md text-body-md text-on-surface-variant">
              The original calendar events will remain untouched and the ephemeral token will be
              discarded immediately.
            </p>
            <div className="flex justify-end gap-space-sm">
              <button
                type="button"
                onClick={() => setShowRejectModal(false)}
                className="px-4 py-2 rounded-lg bg-surface-container text-on-surface font-body-sm text-body-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReject}
                className="px-5 py-2 rounded-lg bg-error text-on-error font-body-sm text-body-sm font-semibold"
              >
                Confirm Override
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
