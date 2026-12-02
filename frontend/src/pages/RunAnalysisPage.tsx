import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AgentWorkflowModal } from '../components/AgentWorkflowModal';
import { useDayShield } from '../context/DayShieldContext';
import { ApiError } from '../lib/apiClient';
import { dayShieldApi } from '../lib/dayShieldApi';
import type { ScenarioName } from '../types/api';

function getCurrentHHMM(offsetMinutes = 0): string {
  const d = new Date(Date.now() + offsetMinutes * 60000);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const RunAnalysisPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    origin,
    locationPermission,
    locationError,
    locationLoading,
    requestBrowserLocation,
    setManualOriginByQuery,
    runLiveAnalysis,
    analysisLoading,
    analysisError,
  } = useDayShield();

  const [originQuery, setOriginQuery] = useState(origin?.label || '');
  const [destQuery, setDestQuery] = useState('M S Ramaiah Institute of Technology, Bengaluru');
  const [departureTime, setDepartureTime] = useState(() => getCurrentHHMM(0));
  const [deadlineTime, setDeadlineTime] = useState(() => getCurrentHHMM(45));
  const [simEnabled, setSimEnabled] = useState(false);
  const [simScenario, setSimScenario] = useState<ScenarioName>('scenario_a');
  const [delayMinutes, setDelayMinutes] = useState(25);
  const [weatherCondition, setWeatherCondition] = useState('Moderate rain');
  const [localError, setLocalError] = useState<string | null>(null);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    let resolvedOrigin = origin;
    if (!resolvedOrigin) {
      if (originQuery.trim().length >= 2) {
        resolvedOrigin = await setManualOriginByQuery(originQuery.trim());
      }
    }
    if (!resolvedOrigin) {
      setLocalError('Please grant Browser GPS or enter & geocode a starting location first.');
      return;
    }

    if (destQuery.trim().length < 2) {
      setLocalError('Please enter a destination location.');
      return;
    }

    if (!/^\d{2}:\d{2}$/.test(departureTime.trim()) || !/^\d{2}:\d{2}$/.test(deadlineTime.trim())) {
      setLocalError('Please provide both Departure Time and Required Arrival Time (HH:MM).');
      return;
    }

    try {
      const geoDest = await dayShieldApi.geocodeLocation(destQuery.trim());
      const res = await runLiveAnalysis({
        origin: resolvedOrigin,
        destination: {
          latitude: geoDest.latitude,
          longitude: geoDest.longitude,
          label: geoDest.label,
          source: 'manual',
        },
        departure_time: departureTime,
        required_arrival_time: deadlineTime,
        simulation: {
          enabled: simEnabled,
          scenario: simEnabled ? simScenario : 'scenario_a',
          added_delay_minutes: simEnabled ? delayMinutes : 0,
          weather_condition: simEnabled ? weatherCondition : 'Clear',
        },
      });
      navigate(`/analysis/${res.analysis_id}`);
    } catch (err) {
      setLocalError(err instanceof ApiError ? err.detail : 'Failed to start analysis.');
    }
  };

  return (
    <div className="flex flex-col w-full px-margin-mobile lg:px-margin py-space-xl max-w-[1200px] mx-auto gap-space-xl">
      <AgentWorkflowModal
        isOpen={analysisLoading}
        modeLabel={simEnabled ? `Controlled Simulation (${simScenario})` : 'Live Analysis Workflow'}
      />
      <div className="flex items-center justify-between flex-wrap gap-space-sm">
        <Link
          to="/"
          className="flex items-center gap-space-xs text-on-surface-variant hover:text-primary font-label-mono-sm text-label-mono-sm"
        >
          <span className="material-symbols-outlined text-[16px]">arrow_back</span>
          <span>RETURN TO COCKPIT</span>
        </Link>
        <span className="px-space-md py-space-xs rounded-full bg-surface-container-low font-label-mono-sm text-label-mono-sm text-tertiary">
          POST /api/analysis/start
        </span>
      </div>

      <form
        onSubmit={handleRun}
        className="bg-surface-container p-space-xl rounded-xl shadow-lg flex flex-col gap-space-lg"
      >
        <div>
          <span className="font-label-mono-sm text-label-mono-sm text-primary uppercase tracking-widest">
            Multi-Agent Analysis
          </span>
          <h1 className="font-headline-lg text-headline-lg font-semibold text-on-surface mt-1">
            Configure Live or Simulated Analysis
          </h1>
          <p className="font-body-md text-body-md text-on-surface-variant mt-1">
            Submits real coordinates and timing to the FastAPI 4-agent ADK pipeline.
          </p>
        </div>

        {/* Origin */}
        <div className="bg-surface-container-low p-space-md rounded-xl flex flex-col gap-space-sm">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant uppercase">
              Origin Location (Permission: {locationPermission})
            </span>
            <button
              type="button"
              disabled={locationLoading}
              onClick={requestBrowserLocation}
              className="px-space-md py-1 rounded-lg bg-primary/20 text-primary font-label-mono-sm text-label-mono-sm"
            >
              {locationLoading ? 'Locating...' : 'Grant Browser GPS'}
            </button>
          </div>
          <div className="flex gap-space-sm">
            <input
              value={originQuery}
              onChange={(e) => setOriginQuery(e.target.value)}
              placeholder="Or enter starting location (e.g. Indiranagar, Bengaluru)"
              className="flex-1 px-space-md py-space-sm rounded-lg bg-surface-container border border-outline-variant/40 text-on-surface"
            />
            <button
              type="button"
              disabled={locationLoading || originQuery.trim().length < 2}
              onClick={() => setManualOriginByQuery(originQuery.trim())}
              className="px-space-md py-space-sm rounded-lg bg-surface-container-high text-on-surface font-label-mono-sm text-label-mono-sm disabled:opacity-50"
            >
              Geocode Origin
            </button>
          </div>
          {origin && (
            <div className="font-label-mono-sm text-label-mono-sm text-tertiary">
              Active Origin: {origin.label} ({origin.latitude.toFixed(4)}, {origin.longitude.toFixed(4)}) [{origin.source}]
            </div>
          )}
          {locationError && <div className="text-error text-body-sm">{locationError}</div>}
        </div>

        {/* Destination & Times */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-space-md">
          <div className="md:col-span-1">
            <label className="block font-label-mono-sm text-label-mono-sm text-on-surface-variant mb-1">
              Destination
            </label>
            <input
              value={destQuery}
              onChange={(e) => setDestQuery(e.target.value)}
              placeholder="e.g. MSRIT, Bengaluru"
              className="w-full px-space-md py-space-sm rounded-lg bg-surface-container-low border border-outline-variant/40 text-on-surface"
            />
          </div>
          <div>
            <label className="block font-label-mono-sm text-label-mono-sm text-on-surface-variant mb-1">
              Departure (HH:MM)
            </label>
            <input
              value={departureTime}
              onChange={(e) => setDepartureTime(e.target.value)}
              className="w-full px-space-md py-space-sm rounded-lg bg-surface-container-low border border-outline-variant/40 text-on-surface"
            />
          </div>
          <div>
            <label className="block font-label-mono-sm text-label-mono-sm text-on-surface-variant mb-1">
              Required Arrival (HH:MM)
            </label>
            <input
              value={deadlineTime}
              onChange={(e) => setDeadlineTime(e.target.value)}
              className="w-full px-space-md py-space-sm rounded-lg bg-surface-container-low border border-outline-variant/40 text-on-surface"
            />
          </div>
        </div>

        {/* Simulation Toggle */}
        <div className="bg-surface-container-low p-space-md rounded-xl flex flex-col gap-space-md">
          <label className="flex items-center gap-space-sm cursor-pointer">
            <input
              type="checkbox"
              checked={simEnabled}
              onChange={(e) => setSimEnabled(e.target.checked)}
              className="w-4 h-4"
            />
            <span className="font-headline-sm text-headline-sm text-on-surface">
              Enable Controlled Simulation Mode (clearly labeled simulated)
            </span>
          </label>

          {simEnabled && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-space-md">
              <div>
                <label className="block font-label-mono-sm text-label-mono-sm text-on-surface-variant mb-1">
                  Scenario
                </label>
                <select
                  value={simScenario}
                  onChange={(e) => setSimScenario(e.target.value as ScenarioName)}
                  className="w-full px-space-md py-space-sm rounded-lg bg-surface-container border border-outline-variant/40 text-on-surface"
                >
                  <option value="scenario_a">scenario_a</option>
                  <option value="scenario_b">scenario_b</option>
                  <option value="scenario_c">scenario_c</option>
                  <option value="combined">combined</option>
                </select>
              </div>
              <div>
                <label className="block font-label-mono-sm text-label-mono-sm text-on-surface-variant mb-1">
                  Added Delay (mins)
                </label>
                <input
                  type="number"
                  min={0}
                  max={240}
                  value={delayMinutes}
                  onChange={(e) => setDelayMinutes(Number(e.target.value || 0))}
                  className="w-full px-space-md py-space-sm rounded-lg bg-surface-container border border-outline-variant/40 text-on-surface"
                />
              </div>
              <div>
                <label className="block font-label-mono-sm text-label-mono-sm text-on-surface-variant mb-1">
                  Weather Condition
                </label>
                <input
                  value={weatherCondition}
                  onChange={(e) => setWeatherCondition(e.target.value)}
                  className="w-full px-space-md py-space-sm rounded-lg bg-surface-container border border-outline-variant/40 text-on-surface"
                />
              </div>
            </div>
          )}
        </div>

        {(localError || analysisError) && (
          <div className="p-space-md rounded-lg bg-error-container/25 border border-error/40 text-error text-body-sm">
            {localError || analysisError}
          </div>
        )}

        <div className="flex items-center justify-end gap-space-md">
          <button
            type="submit"
            disabled={
              analysisLoading ||
              (!origin && originQuery.trim().length < 2) ||
              destQuery.trim().length < 2 ||
              !/^\d{2}:\d{2}$/.test(departureTime.trim()) ||
              !/^\d{2}:\d{2}$/.test(deadlineTime.trim())
            }
            className="px-space-xl py-space-md rounded-lg bg-primary text-on-primary font-headline-sm text-headline-sm hover:brightness-110 disabled:opacity-50"
          >
            {analysisLoading ? 'Running 4-Agent ADK Workflow...' : 'Start Analysis'}
          </button>
        </div>
      </form>
    </div>
  );
};
