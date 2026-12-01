import React, { useState } from 'react';
import { useDayShield } from '../context/DayShieldContext';

export const SettingsPage: React.FC = () => {
  const { googleConnected, toggleGoogleConnected } = useDayShield();
  const [copied, setCopied] = useState(false);

  const osrmEndpoint = 'https://router.project-osrm.org/route/v1/driving';

  const handleCopyEndpoint = () => {
    navigator.clipboard?.writeText(osrmEndpoint);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  const activeProviders = googleConnected ? 4 : 3;

  return (
    <div className="flex flex-col w-full">
      <div className="w-full max-w-[1440px] mx-auto px-margin-mobile lg:px-margin py-space-xl flex flex-col gap-space-2xl">
        {/* Page Header */}
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-space-lg">
          <div className="flex flex-col gap-space-sm max-w-2xl">
            <div className="flex items-center gap-space-sm">
              <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
              <span className="font-label-mono-sm text-label-mono-sm text-primary uppercase tracking-widest">
                SYS_CONFIG // TELEMETRY &amp; GUARDRAILS
              </span>
            </div>
            <h1 className="font-headline-lg text-headline-lg font-semibold text-on-surface">
              Settings &amp; Integrations
            </h1>
            <p className="font-body-lg text-body-lg text-on-surface-variant">
              Manage external telemetry providers, calendar OAuth connections, and autonomous
              guardrail preferences.
            </p>
          </div>
          <div className="flex items-center gap-space-md shrink-0">
            <div className="px-space-md py-space-sm rounded-lg bg-surface-container-low flex items-center gap-space-sm">
              <span className="material-symbols-outlined text-tertiary text-[18px]">
                verified_user
              </span>
              <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                {activeProviders}/4 PROVIDERS ACTIVE
              </span>
            </div>
          </div>
        </section>

        {/* 2-Column Grid of Integration Cards */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-gutter">
          {/* 1. Google Calendar & Gmail */}
          <article className="bg-surface-container rounded-xl p-space-xl shadow-lg relative overflow-hidden flex flex-col justify-between gap-space-lg group transition-all duration-200 hover:bg-surface-container-high">
            <div className="absolute -top-24 -right-24 w-48 h-48 rounded-full bg-primary/10 blur-3xl pointer-events-none" />
            <div className="flex flex-col gap-space-md relative z-10">
              <div className="flex items-start justify-between gap-space-md">
                <div className="flex items-center gap-space-md">
                  <div className="w-12 h-12 rounded-xl bg-surface-container-highest flex items-center justify-center shadow-md shrink-0">
                    <span className="material-symbols-outlined text-primary text-[26px]">
                      calendar_month
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <h2 className="font-headline-md text-headline-md text-on-surface">
                      Google Calendar &amp; Gmail
                    </h2>
                    <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                      OAUTH 2.0 // WORKSPACE BRIDGE
                    </span>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-space-xs px-space-md py-space-xs rounded-full font-label-mono-sm text-label-mono-sm shrink-0 ${
                    googleConnected
                      ? 'bg-tertiary/15 text-tertiary'
                      : 'bg-error-container/40 text-error'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                      googleConnected ? 'bg-tertiary' : 'bg-error'
                    }`}
                  />
                  <span>{googleConnected ? 'Connected' : 'Action Required'}</span>
                </span>
              </div>

              <p className="font-body-md text-body-md text-on-surface-variant">
                Synchronizes commute-impacted meetings and prepares contextual delay notifications
                for attendees.
              </p>

              <div className="bg-surface-container-low rounded-lg p-space-md flex flex-col gap-space-sm">
                <span className="font-label-mono-sm text-label-mono-sm text-outline uppercase">
                  Authorized Scopes
                </span>
                <div className="flex flex-wrap gap-space-sm">
                  <span className="inline-flex items-center gap-space-xs px-space-sm py-space-xs rounded bg-surface-container-highest text-on-surface font-label-mono-sm text-label-mono-sm">
                    <span className="material-symbols-outlined text-tertiary text-[14px]">
                      event_available
                    </span>
                    Read/Write Calendar Events
                  </span>
                  <span className="inline-flex items-center gap-space-xs px-space-sm py-space-xs rounded bg-surface-container-highest text-on-surface font-label-mono-sm text-label-mono-sm">
                    <span className="material-symbols-outlined text-tertiary text-[14px]">
                      drafts
                    </span>
                    Draft Gmail Messages
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-space-sm px-space-md py-space-sm rounded-lg bg-primary/10">
                <span className="material-symbols-outlined text-primary text-[18px] mt-0.5 shrink-0">
                  shield_lock
                </span>
                <p className="font-body-sm text-body-sm text-on-surface">
                  <strong className="font-medium text-primary">Human-in-the-Loop Guarantee:</strong>{' '}
                  Drafts are staged in your Gmail outbox and are never auto-sent without explicit
                  two-step confirmation.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-space-sm relative z-10 flex-wrap gap-2">
              <span className="font-label-mono-sm text-label-mono-sm text-outline">
                {googleConnected ? 'TOKEN_STATE: ACTIVE_OAUTH2' : 'TOKEN_STATE: AWAITING_HANDSHAKE'}
              </span>
              <button
                type="button"
                onClick={toggleGoogleConnected}
                className={`px-space-lg py-space-sm rounded-lg font-body-md text-body-md font-medium shadow-md transition-all flex items-center gap-space-sm cursor-pointer ${
                  googleConnected
                    ? 'bg-surface-container-highest text-on-surface hover:bg-surface-bright'
                    : 'bg-primary text-on-primary hover:bg-primary-fixed'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]">link</span>
                <span>{googleConnected ? 'Disconnect Google' : 'Connect Google'}</span>
              </button>
            </div>
          </article>

          {/* 2. OSRM / OpenStreetMap Routing */}
          <article className="bg-surface-container rounded-xl p-space-xl shadow-lg relative overflow-hidden flex flex-col justify-between gap-space-lg group transition-all duration-200 hover:bg-surface-container-high">
            <div className="absolute -top-24 -right-24 w-48 h-48 rounded-full bg-tertiary/10 blur-3xl pointer-events-none" />
            <div className="flex flex-col gap-space-md relative z-10">
              <div className="flex items-start justify-between gap-space-md">
                <div className="flex items-center gap-space-md">
                  <div className="w-12 h-12 rounded-xl bg-surface-container-highest flex items-center justify-center shadow-md shrink-0">
                    <span className="material-symbols-outlined text-tertiary text-[26px]">
                      route
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <h2 className="font-headline-md text-headline-md text-on-surface">
                      OSRM / OpenStreetMap Routing
                    </h2>
                    <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                      GEOSPATIAL // BASELINE TOPOLOGY
                    </span>
                  </div>
                </div>
                <span className="inline-flex items-center gap-space-xs px-space-md py-space-xs rounded-full bg-tertiary/15 text-tertiary font-label-mono-sm text-label-mono-sm shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-pulse" />
                  Active
                </span>
              </div>

              <p className="font-body-md text-body-md text-on-surface-variant">
                Provides baseline routing and is not, by itself, a live-traffic service. Used to
                compute deterministic corridor distances and multi-modal waypoint geometry.
              </p>

              <div className="bg-surface-container-low rounded-lg p-space-md flex flex-col gap-space-sm">
                <div className="flex items-center justify-between">
                  <span className="font-label-mono-sm text-label-mono-sm text-outline uppercase">
                    Endpoint Configuration
                  </span>
                  <span className="font-label-mono-sm text-label-mono-sm text-tertiary">
                    LATENCY: 42ms
                  </span>
                </div>
                <div className="flex items-center justify-between gap-space-sm bg-surface-container-lowest px-space-md py-space-sm rounded">
                  <code className="font-label-mono-sm text-label-mono-sm text-on-surface truncate">
                    {osrmEndpoint}
                  </code>
                  <button
                    type="button"
                    onClick={handleCopyEndpoint}
                    title="Copy Endpoint"
                    className="text-on-surface-variant hover:text-primary transition-colors shrink-0 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">
                      {copied ? 'check' : 'content_copy'}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-space-sm relative z-10">
              <span className="font-label-mono-sm text-label-mono-sm text-outline">
                PROFILE: DRIVING_CAR // OSM_V2
              </span>
              <span className="font-label-mono-sm text-label-mono-sm text-tertiary">
                HEALTH: NOMINAL
              </span>
            </div>
          </article>

          {/* 3. Open-Meteo Weather Telemetry */}
          <article className="bg-surface-container rounded-xl p-space-xl shadow-lg relative overflow-hidden flex flex-col justify-between gap-space-lg group transition-all duration-200 hover:bg-surface-container-high">
            <div className="absolute -bottom-24 -left-24 w-48 h-48 rounded-full bg-tertiary/10 blur-3xl pointer-events-none" />
            <div className="flex flex-col gap-space-md relative z-10">
              <div className="flex items-start justify-between gap-space-md">
                <div className="flex items-center gap-space-md">
                  <div className="w-12 h-12 rounded-xl bg-surface-container-highest flex items-center justify-center shadow-md shrink-0">
                    <span className="material-symbols-outlined text-tertiary text-[26px]">
                      thunderstorm
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <h2 className="font-headline-md text-headline-md text-on-surface">
                      Open-Meteo Weather Telemetry
                    </h2>
                    <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                      METEOROLOGY // MICROCLIMATE FEED
                    </span>
                  </div>
                </div>
                <span className="inline-flex items-center gap-space-xs px-space-md py-space-xs rounded-full bg-tertiary/15 text-tertiary font-label-mono-sm text-label-mono-sm shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-pulse" />
                  Active
                </span>
              </div>

              <p className="font-body-md text-body-md text-on-surface-variant">
                Provides real-time precipitation and microclimate forecasts for commute corridors,
                automatically adjusting buffer multipliers during monsoon or low-visibility events.
              </p>

              <div className="grid grid-cols-3 gap-space-sm bg-surface-container-low rounded-lg p-space-md">
                <div className="flex flex-col">
                  <span className="font-label-mono-sm text-label-mono-sm text-outline">
                    PRECIP_PROB
                  </span>
                  <span className="font-label-mono-md text-label-mono-md text-on-surface">18%</span>
                </div>
                <div className="flex flex-col">
                  <span className="font-label-mono-sm text-label-mono-sm text-outline">
                    VISIBILITY
                  </span>
                  <span className="font-label-mono-md text-label-mono-md text-on-surface">
                    9.4 km
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="font-label-mono-sm text-label-mono-sm text-outline">
                    POLL_INTERVAL
                  </span>
                  <span className="font-label-mono-md text-label-mono-md text-tertiary">
                    15 min
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-space-sm relative z-10">
              <span className="font-label-mono-sm text-label-mono-sm text-outline">
                GRID: BLR_CORRIDOR_04
              </span>
              <span className="font-label-mono-sm text-label-mono-sm text-tertiary">
                STREAM: LIVE
              </span>
            </div>
          </article>

          {/* 4. Gemini / Google ADK Intelligence */}
          <article className="bg-surface-container rounded-xl p-space-xl shadow-lg relative overflow-hidden flex flex-col justify-between gap-space-lg group transition-all duration-200 hover:bg-surface-container-high">
            <div className="absolute -bottom-24 -right-24 w-48 h-48 rounded-full bg-primary/15 blur-3xl pointer-events-none" />
            <div className="flex flex-col gap-space-md relative z-10">
              <div className="flex items-start justify-between gap-space-md">
                <div className="flex items-center gap-space-md">
                  <div className="w-12 h-12 rounded-xl bg-surface-container-highest flex items-center justify-center shadow-md shrink-0">
                    <span className="material-symbols-outlined text-primary text-[26px]">
                      neurology
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <h2 className="font-headline-md text-headline-md text-on-surface">
                      Gemini / Google ADK Intelligence
                    </h2>
                    <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                      REASONING ENGINE // AGENT ORCHESTRATOR
                    </span>
                  </div>
                </div>
                <span className="inline-flex items-center gap-space-xs px-space-md py-space-xs rounded-full bg-tertiary/15 text-tertiary font-label-mono-sm text-label-mono-sm shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-pulse" />
                  Active
                </span>
              </div>

              <p className="font-body-md text-body-md text-on-surface-variant">
                Powers commitment prioritization and recovery plan synthesis, evaluating downstream
                calendar collisions against real-time transit risk.
              </p>

              <div className="grid grid-cols-2 gap-space-sm bg-surface-container-low rounded-lg p-space-md">
                <div className="flex flex-col">
                  <span className="font-label-mono-sm text-label-mono-sm text-outline">
                    MODEL_CORE
                  </span>
                  <span className="font-label-mono-md text-label-mono-md text-primary">
                    Gemini 2.5 Flash
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="font-label-mono-sm text-label-mono-sm text-outline">
                    GUARDRAIL_MODE
                  </span>
                  <span className="font-label-mono-md text-label-mono-md text-on-surface">
                    Strict Deterministic
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-space-sm relative z-10">
              <span className="font-label-mono-sm text-label-mono-sm text-outline">
                ADK_RUNTIME: V1.4_STABLE
              </span>
              <span className="font-label-mono-sm text-label-mono-sm text-tertiary">
                LATENCY: 310ms
              </span>
            </div>
          </article>
        </section>

        {/* User Preferences Card */}
        <section className="bg-surface-container rounded-xl p-space-xl shadow-lg flex flex-col gap-space-lg">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-space-md">
            <div className="flex flex-col gap-space-xs">
              <span className="font-label-mono-sm text-label-mono-sm text-primary uppercase tracking-wider">
                OPERATOR_PROFILE
              </span>
              <h2 className="font-headline-md text-headline-md text-on-surface">
                User Preferences
              </h2>
            </div>
            <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant px-space-md py-space-xs rounded-full bg-surface-container-low self-start sm:self-auto">
              AUTONOMOUS_DEFENSE: ARMED
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter">
            <div className="bg-surface-container-low rounded-xl p-space-lg flex flex-col gap-space-sm">
              <div className="flex items-center gap-space-sm text-on-surface-variant">
                <span className="material-symbols-outlined text-primary text-[20px]">commute</span>
                <span className="font-label-mono-sm text-label-mono-sm uppercase">
                  Default Home/Work Corridor
                </span>
              </div>
              <div className="flex items-center gap-space-sm pt-space-xs">
                <span className="font-headline-sm text-headline-sm text-on-surface">Hebbal</span>
                <span className="material-symbols-outlined text-tertiary text-[18px]">
                  arrow_forward
                </span>
                <span className="font-headline-sm text-headline-sm text-on-surface">Bellandur</span>
              </div>
              <span className="font-label-mono-sm text-label-mono-sm text-outline">
                ORR_CORRIDOR // ~21.4 KM
              </span>
            </div>

            <div className="bg-surface-container-low rounded-xl p-space-lg flex flex-col gap-space-sm">
              <div className="flex items-center gap-space-sm text-on-surface-variant">
                <span className="material-symbols-outlined text-tertiary text-[20px]">
                  schedule
                </span>
                <span className="font-label-mono-sm text-label-mono-sm uppercase">Timezone</span>
              </div>
              <div className="pt-space-xs">
                <span className="font-headline-sm text-headline-sm text-on-surface">
                  Asia/Kolkata
                </span>
              </div>
              <span className="font-label-mono-sm text-label-mono-sm text-outline">
                UTC +05:30 // IST
              </span>
            </div>

            <div className="bg-surface-container-low rounded-xl p-space-lg flex flex-col gap-space-sm">
              <div className="flex items-center gap-space-sm text-on-surface-variant">
                <span className="material-symbols-outlined text-secondary text-[20px]">
                  gpp_good
                </span>
                <span className="font-label-mono-sm text-label-mono-sm uppercase">
                  Safety Gate Policy
                </span>
              </div>
              <div className="pt-space-xs">
                <span className="font-headline-sm text-headline-sm text-on-surface">
                  Two-Step Ephemeral Token Required
                </span>
              </div>
              <span className="font-label-mono-sm text-label-mono-sm text-outline">
                ZERO_AUTO_DISPATCH // VERIFIED
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
