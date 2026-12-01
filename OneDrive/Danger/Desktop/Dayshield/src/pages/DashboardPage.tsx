import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DashboardBackdrop } from '../components/DashboardBackdrop';
import { useDayShield } from '../context/DayShieldContext';
import { SCENARIOS } from '../data/scenarios';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { activeScenarioKey, setActiveScenarioKey, activeScenario, executedIds } = useDayShield();
  const isExecuted = Boolean(executedIds[activeScenario.id]);

  return (
    <div className="flex flex-col w-full relative">
      <DashboardBackdrop />
      <div className="w-full px-margin-mobile lg:px-margin py-space-xl max-w-[1520px] mx-auto flex flex-col gap-space-2xl relative z-10">
        {/* Hero Status Bar & Telemetry Meta */}
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-space-lg bg-surface-container-low/85 backdrop-blur-md p-space-lg rounded-xl shadow-lg relative overflow-hidden">
          <div className="absolute -right-24 -top-24 w-80 h-80 rounded-full bg-primary-container/10 blur-3xl pointer-events-none" />
          <div className="flex flex-col gap-space-xs z-10">
            <div className="flex items-center gap-space-sm flex-wrap">
              <span
                className={`px-space-md py-space-xs rounded-full font-label-mono-sm text-label-mono-sm flex items-center gap-space-xs tracking-wider uppercase ${
                  isExecuted
                    ? 'bg-tertiary/20 text-tertiary'
                    : 'bg-error-container/40 text-error'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    isExecuted ? 'bg-tertiary' : 'bg-error animate-ping'
                  }`}
                />
                {isExecuted ? 'Shield Engaged • Plan Executed' : 'Delay Mitigation Active'}
              </span>

              <span className="px-space-md py-space-xs rounded-full bg-surface-container-high text-on-surface-variant font-label-mono-sm text-label-mono-sm">
                Node: Asia/Kolkata (IST)
              </span>

              <span className="px-space-md py-space-xs rounded-full bg-surface-container-high text-tertiary font-label-mono-sm text-label-mono-sm flex items-center gap-space-xs">
                <span className="material-symbols-outlined text-[14px]">thunderstorm</span>
                {activeScenario.weatherBadge}
              </span>
            </div>

            <h1 className="font-headline-lg text-headline-lg font-semibold text-on-surface tracking-tight mt-space-xs">
              Operational Situational Command
            </h1>
            <p className="font-body-md text-body-md text-on-surface-variant">
              Predictive Shielding Engine evaluating multi-modal transit friction against calendar
              commitments.
            </p>
          </div>

          <div className="flex items-center gap-space-md self-stretch lg:self-auto shrink-0 z-10 flex-wrap">
            <div className="bg-surface-container p-space-md rounded-xl flex items-center gap-space-md shadow-sm">
              <div className="w-10 h-10 rounded-lg bg-surface-container-high flex items-center justify-center text-primary">
                <span className="material-symbols-outlined text-[24px]">verified_user</span>
              </div>
              <div className="flex flex-col">
                <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant uppercase">
                  Temporal Buffer
                </span>
                <span
                  className={`font-label-mono-md text-label-mono-md font-semibold ${
                    isExecuted ? 'text-tertiary' : 'text-error'
                  }`}
                >
                  {isExecuted
                    ? 'SHIELDED (+15m SAFE)'
                    : `${activeScenario.bufferDeltaMinutes} MIN BREACH`}
                </span>
              </div>
            </div>

            <a
              href="#demo-scenarios"
              className="px-space-lg py-space-md rounded-lg bg-surface-container-high hover:bg-surface-bright text-on-surface font-headline-sm text-headline-sm flex items-center gap-space-xs transition-all shadow-md"
            >
              <span className="material-symbols-outlined text-[18px] text-tertiary">science</span>
              <span>Simulation Lab</span>
            </a>
          </div>
        </div>

        {/* PRIMARY 3-COLUMN TRIAD: Answers 3 Key User Questions Instantly */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg items-stretch">
          {/* Question 1: What is happening with my commute? */}
          <section className="lg:col-span-5 flex flex-col justify-between bg-surface-container/85 backdrop-blur-md p-space-xl rounded-xl shadow-xl relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1.5 h-full bg-error" />

            <div className="flex flex-col gap-space-lg">
              <div className="flex items-center justify-between gap-space-sm">
                <div className="flex items-center gap-space-xs">
                  <span className="font-label-mono-sm text-label-mono-sm text-primary uppercase tracking-wider">
                    Question 01
                  </span>
                  <span className="w-1 h-1 rounded-full bg-outline-variant" />
                  <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                    Live Telemetry
                  </span>
                </div>
                <div className="px-space-sm py-space-xs rounded-full bg-surface-container-low text-tertiary font-label-mono-sm text-label-mono-sm flex items-center gap-space-xs">
                  <span className="material-symbols-outlined text-[14px]">cloud_sync</span>
                  {activeScenario.telemetryEngine}
                </div>
              </div>

              <div>
                <h2 className="font-headline-md text-headline-md text-on-surface">
                  What is happening with my commute?
                </h2>
                <div className="flex items-center gap-space-xs mt-space-xs text-on-surface-variant font-label-mono-sm text-label-mono-sm">
                  <span className="material-symbols-outlined text-primary text-[16px]">
                    navigation
                  </span>
                  <span>{activeScenario.corridor}</span>
                </div>
              </div>

              {/* Metrics Bento Block */}
              <div className="grid grid-cols-3 gap-space-sm bg-surface-container-low p-space-md rounded-xl">
                <div className="flex flex-col">
                  <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant uppercase">
                    Baseline
                  </span>
                  <span className="font-headline-sm text-headline-sm text-on-surface font-semibold mt-space-xs">
                    {activeScenario.baselineMinutes}{' '}
                    <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant font-normal">
                      min
                    </span>
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant uppercase">
                    Current Est.
                  </span>
                  <span className="font-headline-sm text-headline-sm text-error font-semibold mt-space-xs">
                    {activeScenario.currentEstimateMinutes}{' '}
                    <span className="font-label-mono-sm text-label-mono-sm text-error font-normal">
                      min
                    </span>
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant uppercase">
                    Transit Delay
                  </span>
                  <span className="font-headline-sm text-headline-sm text-error font-semibold mt-space-xs">
                    +{activeScenario.delayMinutes}{' '}
                    <span className="font-label-mono-sm text-label-mono-sm text-error font-normal">
                      min
                    </span>
                  </span>
                </div>
              </div>

              {/* Route Schematic Pipeline Visual */}
              <div className="bg-surface-container-low p-space-md rounded-xl flex flex-col gap-space-md">
                <div className="flex items-center justify-between text-on-surface-variant font-label-mono-sm text-label-mono-sm">
                  <span>{activeScenario.corridorRegion}</span>
                  <span className="text-tertiary">{activeScenario.weatherSummary}</span>
                </div>

                <div className="relative flex items-center justify-between py-space-sm">
                  <div className="absolute left-3 right-3 top-1/2 -translate-y-1/2 h-1 bg-surface-container-high z-0" />
                  <div className="absolute left-[38%] right-[22%] top-1/2 -translate-y-1/2 h-1 bg-error z-0 animate-pulse" />

                  {/* Node 1 */}
                  <div className="relative z-10 flex flex-col items-center gap-space-xs">
                    <div className="w-6 h-6 rounded-full bg-secondary text-on-secondary flex items-center justify-center font-label-mono-sm text-label-mono-sm font-bold shadow-md">
                      1
                    </div>
                    <span className="font-label-mono-sm text-label-mono-sm text-on-surface">
                      {activeScenario.nodes[0].label}
                    </span>
                    <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                      {activeScenario.nodes[0].sublabel}
                    </span>
                  </div>

                  {/* Node 2 Chokepoint */}
                  <div className="relative z-10 flex flex-col items-center gap-space-xs">
                    <div className="w-7 h-7 rounded-full bg-error text-on-error flex items-center justify-center font-label-mono-sm text-label-mono-sm font-bold shadow-[0_0_16px_rgba(255,180,171,0.4)]">
                      !
                    </div>
                    <span className="font-label-mono-sm text-label-mono-sm text-error font-semibold">
                      {activeScenario.nodes[1].label}
                    </span>
                    <span className="font-label-mono-sm text-label-mono-sm text-error">
                      {activeScenario.nodes[1].sublabel}
                    </span>
                  </div>

                  {/* Node 3 Destination */}
                  <div className="relative z-10 flex flex-col items-center gap-space-xs">
                    <div className="w-6 h-6 rounded-full bg-surface-container-highest text-on-surface flex items-center justify-center font-label-mono-sm text-label-mono-sm">
                      3
                    </div>
                    <span className="font-label-mono-sm text-label-mono-sm text-on-surface">
                      {activeScenario.nodes[2].label}
                    </span>
                    <span className="font-label-mono-sm text-label-mono-sm text-error line-through">
                      {activeScenario.nodes[2].originalTime}
                    </span>
                    <span className="font-label-mono-sm text-label-mono-sm text-primary font-semibold -mt-2">
                      {activeScenario.nodes[2].sublabel}
                    </span>
                  </div>
                </div>
              </div>

              {/* Natural Language Telemetry */}
              <div className="p-space-md rounded-xl bg-error-container/20 flex items-start gap-space-md">
                <span className="material-symbols-outlined text-error text-[22px] shrink-0 mt-0.5">
                  flood
                </span>
                <p className="font-body-md text-body-md text-on-surface leading-relaxed">
                  <strong className="text-error font-medium">
                    {activeScenario.advisoryHeadline}
                  </strong>{' '}
                  {activeScenario.advisoryBody}
                </p>
              </div>
            </div>

            <div className="mt-space-lg flex items-center justify-between text-on-surface-variant font-label-mono-sm text-label-mono-sm">
              <span>Traffic Engine: Live OSRM Ingestion</span>
              <span className="text-secondary font-medium">Calculated 42s ago</span>
            </div>
          </section>

          {/* Question 2: Which commitment is at risk? */}
          <section className="lg:col-span-4 flex flex-col justify-between bg-surface-container/85 backdrop-blur-md p-space-xl rounded-xl shadow-xl relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1.5 h-full bg-primary" />

            <div className="flex flex-col gap-space-lg">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-space-xs">
                  <span className="font-label-mono-sm text-label-mono-sm text-primary uppercase tracking-wider">
                    Question 02
                  </span>
                  <span className="w-1 h-1 rounded-full bg-outline-variant" />
                  <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                    Collision Impact
                  </span>
                </div>
                <span className="px-space-sm py-space-xs rounded-full bg-primary-container/20 text-primary font-label-mono-sm text-label-mono-sm">
                  Rank #1 Priority
                </span>
              </div>

              <div>
                <h2 className="font-headline-md text-headline-md text-on-surface">
                  Which commitment is at risk?
                </h2>
                <p className="font-body-sm text-body-sm text-on-surface-variant mt-space-xs">
                  Schedule cross-referenced against real-time physical transit vectors.
                </p>
              </div>

              <div className="bg-surface-container-low p-space-lg rounded-xl flex flex-col gap-space-md shadow-inner">
                <div className="flex items-start justify-between gap-space-sm">
                  <div className="flex flex-col">
                    <span className="px-space-sm py-space-xs rounded bg-error-container/50 text-error font-label-mono-sm text-label-mono-sm font-semibold w-max mb-space-xs">
                      {activeScenario.atRiskEvent.deficitLabel}
                    </span>
                    <h3 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                      {activeScenario.atRiskEvent.title}
                    </h3>
                  </div>
                  <div className="w-9 h-9 rounded-lg bg-surface-container-high flex items-center justify-center text-primary shrink-0">
                    <span className="material-symbols-outlined text-[20px]">groups</span>
                  </div>
                </div>

                <div className="flex items-center gap-space-md flex-wrap text-on-surface-variant font-label-mono-sm text-label-mono-sm">
                  <div className="flex items-center gap-space-xs">
                    <span className="material-symbols-outlined text-[16px] text-tertiary">
                      schedule
                    </span>
                    <span>{activeScenario.atRiskEvent.timeRange}</span>
                  </div>
                  <div className="flex items-center gap-space-xs">
                    <span className="material-symbols-outlined text-[16px] text-secondary">
                      meeting_room
                    </span>
                    <span>{activeScenario.atRiskEvent.location}</span>
                  </div>
                </div>

                <div className="p-space-sm rounded-lg bg-surface-container flex flex-col gap-space-xs">
                  <div className="flex justify-between items-center text-on-surface-variant font-label-mono-sm text-label-mono-sm">
                    <span>Arrival Breach Calculation</span>
                    <span className="text-error font-semibold">
                      +{Math.abs(activeScenario.bufferDeltaMinutes)}m Delay Spillover
                    </span>
                  </div>
                  <div className="w-full bg-surface-container-highest h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-gradient-to-r from-tertiary via-secondary to-error h-full rounded-full transition-all duration-300"
                      style={{ width: `${activeScenario.atRiskEvent.progressPercent}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-on-surface-variant font-label-mono-sm text-label-mono-sm">
                    <span>Start: {activeScenario.atRiskEvent.deadlineTime}</span>
                    <span className="text-error">ETA: {activeScenario.projectedEta} IST</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-space-xs">
                <span className="font-label-mono-sm text-label-mono-sm text-tertiary uppercase font-semibold">
                  Root Cause Collision
                </span>
                <p className="font-body-md text-body-md text-on-surface leading-normal">
                  {activeScenario.atRiskEvent.rootCause}
                </p>
              </div>
            </div>

            <div className="mt-space-lg p-space-md rounded-xl bg-surface-container-high/60 flex items-center gap-space-sm">
              <span className="material-symbols-outlined text-secondary text-[20px] shrink-0">
                tips_and_updates
              </span>
              <p className="font-body-sm text-body-sm text-on-surface-variant">
                Recommended Action: {activeScenario.atRiskEvent.recommendedHint}
              </p>
            </div>
          </section>

          {/* Question 3: What should I do next? */}
          <section className="lg:col-span-3 flex flex-col justify-between bg-surface-container/85 backdrop-blur-md p-space-xl rounded-xl shadow-xl relative overflow-hidden">
            <div className="absolute top-0 left-0 w-1.5 h-full bg-tertiary" />

            <div className="flex flex-col gap-space-lg">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-space-xs">
                  <span className="font-label-mono-sm text-label-mono-sm text-primary uppercase tracking-wider">
                    Question 03
                  </span>
                  <span className="w-1 h-1 rounded-full bg-outline-variant" />
                  <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                    Mitigation
                  </span>
                </div>
                <span className="w-2.5 h-2.5 rounded-full bg-tertiary shadow-[0_0_10px_rgba(123,208,255,0.6)]" />
              </div>

              <div>
                <h2 className="font-headline-md text-headline-md text-on-surface">
                  What should I do next?
                </h2>
                <p className="font-body-sm text-body-sm text-on-surface-variant mt-space-xs">
                  Autonomous mitigation package ready for single-tap authorization.
                </p>
              </div>

              <div className="flex flex-col gap-space-sm">
                {activeScenario.quickActions.map((act) => {
                  const toneColor =
                    act.tone === 'primary'
                      ? 'bg-primary/20 text-primary'
                      : act.tone === 'tertiary'
                        ? 'bg-tertiary/20 text-tertiary'
                        : 'bg-secondary/20 text-secondary';
                  return (
                    <div
                      key={act.title}
                      className="p-space-md rounded-xl bg-surface-container-low flex items-start gap-space-sm"
                    >
                      <div
                        className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${toneColor}`}
                      >
                        <span className="material-symbols-outlined text-[16px]">{act.icon}</span>
                      </div>
                      <div className="flex flex-col">
                        <span className="font-headline-sm text-headline-sm text-on-surface text-[15px] font-medium">
                          {act.title}
                        </span>
                        <span className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                          {act.description}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="px-space-md py-space-sm rounded-lg bg-surface-container-highest/60 flex items-center gap-space-sm">
                <span className="material-symbols-outlined text-secondary text-[18px]">
                  verified
                </span>
                <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                  Safety Gate Active •{' '}
                  <strong className="text-on-surface">Zero Silent Execution</strong>
                </span>
              </div>
            </div>

            <div className="mt-space-lg flex flex-col gap-space-xs">
              <Link
                to={`/analysis/${activeScenario.id}`}
                className="w-full py-space-md px-space-lg rounded-xl bg-primary hover:bg-primary-container text-on-primary font-headline-sm text-headline-sm font-semibold flex items-center justify-center gap-space-sm shadow-[0_0_24px_rgba(208,188,255,0.25)] transition-all"
              >
                <span>Review &amp; Authorize Plan</span>
                <span className="material-symbols-outlined text-[20px]">arrow_forward</span>
              </Link>
              <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant text-center mt-1">
                Target Route: /analysis/{activeScenario.id}
              </span>
            </div>
          </section>
        </div>

        {/* LOWER SECTION: 2-COLUMN SPLIT (Schedule Timeline & Demo Scenario Launcher) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg items-start">
          {/* Left Column: Today's Schedule Timeline */}
          <section className="lg:col-span-8 bg-surface-container/85 backdrop-blur-md p-space-xl rounded-xl shadow-xl flex flex-col gap-space-lg">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm">
              <div>
                <div className="flex items-center gap-space-xs">
                  <span className="font-label-mono-sm text-label-mono-sm text-tertiary uppercase tracking-wider">
                    Temporal Matrix
                  </span>
                  <span className="w-1 h-1 rounded-full bg-outline-variant" />
                  <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                    Synchronized via Google Workspace
                  </span>
                </div>
                <h2 className="font-headline-md text-headline-md text-on-surface mt-space-xs">
                  Today&apos;s Schedule Timeline • Thursday
                </h2>
              </div>

              <div className="flex items-center gap-space-sm font-label-mono-sm text-label-mono-sm">
                <span className="flex items-center gap-space-xs text-on-surface-variant">
                  <span className="w-2.5 h-2.5 rounded bg-surface-container-high" /> Stable
                </span>
                <span className="flex items-center gap-space-xs text-error">
                  <span className="w-2.5 h-2.5 rounded bg-error" /> At Risk
                </span>
                <span className="flex items-center gap-space-xs text-tertiary">
                  <span className="w-2.5 h-2.5 rounded bg-tertiary" /> Shielded
                </span>
              </div>
            </div>

            <div className="relative flex flex-col gap-space-md pl-4">
              <div className="absolute left-7 top-4 bottom-4 w-0.5 bg-surface-container-high z-0" />

              {activeScenario.timeline.map((ev) => {
                const isRisk = ev.statusTone === 'risk' && !isExecuted;
                const isShieldedNow = ev.statusTone === 'risk' && isExecuted;

                return (
                  <div key={ev.id} className="relative z-10 flex items-start gap-space-lg group">
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 shadow-md ${
                        isRisk
                          ? 'bg-error text-on-error shadow-[0_0_16px_rgba(255,180,171,0.5)] animate-pulse'
                          : isShieldedNow
                            ? 'bg-tertiary text-on-tertiary'
                            : 'bg-surface-container-high text-on-surface-variant'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        {isShieldedNow ? 'verified' : ev.icon}
                      </span>
                    </div>

                    {isRisk ? (
                      <div className="flex-1 bg-surface-container-low p-space-lg rounded-xl shadow-lg flex flex-col gap-space-sm bg-gradient-to-r from-surface-container-low via-surface-container-low to-error-container/20">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-xs">
                          <div className="flex items-center gap-space-xs text-error font-label-mono-sm text-label-mono-sm">
                            <span className="material-symbols-outlined text-[14px]">warning</span>
                            <span className="font-bold">{ev.timeRange}</span>
                            <span className="w-1 h-1 rounded-full bg-error" />
                            <span className="uppercase tracking-wider">{ev.statusLabel}</span>
                          </div>
                          {ev.priorityTag && (
                            <span className="px-space-sm py-space-xs rounded-full bg-error-container text-on-error-container font-label-mono-sm text-label-mono-sm font-semibold w-max">
                              {ev.priorityTag}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-md">
                          <div className="flex flex-col">
                            <h4 className="font-headline-sm text-headline-sm text-on-surface font-semibold">
                              {ev.title}
                            </h4>
                            <p className="font-body-md text-body-md text-on-surface-variant mt-1">
                              {ev.description}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => navigate(`/analysis/${activeScenario.id}`)}
                            className="shrink-0 px-space-md py-space-sm rounded-lg bg-surface-container-highest hover:bg-error hover:text-on-error text-error font-label-mono-sm text-label-mono-sm font-semibold transition-all flex items-center gap-space-xs"
                          >
                            <span className="material-symbols-outlined text-[16px]">shield</span>
                            <span>{ev.platformBadge}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex-1 bg-surface-container-low p-space-lg rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-space-sm group-hover:bg-surface-container-high transition-colors">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-space-xs text-on-surface-variant font-label-mono-sm text-label-mono-sm">
                            <span className="material-symbols-outlined text-[14px]">schedule</span>
                            <span>{ev.timeRange}</span>
                            <span className="w-1 h-1 rounded-full bg-outline-variant" />
                            <span
                              className={
                                isShieldedNow || ev.statusTone === 'shielded'
                                  ? 'text-tertiary font-medium'
                                  : ev.statusTone === 'locked'
                                    ? 'text-primary font-medium'
                                    : 'text-secondary font-medium'
                              }
                            >
                              {isShieldedNow ? 'Shielded (Plan Executed)' : ev.statusLabel}
                            </span>
                          </div>
                          <h4 className="font-headline-sm text-headline-sm text-on-surface mt-1">
                            {ev.title}
                          </h4>
                          <p className="font-body-sm text-body-sm text-on-surface-variant mt-0.5">
                            {ev.description}
                          </p>
                        </div>
                        <div
                          className={`shrink-0 font-label-mono-sm text-label-mono-sm px-space-sm py-space-xs rounded bg-surface-container ${
                            isShieldedNow || ev.statusTone === 'shielded'
                              ? 'text-tertiary'
                              : 'text-on-surface-variant'
                          }`}
                        >
                          {isShieldedNow ? 'Status: Shielded' : ev.platformBadge}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Right Column: Demo Scenario Launcher */}
          <section
            id="demo-scenarios"
            className="lg:col-span-4 bg-surface-container/85 backdrop-blur-md p-space-xl rounded-xl shadow-xl flex flex-col gap-space-lg"
          >
            <div className="flex flex-col gap-space-xs">
              <div className="flex items-center gap-space-xs">
                <span className="font-label-mono-sm text-label-mono-sm text-secondary uppercase tracking-wider">
                  Interactive Testbed
                </span>
                <span className="w-1 h-1 rounded-full bg-outline-variant" />
                <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                  Live Stress Sim
                </span>
              </div>
              <h2 className="font-headline-md text-headline-md text-on-surface">
                Demo Scenario Launcher
              </h2>
              <p className="font-body-sm text-body-sm text-on-surface-variant">
                Inject simulated real-world transit anomalies to test DayShield&apos;s proactive
                defense pipeline in real time.
              </p>
            </div>

            <div className="flex flex-col gap-space-md">
              {(['A', 'B', 'C'] as const).map((key) => {
                const sc = SCENARIOS[key];
                const isActive = activeScenarioKey === key;
                const delayColor =
                  key === 'A' ? 'text-error' : key === 'B' ? 'text-tertiary' : 'text-secondary';
                const iconName =
                  key === 'A' ? 'radio_button_checked' : key === 'B' ? 'flight' : 'subway';
                const sourceText =
                  key === 'A'
                    ? 'Running Live Telemetry'
                    : key === 'B'
                      ? 'Aviation ADS-B Simulator'
                      : 'Namma Metro GTFS-RT Feed';

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveScenarioKey(key)}
                    className={`w-full text-left p-space-md rounded-xl transition-all flex flex-col gap-space-xs relative overflow-hidden ${
                      isActive
                        ? 'bg-surface-container-high shadow-md'
                        : 'bg-surface-container-low hover:bg-surface-container-high'
                    }`}
                  >
                    {isActive && <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary" />}
                    <div className="flex items-center justify-between">
                      <span
                        className={`px-space-sm py-space-xs rounded font-label-mono-sm text-label-mono-sm font-semibold ${
                          isActive
                            ? 'bg-primary-container text-on-primary-container'
                            : 'bg-surface-container-highest text-on-surface-variant'
                        }`}
                      >
                        {sc.code}
                        {isActive ? ' • ACTIVE' : ''}
                      </span>
                      <span
                        className={`font-label-mono-sm text-label-mono-sm font-bold ${delayColor}`}
                      >
                        +{sc.delayMinutes} MIN DELAY
                      </span>
                    </div>
                    <h3 className="font-headline-sm text-headline-sm text-on-surface mt-1">
                      {sc.title}
                    </h3>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">
                      {sc.advisoryBody}
                    </p>
                    <div
                      className={`flex items-center gap-space-sm mt-space-xs font-label-mono-sm text-label-mono-sm ${
                        isActive ? 'text-primary' : 'text-on-surface-variant'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[16px]">{iconName}</span>
                      <span>{sourceText}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="p-space-md rounded-xl bg-surface-container-low font-label-mono-sm text-label-mono-sm flex flex-col gap-space-xs text-on-surface-variant">
              <div className="flex items-center justify-between text-secondary">
                <span>SIMULATION DISPATCHER</span>
                <span className="w-2 h-2 rounded-full bg-secondary animate-pulse" />
              </div>
              <div>STATUS: Deterministic Replay Ready</div>
              <div>TARGET EVENT: {activeScenario.atRiskEvent.title}</div>
              <div className="text-tertiary">SAFETY INTERLOCK: Human-in-the-Loop</div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
