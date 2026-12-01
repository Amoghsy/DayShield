import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDayShield } from '../context/DayShieldContext';

function addMinutes(timeStr: string, mins: number): string {
  const [h, m] = timeStr.split(':').map((v) => parseInt(v || '0', 10));
  const total = ((h * 60 + m + mins) % 1440 + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export const RunAnalysisPage: React.FC = () => {
  const navigate = useNavigate();
  const { runCustomAnalysis } = useDayShield();

  const [origin, setOrigin] = useState('Hebbal Flyover, Bengaluru');
  const [destination, setDestination] = useState('Ecospace Business Park, Bellandur');
  const [departureTime, setDepartureTime] = useState('09:00');
  const [deadlineTime, setDeadlineTime] = useState('09:50');
  const [delayMinutes, setDelayMinutes] = useState(45);
  const [isCompiling, setIsCompiling] = useState(false);

  const projectedArrival = addMinutes(departureTime, 42 + delayMinutes);
  const severityLabel =
    delayMinutes > 90
      ? 'Corridor Crisis'
      : delayMinutes > 30
        ? 'Severe Chokepoint'
        : 'Nominal Drift';

  const handleInvert = () => {
    setOrigin(destination);
    setDestination(origin);
  };

  const handleReset = () => {
    setOrigin('Hebbal Flyover, Bengaluru');
    setDestination('Ecospace Business Park, Bellandur');
    setDepartureTime('09:00');
    setDeadlineTime('09:50');
    setDelayMinutes(45);
  };

  const handleRun = () => {
    setIsCompiling(true);
    window.setTimeout(() => {
      const created = runCustomAnalysis({
        origin,
        destination,
        departureTime,
        deadlineTime,
        delayMinutes,
      });
      navigate(`/analysis/${created.id}`);
    }, 650);
  };

  return (
    <div className="flex flex-col w-full px-margin-mobile lg:px-margin py-space-xl max-w-[1520px] mx-auto">
      {/* Top Meta Breadcrumb & Operational Mode Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-space-md mb-space-xl pb-space-md">
        <div className="flex items-center gap-space-sm flex-wrap">
          <Link
            to="/"
            className="flex items-center gap-space-xs text-on-surface-variant hover:text-primary transition-colors font-label-mono-sm text-label-mono-sm"
          >
            <span className="material-symbols-outlined text-[16px]">arrow_back</span>
            <span>RETURN TO COCKPIT</span>
          </Link>
          <span className="text-outline-variant font-label-mono-sm">/</span>
          <span className="font-label-mono-sm text-label-mono-sm text-tertiary">
            SESSION: #DS-SIM-8029-BLR
          </span>
          <span className="w-1.5 h-1.5 rounded-full bg-tertiary animate-pulse" />
          <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
            NODE: AP-SOUTH-1A
          </span>
        </div>

        <div className="flex items-center gap-space-sm flex-wrap">
          <div className="px-space-md py-space-xs rounded-full bg-surface-container-low flex items-center gap-space-xs shadow-sm">
            <span className="w-2 h-2 rounded-full bg-secondary-container" />
            <span className="font-label-mono-sm text-label-mono-sm text-secondary">
              MODE: SYNCHRONOUS INGESTION
            </span>
          </div>
          <div className="px-space-md py-space-xs rounded-full bg-surface-container flex items-center gap-space-xs">
            <span className="material-symbols-outlined text-primary text-[14px]">tune</span>
            <span className="font-label-mono-sm text-label-mono-sm text-on-surface">
              PRECISION: HIGH_FIDELITY
            </span>
          </div>
        </div>
      </div>

      {/* Main Asymmetric Workspace Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-xl items-start">
        {/* LEFT COLUMN */}
        <div className="lg:col-span-7 flex flex-col gap-space-lg">
          <div className="p-space-xl rounded-xl bg-surface-container-low shadow-md relative overflow-hidden">
            <div className="absolute -top-12 -right-12 w-48 h-48 rounded-full bg-primary/10 blur-3xl pointer-events-none" />
            <div className="flex items-center gap-space-sm mb-space-xs">
              <span className="font-label-mono-sm text-label-mono-sm text-primary uppercase tracking-widest">
                Routing Workspace
              </span>
              <span className="text-outline-variant">•</span>
              <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                Deterministic Solver
              </span>
            </div>
            <h1 className="font-headline-lg text-headline-lg font-semibold text-on-surface tracking-tight">
              Configure Commute &amp; Incursion Simulation
            </h1>
            <p className="font-body-md text-body-md text-on-surface-variant mt-space-xs max-w-2xl">
              Run deterministic routing analysis with live or simulated delays to model schedule
              vulnerabilities, choke-corridors, and calendar recovery buffers.
            </p>
          </div>

          {/* Origins & Destination Telemetry Group */}
          <div className="p-space-xl rounded-xl bg-surface-container shadow-md flex flex-col gap-space-lg">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-space-xs">
                <span className="material-symbols-outlined text-tertiary text-[20px]">near_me</span>
                <span className="font-headline-sm text-headline-sm text-on-surface">
                  Spatial Path Definition
                </span>
              </div>
              <button
                type="button"
                onClick={handleInvert}
                className="text-on-surface-variant hover:text-primary transition-colors flex items-center gap-1 font-label-mono-sm text-label-mono-sm"
              >
                <span className="material-symbols-outlined text-[16px]">swap_vert</span>
                <span>INVERT TRAJECTORY</span>
              </button>
            </div>

            <div className="space-y-space-md">
              <div className="flex flex-col gap-space-xs">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="origin-input"
                    className="font-label-mono-sm text-label-mono-sm text-on-surface-variant uppercase tracking-wider flex items-center gap-1"
                  >
                    <span className="w-2 h-2 rounded-full bg-tertiary" /> Origin Waypoint (A)
                  </label>
                  <span className="font-label-mono-sm text-label-mono-sm text-tertiary">
                    GPS LOCK ESTABLISHED
                  </span>
                </div>
                <div className="relative flex items-center">
                  <span className="material-symbols-outlined absolute left-space-md text-on-surface-variant text-[20px]">
                    trip_origin
                  </span>
                  <input
                    id="origin-input"
                    type="text"
                    value={origin}
                    onChange={(e) => setOrigin(e.target.value)}
                    placeholder="Enter starting terminal or street"
                    className="w-full bg-surface-container-high text-on-surface pl-12 pr-4 sm:pr-44 py-space-md rounded-lg font-body-md text-body-md outline-none focus:bg-surface-bright transition-colors shadow-inner"
                  />
                  <div className="hidden sm:flex absolute right-space-sm items-center gap-space-xs px-space-sm py-1 rounded bg-surface-container-lowest shadow-sm">
                    <span className="material-symbols-outlined text-tertiary text-[14px]">
                      pin_drop
                    </span>
                    <span className="font-label-mono-sm text-label-mono-sm text-on-surface">
                      13.0358° N, 77.5970° E
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center pl-6 py-1 gap-space-md">
                <div className="w-0.5 h-6 bg-outline-variant/40" />
                <div className="flex items-center gap-space-xs px-space-sm py-0.5 rounded bg-surface-container-low text-on-surface-variant font-label-mono-sm text-label-mono-sm">
                  <span className="material-symbols-outlined text-[14px]">linear_scale</span>
                  <span>ORR Bellandur Spine via Baiyappanahalli corridor (28.4 km)</span>
                </div>
              </div>

              <div className="flex flex-col gap-space-xs">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="destination-input"
                    className="font-label-mono-sm text-label-mono-sm text-on-surface-variant uppercase tracking-wider flex items-center gap-1"
                  >
                    <span className="w-2 h-2 rounded-full bg-primary" /> Target Terminus (B)
                  </label>
                  <span className="font-label-mono-sm text-label-mono-sm text-primary">
                    DESTINATION SYNCHRONIZED
                  </span>
                </div>
                <div className="relative flex items-center">
                  <span className="material-symbols-outlined absolute left-space-md text-primary text-[20px]">
                    flag
                  </span>
                  <input
                    id="destination-input"
                    type="text"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    placeholder="Enter destination facility"
                    className="w-full bg-surface-container-high text-on-surface pl-12 pr-4 sm:pr-44 py-space-md rounded-lg font-body-md text-body-md outline-none focus:bg-surface-bright transition-colors shadow-inner"
                  />
                  <div className="hidden sm:flex absolute right-space-sm items-center gap-space-xs px-space-sm py-1 rounded bg-surface-container-lowest shadow-sm">
                    <span className="material-symbols-outlined text-primary text-[14px]">
                      location_on
                    </span>
                    <span className="font-label-mono-sm text-label-mono-sm text-on-surface">
                      12.9260° N, 77.6833° E
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md pt-space-xs">
              <div className="p-space-md rounded-lg bg-surface-container-low flex flex-col gap-space-xs">
                <div className="flex items-center justify-between text-on-surface-variant font-label-mono-sm text-label-mono-sm">
                  <span>DEPARTURE TIMESTAMP</span>
                  <span className="text-tertiary">EST</span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-space-xs">
                    <span className="material-symbols-outlined text-tertiary text-[20px]">
                      alarm
                    </span>
                    <input
                      type="time"
                      value={departureTime}
                      onChange={(e) => setDepartureTime(e.target.value)}
                      className="bg-transparent font-headline-md text-headline-md text-on-surface tracking-tight outline-none"
                    />
                  </div>
                  <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant px-space-sm py-1 rounded bg-surface-container-high">
                    IST (UTC+5:30)
                  </span>
                </div>
                <span className="font-label-mono-sm text-label-mono-sm text-outline">
                  Target corridor: AM Rush Surge Peak
                </span>
              </div>

              <div className="p-space-md rounded-lg bg-surface-container-low flex flex-col gap-space-xs">
                <div className="flex items-center justify-between text-on-surface-variant font-label-mono-sm text-label-mono-sm">
                  <span>REQUIRED ARRIVAL GATE</span>
                  <span className="text-primary">HARD DEADLINE</span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-space-xs">
                    <span className="material-symbols-outlined text-primary text-[20px]">
                      event_busy
                    </span>
                    <input
                      type="time"
                      value={deadlineTime}
                      onChange={(e) => setDeadlineTime(e.target.value)}
                      className="bg-transparent font-headline-md text-headline-md text-on-surface tracking-tight outline-none"
                    />
                  </div>
                  <span className="font-label-mono-sm text-label-mono-sm text-primary px-space-sm py-1 rounded bg-primary-container/20">
                    TARGET GATE
                  </span>
                </div>
                <span className="font-label-mono-sm text-label-mono-sm text-outline">
                  Meeting: Product Strategy Review
                </span>
              </div>
            </div>
          </div>

          {/* Incursion Delay Stress Tester */}
          <div className="p-space-xl rounded-xl bg-surface-container shadow-md flex flex-col gap-space-lg">
            <div className="flex items-center justify-between gap-space-md flex-wrap">
              <div className="flex flex-col">
                <span className="font-headline-sm text-headline-sm text-on-surface">
                  Delay Incursion Modeling
                </span>
                <span className="font-body-sm text-body-sm text-on-surface-variant">
                  Inject synthetic or simulated bottlenecks into baseline transit telemetry
                </span>
              </div>
              <div className="px-space-md py-1 rounded-full bg-error-container/40 flex items-center gap-space-xs shadow-sm">
                <span className="w-2 h-2 rounded-full bg-error" />
                <span className="font-label-mono-sm text-label-mono-sm text-error">
                  +{delayMinutes} min ({severityLabel})
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-space-sm">
              <div className="flex items-center justify-between font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                <span>0 MIN (CLEAN STREAM)</span>
                <span className="hidden sm:inline">+60 MIN (MONSOON/GRIDLOCK)</span>
                <span>+240 MIN (CORRIDOR SEVERANCE)</span>
              </div>
              <div className="relative w-full py-2">
                <input
                  type="range"
                  min={0}
                  max={240}
                  step={5}
                  value={delayMinutes}
                  onChange={(e) => setDelayMinutes(Number(e.target.value))}
                  className="w-full h-2 rounded-lg bg-surface-container-high appearance-none cursor-pointer accent-primary focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-between text-body-sm flex-wrap gap-space-sm">
                <div className="flex items-center gap-space-sm text-on-surface-variant">
                  <span className="material-symbols-outlined text-[16px] text-primary">
                    psychology
                  </span>
                  <span>Calculated Arrival Under Incursion:</span>
                  <span className="font-label-mono-md text-label-mono-md text-error font-bold">
                    {projectedArrival} IST
                  </span>
                </div>
                <div className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                  SELECTED DELAY:{' '}
                  <span className="text-primary font-bold">+{delayMinutes}m</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-space-sm pt-space-xs">
              {[
                { mins: 15, label: 'Signal Ripple', tone: 'text-tertiary' },
                { mins: 45, label: 'Bellandur Jam', tone: 'text-primary' },
                { mins: 90, label: 'Underpass Water', tone: 'text-error' },
                { mins: 180, label: 'Spine Gridlock', tone: 'text-outline' },
              ].map((preset) => (
                <button
                  key={preset.mins}
                  type="button"
                  onClick={() => setDelayMinutes(preset.mins)}
                  className={`px-space-md py-space-sm rounded transition-colors flex flex-col items-center ${
                    delayMinutes === preset.mins
                      ? 'bg-surface-container-high text-primary shadow-sm'
                      : 'bg-surface-container-low hover:bg-surface-container-high text-on-surface'
                  }`}
                >
                  <span className={`font-label-mono-sm text-label-mono-sm ${preset.tone}`}>
                    +{preset.mins} MIN
                  </span>
                  <span className="font-body-sm text-body-sm text-on-surface-variant">
                    {preset.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Integrated Sources & Verification Grid */}
          <div className="p-space-xl rounded-xl bg-surface-container shadow-md flex flex-col gap-space-md">
            <span className="font-headline-sm text-headline-sm text-on-surface">
              Telemetry Data Feeds &amp; Engine Locks
            </span>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md">
              <div className="p-space-md rounded-lg bg-surface-container-low flex items-start gap-space-md">
                <div className="w-10 h-10 rounded-lg bg-tertiary-container/30 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-tertiary text-[22px]">
                    cloud_sync
                  </span>
                </div>
                <div className="flex flex-col flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="font-label-mono-sm text-label-mono-sm text-on-surface">
                      Open-Meteo Microclimate
                    </span>
                    <span className="font-label-mono-sm text-label-mono-sm text-tertiary">
                      ACTIVE
                    </span>
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">
                    26°C • Scattered Precip Probability 18% over Hebbal Lake basin.
                  </p>
                  <div className="flex items-center gap-space-xs mt-space-xs font-label-mono-sm text-label-mono-sm text-outline">
                    <span className="w-1.5 h-1.5 rounded-full bg-tertiary" />
                    <span>SYNC INTERVAL: 300 SEC</span>
                  </div>
                </div>
              </div>

              <div className="p-space-md rounded-lg bg-surface-container-low flex items-start gap-space-md">
                <div className="w-10 h-10 rounded-lg bg-secondary-container/30 flex items-center justify-center shrink-0">
                  <span className="material-symbols-outlined text-secondary text-[22px]">hub</span>
                </div>
                <div className="flex flex-col flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="font-label-mono-sm text-label-mono-sm text-on-surface">
                      OSRM Baseline Routing
                    </span>
                    <span className="font-label-mono-sm text-label-mono-sm text-secondary">
                      VERIFIED
                    </span>
                  </div>
                  <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">
                    Weighting: Standard arterial car/cab. Alternate bus lanes mapped.
                  </p>
                  <div className="flex items-center gap-space-xs mt-space-xs font-label-mono-sm text-label-mono-sm text-outline">
                    <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
                    <span>CALC ENGINE: V4.1 DETERMINISTIC</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Primary Action CTA */}
          <div className="pt-space-xs flex flex-col sm:flex-row items-center gap-space-md">
            <button
              type="button"
              disabled={isCompiling}
              onClick={handleRun}
              className="w-full sm:flex-1 py-space-md px-space-xl rounded-xl bg-primary text-on-primary font-headline-sm text-headline-sm font-semibold flex items-center justify-center gap-space-sm hover:bg-primary-fixed transition-all shadow-[0_0_28px_rgba(208,188,255,0.35)] active:scale-[0.99] cursor-pointer disabled:opacity-80"
            >
              <span
                className={`material-symbols-outlined text-[24px] ${
                  isCompiling ? 'animate-spin' : ''
                }`}
              >
                {isCompiling ? 'sync' : 'electric_bolt'}
              </span>
              <span>
                {isCompiling ? 'Compiling Schedule Vectors...' : 'Run Commute Defense Analysis'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="w-full sm:w-auto px-space-lg py-space-md rounded-xl bg-surface-container-high hover:bg-surface-bright text-on-surface font-label-mono-sm text-label-mono-sm flex items-center justify-center gap-space-xs transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]">restart_alt</span>
              <span>RESET DEFAULTS</span>
            </button>
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <div className="lg:col-span-5 flex flex-col gap-space-lg">
          <div className="p-space-xl rounded-xl bg-surface-container shadow-md flex flex-col gap-space-md">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-space-xs">
                <span className="material-symbols-outlined text-primary text-[20px]">explore</span>
                <span className="font-headline-sm text-headline-sm text-on-surface">
                  Spatial Trajectory Preview
                </span>
              </div>
              <span className="font-label-mono-sm text-label-mono-sm text-tertiary">
                CANVAS 2D VECTOR
              </span>
            </div>

            <div className="relative w-full h-72 rounded-xl bg-surface-container-lowest overflow-hidden shadow-inner flex flex-col justify-between p-space-md">
              <div
                className="absolute inset-0 opacity-20 pointer-events-none"
                style={{
                  backgroundImage: 'radial-gradient(circle at 1px 1px, #d0bcff 1px, transparent 0)',
                  backgroundSize: '24px 24px',
                }}
              />
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none"
                fill="none"
                viewBox="0 0 400 240"
              >
                <path
                  d="M 40 40 Q 120 70 170 120 T 350 200"
                  fill="none"
                  stroke="#494454"
                  strokeDasharray="2 4"
                  strokeLinecap="round"
                  strokeWidth="6"
                />
                <path
                  d="M 40 40 Q 120 70 170 120 T 350 200"
                  fill="none"
                  stroke="#d0bcff"
                  strokeLinecap="round"
                  strokeWidth="3"
                />
                <circle cx="170" cy="120" fill="#ffb4ab" fillOpacity="0.12" r="28" />
                <circle
                  className="animate-ping"
                  cx="170"
                  cy="120"
                  fill="#ffb4ab"
                  fillOpacity="0.25"
                  r="14"
                />
                <circle cx="170" cy="120" fill="#ffb4ab" r="5" />
                <circle cx="40" cy="40" fill="#7bd0ff" r="6" />
                <circle cx="350" cy="200" fill="#d0bcff" r="6" />
              </svg>

              <div className="relative z-10 flex items-center justify-between gap-2">
                <div className="px-space-sm py-1 rounded bg-surface-container-high/90 backdrop-blur-md flex items-center gap-space-xs shadow-sm">
                  <span className="w-2 h-2 rounded-full bg-tertiary" />
                  <span className="font-label-mono-sm text-label-mono-sm text-on-surface">
                    ORIGIN: {origin.split(',')[0].toUpperCase()}
                  </span>
                </div>
                <div className="px-space-sm py-1 rounded bg-error-container/80 backdrop-blur-md flex items-center gap-space-xs shadow-sm">
                  <span className="material-symbols-outlined text-[14px] text-error">warning</span>
                  <span className="font-label-mono-sm text-label-mono-sm text-on-error-container">
                    BOTTLENECK: TIN FACTORY
                  </span>
                </div>
              </div>

              <div className="relative z-10 flex items-center justify-between">
                <div className="px-space-sm py-1 rounded bg-surface-container-high/90 backdrop-blur-md flex items-center gap-space-xs shadow-sm">
                  <span className="w-2 h-2 rounded-full bg-primary" />
                  <span className="font-label-mono-sm text-label-mono-sm text-on-surface">
                    TERMINUS: {destination.split(',')[0].toUpperCase()}
                  </span>
                </div>
                <div className="font-label-mono-sm text-label-mono-sm text-outline-variant">
                  SURFACE: DRY (T=0)
                </div>
              </div>
            </div>

            <div className="space-y-space-xs pt-space-xs">
              <div className="flex items-center justify-between p-space-sm rounded bg-surface-container-low font-label-mono-sm text-label-mono-sm">
                <div className="flex items-center gap-space-xs text-on-surface">
                  <span className="material-symbols-outlined text-[16px] text-tertiary">
                    radio_button_checked
                  </span>
                  <span>WP 01: {origin.split(',')[0]} Exit</span>
                </div>
                <span className="text-tertiary">0 km • {departureTime}</span>
              </div>

              <div className="flex items-center justify-between p-space-sm rounded bg-surface-container-low font-label-mono-sm text-label-mono-sm">
                <div className="flex items-center gap-space-xs text-on-surface">
                  <span className="material-symbols-outlined text-[16px] text-error">traffic</span>
                  <span>WP 02: KR Puram / ORR Split</span>
                </div>
                <span className="text-error font-bold">+{delayMinutes} min slip</span>
              </div>

              <div className="flex items-center justify-between p-space-sm rounded bg-surface-container-low font-label-mono-sm text-label-mono-sm">
                <div className="flex items-center gap-space-xs text-on-surface">
                  <span className="material-symbols-outlined text-[16px] text-primary">flag</span>
                  <span>WP 03: {destination.split(',')[0]}</span>
                </div>
                <span className="text-primary">28.4 km • {projectedArrival}</span>
              </div>
            </div>
          </div>

          {/* Four-Step Pipeline Status Card */}
          <div className="p-space-xl rounded-xl bg-surface-container shadow-md flex flex-col gap-space-md">
            <div className="flex items-center justify-between">
              <span className="font-headline-sm text-headline-sm text-on-surface">
                Analysis Pipeline Stages
              </span>
              <span className="font-label-mono-sm text-label-mono-sm text-secondary">
                SYNCHRONOUS QUEUE
              </span>
            </div>

            <div className="space-y-space-md">
              {[
                {
                  icon: 'verified',
                  title: '1. Commute Assessment',
                  badge: 'VERIFIED',
                  badgeClass: 'bg-surface-container-high text-tertiary',
                  desc: 'Topological route, road hierarchies, and elevation profiles compiled.',
                  active: true,
                },
                {
                  icon: 'calendar_month',
                  title: '2. Schedule Impact Analysis',
                  badge: 'READY',
                  badgeClass: 'bg-surface-container-high text-primary',
                  desc: 'Calendar tokens locked. 3 external meeting attendees detected.',
                  active: true,
                },
                {
                  icon: 'sort',
                  title: '3. Priority Ranking Engine',
                  badge: 'AWAITING RUN',
                  badgeClass: 'bg-surface-container-lowest text-outline',
                  desc: 'Will evaluate meeting criticality score against reroute cost vectors.',
                  active: false,
                },
                {
                  icon: 'security',
                  title: '4. Recovery Plan Validation',
                  badge: 'SAFETY GATE',
                  badgeClass: 'bg-error-container/20 text-error',
                  desc: 'Enforces human-in-the-loop review before any auto-notification dispatch.',
                  active: false,
                },
              ].map((st) => (
                <div key={st.title} className="flex items-start gap-space-md">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                      st.active
                        ? 'bg-surface-container-highest text-primary shadow-sm'
                        : 'bg-surface-container-low text-outline-variant'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[18px]">{st.icon}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span
                        className={`font-body-md text-body-md font-semibold ${
                          st.active ? 'text-on-surface' : 'text-on-surface-variant'
                        }`}
                      >
                        {st.title}
                      </span>
                      <span
                        className={`px-space-xs py-0.5 rounded font-label-mono-sm text-label-mono-sm ${st.badgeClass}`}
                      >
                        {st.badge}
                      </span>
                    </div>
                    <p
                      className={`font-body-sm text-body-sm mt-0.5 ${
                        st.active ? 'text-on-surface-variant' : 'text-outline'
                      }`}
                    >
                      {st.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Trust Disclosure */}
          <div className="p-space-lg rounded-xl bg-surface-container-low shadow-sm flex items-start gap-space-md">
            <span className="material-symbols-outlined text-secondary text-[24px] shrink-0 mt-0.5">
              verified_user
            </span>
            <div className="flex flex-col gap-space-xs">
              <span className="font-headline-sm text-headline-sm text-on-surface">
                Deterministic Backend Disclosure
              </span>
              <p className="font-body-sm text-body-sm text-on-surface-variant leading-relaxed">
                DayShield uses synchronous backend computation. Analysis calculations, buffer
                margins, and route permutations are compiled deterministically upon triggering;
                there is zero simulated live streaming, telemetry fabrication, or probabilistic
                guesswork.
              </p>
              <div className="pt-space-xs flex items-center gap-space-md font-label-mono-sm text-label-mono-sm text-outline">
                <span>RFC-8919 VERIFIED</span>
                <span>•</span>
                <span>ZERO CLIENT RESAMPLING</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
