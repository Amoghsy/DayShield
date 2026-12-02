import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AgentWorkflowModal } from '../components/AgentWorkflowModal';
import { DashboardBackdrop } from '../components/DashboardBackdrop';
import { useDayShield } from '../context/DayShieldContext';
import { ApiError } from '../lib/apiClient';
import { dayShieldApi } from '../lib/dayShieldApi';
import type {
  ObservabilityEvent,
  ObservabilityMetricsResponse,
  ScenarioName,
} from '../types/api';

const SCENARIO_CARDS: Array<{
  key: ScenarioName;
  code: string;
  title: string;
  description: string;
}> = [
  {
    key: 'scenario_a',
    code: 'SCENARIO A',
    title: '9:00 AM Meeting +25m Delay',
    description: 'Simulates a 25-minute commute delay affecting a critical morning commitment.',
  },
  {
    key: 'scenario_b',
    code: 'SCENARIO B',
    title: 'Flexible Internal Meeting',
    description: 'Simulates a delay impacting a flexible internal meeting with rescheduling options.',
  },
  {
    key: 'scenario_c',
    code: 'SCENARIO C',
    title: 'Rainy Weather Context',
    description: 'Evaluates rainy weather context without claiming rain proves live traffic.',
  },
  {
    key: 'combined',
    code: 'COMBINED',
    title: 'Weather + GPS + Calendar + Gmail',
    description: 'Combines weather, GPS, Calendar events, and Gmail schedule updates.',
  },
];

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    health,
    healthError,
    integrations,
    googleConnected,
    origin,
    locationPermission,
    locationError,
    locationLoading,
    requestBrowserLocation,
    setManualOriginByQuery,
    weather,
    weatherError,
    weatherLoading,
    refreshWeather,
    calendar,
    calendarLoading,
    calendarError,
    selectedDate,
    setSelectedDate,
    refreshCalendar,
    activeAnalysis,
    analysisLoading,
    analysisError,
    realtimeContext,
    contextLoading,
    contextError,
    runLiveAnalysis,
    runControlledSimulation,
    evaluateContext,
  } = useDayShield();

  const [manualOriginInput, setManualOriginInput] = useState('');
  const [destInput, setDestInput] = useState('M S Ramaiah Institute of Technology, Bengaluru');
  const [destCoords, setDestCoords] = useState<{ latitude: number; longitude: number; label: string } | null>(null);
  const [destError, setDestError] = useState<string | null>(null);
  const [icsMessage, setIcsMessage] = useState<string | null>(null);
  const [calendarExpanded, setCalendarExpanded] = useState(false);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);

  const [metrics, setMetrics] = useState<ObservabilityMetricsResponse | null>(null);
  const [obsEvents, setObsEvents] = useState<ObservabilityEvent[]>([]);
  const [obsError, setObsError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    dayShieldApi
      .getObservabilityMetrics()
      .then((m) => {
        if (active) setMetrics(m);
      })
      .catch((err) => {
        if (active) setObsError(err instanceof ApiError ? err.detail : 'Observability unavailable');
      });
    dayShieldApi
      .getObservabilityEvents(10)
      .then((e) => {
        if (active) setObsEvents(e.events || []);
      })
      .catch(() => {});

    let es: EventSource | null = null;
    try {
      es = new EventSource(dayShieldApi.getObservabilityStreamUrl());
      es.addEventListener('metrics_update', (ev) => {
        try {
          setMetrics(JSON.parse((ev as MessageEvent).data));
          setObsError(null);
        } catch {
          // Ignore malformed frame
        }
      });
      es.addEventListener('activity_event', (ev) => {
        try {
          const item = JSON.parse((ev as MessageEvent).data) as ObservabilityEvent;
          setObsEvents((prev) => [item, ...prev].slice(0, 10));
        } catch {
          // Ignore malformed frame
        }
      });
      es.onerror = () => {
        es?.close();
      };
    } catch {
      // Fallback to initial REST snapshot
    }

    return () => {
      active = false;
      es?.close();
    };
  }, []);

  const handleGeocodeDestination = async () => {
    if (destInput.trim().length < 2) {
      setDestError('Enter a destination name.');
      return;
    }
    setDestError(null);
    try {
      const geo = await dayShieldApi.geocodeLocation(destInput.trim());
      setDestCoords({ latitude: geo.latitude, longitude: geo.longitude, label: geo.label });
    } catch (err) {
      setDestError(err instanceof ApiError ? err.detail : 'Destination geocoding failed.');
    }
  };

  const handleRunLive = async () => {
    setDestError(null);
    if (!origin) {
      setDestError(
        'Please provide your starting location first (Grant Browser GPS or enter & Geocode a manual starting location) before starting the 4-agent analysis.',
      );
      return;
    }

    let resolvedDest = destCoords;
    if (!resolvedDest && destInput.trim().length >= 2) {
      try {
        const geo = await dayShieldApi.geocodeLocation(destInput.trim());
        resolvedDest = { latitude: geo.latitude, longitude: geo.longitude, label: geo.label };
        setDestCoords(resolvedDest);
      } catch (err) {
        setDestError(err instanceof ApiError ? err.detail : 'Could not geocode destination.');
        return;
      }
    }

    if (!resolvedDest) {
      setDestError('Please enter and Set a destination venue before starting the 4-agent analysis.');
      return;
    }

    await evaluateContext({
      date: selectedDate,
      origin_latitude: origin.latitude,
      origin_longitude: origin.longitude,
      origin_label: origin.label,
      location_permission_status: locationPermission,
      location_source: origin.source === 'device_gps' ? 'device_gps' : 'manual',
      location_timestamp: origin.timestamp ?? null,
      destination_latitude: resolvedDest.latitude,
      destination_longitude: resolvedDest.longitude,
      destination_label: resolvedDest.label || destInput.trim(),
      simulation: { enabled: false },
    }).catch(() => {});

    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const dep = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const arrDate = new Date(now.getTime() + 45 * 60000);
    const arr = `${pad(arrDate.getHours())}:${pad(arrDate.getMinutes())}`;

    const res = await runLiveAnalysis({
      origin,
      destination: { ...resolvedDest, source: 'manual' },
      departure_time: dep,
      required_arrival_time: arr,
      simulation: {
        enabled: false,
        scenario: 'scenario_a',
        added_delay_minutes: 0,
        weather_condition: weather?.condition || 'Clear',
      },
    });
    navigate(`/analysis/${res.analysis_id}`);
  };

  const handleRunSim = async (scenario: ScenarioName) => {
    const res = await runControlledSimulation(scenario);
    navigate(`/analysis/${res.analysis_id}`);
  };

  const handleDownloadIcs = async (online: boolean) => {
    setIcsMessage(null);
    try {
      const filename = online
        ? await dayShieldApi.downloadOnlineDemoIcs()
        : await dayShieldApi.downloadDemoIcs();
      setIcsMessage(`Downloaded ${filename}`);
    } catch (err) {
      setIcsMessage(err instanceof ApiError ? err.detail : 'Download failed.');
    }
  };

  const commute = activeAnalysis?.commute_assessment;
  const schedule = activeAnalysis?.schedule_assessment;
  const events = calendar?.events || [];

  return (
    <div className="flex flex-col w-full relative">
      <AgentWorkflowModal isOpen={analysisLoading} />
      <DashboardBackdrop />
      <div className="w-full px-margin-mobile lg:px-margin py-space-xl max-w-[1520px] mx-auto flex flex-col gap-space-2xl relative z-10">
        {/* Hero Status Bar */}
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-space-lg bg-surface-container-low/85 backdrop-blur-md p-space-lg rounded-xl shadow-lg relative overflow-hidden">
          <div className="flex flex-col gap-space-xs z-10">
            <div className="flex items-center gap-space-sm flex-wrap">
              <span
                className={`px-space-md py-space-xs rounded-full font-label-mono-sm text-label-mono-sm flex items-center gap-space-xs tracking-wider uppercase ${
                  health?.status === 'ok'
                    ? 'bg-tertiary/20 text-tertiary'
                    : 'bg-error-container/40 text-error'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    health?.status === 'ok' ? 'bg-tertiary' : 'bg-error animate-ping'
                  }`}
                />
                {health?.status === 'ok'
                  ? 'Backend Connected'
                  : healthError
                    ? 'Backend Unavailable'
                    : 'Checking API...'}
              </span>

              <span className="px-space-md py-space-xs rounded-full bg-surface-container-high text-on-surface-variant font-label-mono-sm text-label-mono-sm">
                Calendar: {googleConnected ? 'Google Live' : 'Demo Sample'}
              </span>

              <span className="px-space-md py-space-xs rounded-full bg-surface-container-high text-tertiary font-label-mono-sm text-label-mono-sm flex items-center gap-space-xs">
                <span className="material-symbols-outlined text-[14px]">thunderstorm</span>
                {weather
                  ? `${weather.summary} (${weather.data_source})`
                  : 'Weather: awaiting origin'}
              </span>
            </div>

            <h1 className="font-headline-lg text-headline-lg font-semibold text-on-surface tracking-tight mt-space-xs">
              Operational Situational Command
            </h1>
            <p className="font-body-md text-body-md text-on-surface-variant">
              Live FastAPI + Google ADK integration for location, weather, OSRM routing, Google
              Calendar, and approval-gated recovery.
            </p>
          </div>

          <div className="flex items-center gap-space-md flex-wrap z-10">
            <button
              type="button"
              disabled={analysisLoading || contextLoading}
              onClick={handleRunLive}
              className="px-space-lg py-space-md rounded-lg bg-primary text-on-primary font-headline-sm text-headline-sm flex items-center gap-space-xs hover:brightness-110 transition-all shadow-md disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[18px]">play_arrow</span>
              <span>{analysisLoading || contextLoading ? 'Running...' : 'Run Live Analysis'}</span>
            </button>
            <Link
              to="/run"
              className="px-space-lg py-space-md rounded-lg bg-surface-container-high hover:bg-surface-bright text-on-surface font-headline-sm text-headline-sm flex items-center gap-space-xs transition-all shadow-md"
            >
              <span className="material-symbols-outlined text-[18px] text-tertiary">tune</span>
              <span>Custom Analysis</span>
            </Link>
          </div>
        </div>

        {(healthError || analysisError || contextError || destError) && (
          <div className="p-space-md rounded-xl bg-error-container/25 border border-error/40 text-error font-body-md">
            {healthError || analysisError || contextError || destError}
          </div>
        )}

        {/* Location, Weather & Calendar Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg">
          {/* Location & Weather */}
          <section className="lg:col-span-6 bg-surface-container/85 p-space-xl rounded-xl shadow-lg flex flex-col gap-space-md">
            <div className="flex items-center justify-between gap-space-sm">
              <h2 className="font-headline-md text-headline-md text-on-surface">
                Location &amp; Weather Telemetry
              </h2>
              <span className="px-space-sm py-space-xs rounded-full bg-surface-container-low font-label-mono-sm text-label-mono-sm text-tertiary">
                Permission: {locationPermission}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-sm">
              <div className="flex flex-col gap-space-xs">
                <label className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                  Manual Starting Location
                </label>
                <div className="flex gap-space-xs">
                  <input
                    value={manualOriginInput}
                    onChange={(e) => setManualOriginInput(e.target.value)}
                    placeholder="e.g. Indiranagar, Bengaluru"
                    className="flex-1 px-space-sm py-space-xs rounded-lg bg-surface-container-low border border-outline-variant/40 text-on-surface text-body-sm"
                  />
                  <button
                    type="button"
                    disabled={locationLoading || manualOriginInput.trim().length < 2}
                    onClick={() => setManualOriginByQuery(manualOriginInput.trim())}
                    className="px-space-sm py-space-xs rounded-lg bg-surface-container-high text-on-surface font-label-mono-sm text-label-mono-sm hover:bg-surface-bright disabled:opacity-50"
                  >
                    Geocode
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-space-xs">
                <label className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                  Destination Venue
                </label>
                <div className="flex gap-space-xs">
                  <input
                    value={destInput}
                    onChange={(e) => setDestInput(e.target.value)}
                    placeholder="e.g. MSRIT, Bengaluru"
                    className="flex-1 px-space-sm py-space-xs rounded-lg bg-surface-container-low border border-outline-variant/40 text-on-surface text-body-sm"
                  />
                  <button
                    type="button"
                    onClick={handleGeocodeDestination}
                    className="px-space-sm py-space-xs rounded-lg bg-surface-container-high text-on-surface font-label-mono-sm text-label-mono-sm hover:bg-surface-bright"
                  >
                    Set
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-space-sm">
              <button
                type="button"
                disabled={locationLoading}
                onClick={requestBrowserLocation}
                className="px-space-md py-space-xs rounded-lg bg-primary/20 text-primary font-label-mono-sm text-label-mono-sm hover:bg-primary/30"
              >
                {locationLoading ? 'Locating...' : 'Grant Browser GPS'}
              </button>
              <button
                type="button"
                disabled={weatherLoading || !origin}
                onClick={() => refreshWeather(true)}
                className="px-space-md py-space-xs rounded-lg bg-surface-container-high text-on-surface font-label-mono-sm text-label-mono-sm hover:bg-surface-bright disabled:opacity-50"
              >
                {weatherLoading ? 'Refreshing...' : 'Refresh Weather'}
              </button>
            </div>

            <div className="bg-surface-container-low p-space-md rounded-lg flex flex-col gap-1 font-label-mono-sm text-label-mono-sm">
              <div>
                <span className="text-on-surface-variant">Origin: </span>
                {origin
                  ? `${origin.label || origin.source} (${origin.latitude.toFixed(4)}, ${origin.longitude.toFixed(4)})`
                  : 'Not set (grant GPS or geocode manual origin)'}
              </div>
              <div>
                <span className="text-on-surface-variant">Destination: </span>
                {destCoords
                  ? `${destCoords.label} (${destCoords.latitude.toFixed(4)}, ${destCoords.longitude.toFixed(4)})`
                  : destInput || 'Not set'}
              </div>
              <div>
                <span className="text-on-surface-variant">Weather: </span>
                {weather ? `${weather.summary} [${weather.data_source}]` : 'Not fetched yet'}
              </div>
              {(locationError || destError || weatherError) && (
                <div className="text-error mt-1">{locationError || destError || weatherError}</div>
              )}
            </div>
          </section>

          {/* Calendar & .ics Downloads */}
          <section
            className={`${
              calendarExpanded ? 'lg:col-span-12' : 'lg:col-span-6'
            } bg-surface-container/85 p-space-xl rounded-xl shadow-lg flex flex-col gap-space-md transition-all`}
          >
            <div className="flex flex-wrap items-center justify-between gap-space-sm">
              <button
                type="button"
                onClick={() => setCalendarExpanded((v) => !v)}
                className="flex items-center gap-space-xs text-left group"
                title={calendarExpanded ? 'Collapse Calendar Events' : 'Expand Calendar Events side-by-side'}
              >
                <h2 className="font-headline-md text-headline-md text-on-surface group-hover:text-primary transition-colors">
                  Calendar Events
                </h2>
                <span className="material-symbols-outlined text-[18px] text-on-surface-variant group-hover:text-primary transition-colors">
                  {calendarExpanded ? 'close_fullscreen' : 'open_in_full'}
                </span>
              </button>
              <div className="flex items-center gap-space-xs flex-wrap">
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => {
                    setSelectedDate(e.target.value);
                    refreshCalendar(e.target.value, 2);
                  }}
                  className="px-space-sm py-1 rounded-lg bg-surface-container-low border border-outline-variant/40 text-on-surface font-label-mono-sm text-label-mono-sm"
                />
                <button
                  type="button"
                  onClick={() => refreshCalendar(selectedDate, 2)}
                  className="px-space-sm py-1 rounded-lg bg-surface-container-high text-on-surface font-label-mono-sm text-label-mono-sm"
                >
                  {calendarLoading ? 'Loading...' : 'Refresh'}
                </button>
                <button
                  type="button"
                  onClick={() => setCalendarExpanded((v) => !v)}
                  className="px-space-sm py-1 rounded-lg bg-primary/20 text-primary hover:bg-primary/30 font-label-mono-sm text-label-mono-sm"
                >
                  {calendarExpanded ? 'Compact View' : 'Side-by-Side'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-space-xs">
              <span
                className={`px-space-sm py-0.5 rounded-full font-label-mono-sm text-label-mono-sm ${
                  calendar?.data_source === 'live'
                    ? 'bg-tertiary/20 text-tertiary'
                    : 'bg-surface-container-high text-secondary'
                }`}
              >
                Source: {calendar?.data_source || 'loading'}
              </span>
              <button
                type="button"
                onClick={() => handleDownloadIcs(false)}
                className="px-space-sm py-0.5 rounded-lg bg-surface-container-high hover:bg-surface-bright text-on-surface font-label-mono-sm text-label-mono-sm"
              >
                Download Test .ics
              </button>
              <button
                type="button"
                onClick={() => handleDownloadIcs(true)}
                className="px-space-sm py-0.5 rounded-lg bg-surface-container-high hover:bg-surface-bright text-on-surface font-label-mono-sm text-label-mono-sm"
              >
                Download Online .ics
              </button>
              {icsMessage && (
                <span className="font-label-mono-sm text-label-mono-sm text-tertiary">
                  {icsMessage}
                </span>
              )}
            </div>

            {calendarError && <div className="text-error text-body-sm">{calendarError}</div>}

            {calendarExpanded ? (
              (() => {
                const selectedEvent =
                  events.find((ev) => ev.event_id === selectedEventId) || events[0] || null;
                const freeSlots = calendar?.free_slots || [];
                return (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg items-start">
                    {/* Left: Larger 2-column side-by-side event cards */}
                    <div className="lg:col-span-7 grid grid-cols-1 md:grid-cols-2 gap-space-sm">
                      {events.length === 0 ? (
                        <div className="md:col-span-2 text-on-surface-variant text-body-sm p-space-md bg-surface-container-low rounded-lg">
                          No events returned for {selectedDate}.
                        </div>
                      ) : (
                        events.map((ev) => {
                          const isSelected = selectedEvent?.event_id === ev.event_id;
                          return (
                            <button
                              key={ev.event_id}
                              type="button"
                              onClick={() => setSelectedEventId(ev.event_id)}
                              className={`text-left p-space-md rounded-xl border transition-all flex flex-col gap-space-xs ${
                                isSelected
                                  ? 'bg-primary/10 border-primary/60 shadow-md'
                                  : 'bg-surface-container-low border-outline-variant/20 hover:border-primary/40 hover:bg-surface-container-high/70'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-space-xs">
                                <span className="font-headline-sm text-body-md font-semibold text-on-surface">
                                  {ev.title}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-surface-container-high font-label-mono-sm text-label-mono-sm text-tertiary shrink-0">
                                  {ev.event_category || 'other'}
                                </span>
                              </div>
                              <div className="font-label-mono-sm text-label-mono-sm text-primary">
                                {ev.start_time} → {ev.end_time}
                              </div>
                              <div className="text-body-sm text-on-surface-variant line-clamp-2">
                                {ev.location || (ev.is_online ? 'Online Meeting' : 'No location')}
                              </div>
                              <div className="flex items-center gap-space-xs flex-wrap mt-auto pt-1">
                                <span className="px-2 py-0.5 rounded bg-surface-container text-[11px] font-label-mono-sm text-on-surface-variant">
                                  {ev.is_online ? 'Online' : 'In-Person'}
                                </span>
                                {ev.attendees && ev.attendees.length > 0 && (
                                  <span className="px-2 py-0.5 rounded bg-surface-container text-[11px] font-label-mono-sm text-on-surface-variant">
                                    {ev.attendees.length} attendee{ev.attendees.length > 1 ? 's' : ''}
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>

                    {/* Right: Selected Event Details + Free Slots */}
                    <div className="lg:col-span-5 flex flex-col gap-space-md">
                      {selectedEvent && (
                        <div className="p-space-lg rounded-xl bg-surface-container-low border border-outline-variant/30 flex flex-col gap-space-sm">
                          <div className="flex items-start justify-between gap-space-sm">
                            <div>
                              <div className="font-label-mono-sm text-label-mono-sm text-tertiary uppercase">
                                Selected Event
                              </div>
                              <h3 className="font-headline-md text-headline-sm text-on-surface mt-0.5">
                                {selectedEvent.title}
                              </h3>
                            </div>
                            <span className="px-space-sm py-0.5 rounded-full bg-primary/20 text-primary font-label-mono-sm text-label-mono-sm">
                              {selectedEvent.event_category || 'other'}
                            </span>
                          </div>

                          <div className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                            {selectedEvent.start_time} → {selectedEvent.end_time}
                          </div>

                          <div className="text-body-sm text-on-surface">
                            <span className="text-on-surface-variant">Location: </span>
                            {selectedEvent.location || (selectedEvent.is_online ? 'Online Meeting' : 'Not specified')}
                          </div>

                          {selectedEvent.description && (
                            <p className="text-body-sm text-on-surface-variant">
                              {selectedEvent.description}
                            </p>
                          )}

                          <div className="flex flex-wrap gap-space-xs pt-1">
                            <span className="px-2 py-0.5 rounded bg-surface-container-high font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                              {selectedEvent.is_online ? 'Online' : 'In-Person'}
                            </span>
                            {selectedEvent.can_join_online && (
                              <span className="px-2 py-0.5 rounded bg-tertiary/20 font-label-mono-sm text-label-mono-sm text-tertiary">
                                Can Join Online
                              </span>
                            )}
                            {selectedEvent.has_external_attendees && (
                              <span className="px-2 py-0.5 rounded bg-secondary/20 font-label-mono-sm text-label-mono-sm text-secondary">
                                External Attendees
                              </span>
                            )}
                          </div>

                          {selectedEvent.attendees && selectedEvent.attendees.length > 0 && (
                            <div className="text-body-sm text-on-surface-variant">
                              <span className="font-label-mono-sm text-label-mono-sm">Attendees: </span>
                              {selectedEvent.attendees.join(', ')}
                            </div>
                          )}

                          {selectedEvent.location && !selectedEvent.is_online && (
                            <button
                              type="button"
                              onClick={() => {
                                setDestInput(selectedEvent.location || '');
                                setDestCoords(null);
                              }}
                              className="mt-1 self-start px-space-md py-1.5 rounded-lg bg-primary/20 text-primary hover:bg-primary/30 font-label-mono-sm text-label-mono-sm"
                            >
                              Use Venue as Destination
                            </button>
                          )}
                        </div>
                      )}

                      <div className="p-space-lg rounded-xl bg-surface-container-low border border-outline-variant/30 flex flex-col gap-space-xs">
                        <div className="font-label-mono-sm text-label-mono-sm text-tertiary uppercase">
                          Free Slots ({freeSlots.length})
                        </div>
                        {freeSlots.length === 0 ? (
                          <div className="text-body-sm text-on-surface-variant">
                            No free slots detected for {selectedDate}.
                          </div>
                        ) : (
                          <div className="flex flex-col gap-1">
                            {freeSlots.map((slot, idx) => (
                              <div
                                key={`${slot.start_time}-${idx}`}
                                className="flex items-center justify-between text-body-sm font-label-mono-sm text-on-surface bg-surface-container px-space-sm py-1.5 rounded-lg"
                              >
                                <span>
                                  {slot.start_time} → {slot.end_time}
                                </span>
                                <span className="text-tertiary">{slot.duration_minutes}m free</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()
            ) : (
              <div className="flex flex-col gap-space-xs max-h-56 overflow-y-auto">
                {events.length === 0 ? (
                  <div className="text-on-surface-variant text-body-sm">
                    No events returned for {selectedDate}.
                  </div>
                ) : (
                  events.map((ev) => (
                    <button
                      key={ev.event_id}
                      type="button"
                      onClick={() => {
                        setSelectedEventId(ev.event_id);
                        setCalendarExpanded(true);
                      }}
                      className="text-left p-space-sm rounded-lg bg-surface-container-low hover:bg-surface-container-high/80 border border-transparent hover:border-primary/40 flex flex-col gap-0.5 transition-all cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-space-sm">
                        <span className="font-medium text-on-surface text-body-sm">{ev.title}</span>
                        <span className="font-label-mono-sm text-label-mono-sm text-tertiary">
                          {ev.event_category || 'other'}
                        </span>
                      </div>
                      <div className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                        {ev.start_time} → {ev.end_time} • {ev.location || (ev.is_online ? 'Online' : 'No location')}
                      </div>
                    </button>
                  ))
                )}
              </div>
            )}
          </section>
        </div>

        {/* Latest Context & Analysis Snapshot */}
        {(realtimeContext || activeAnalysis) && (
          <section className="bg-surface-container/85 p-space-xl rounded-xl shadow-lg flex flex-col gap-space-md">
            <div className="flex items-center justify-between flex-wrap gap-space-sm">
              <h2 className="font-headline-md text-headline-md text-on-surface">
                Latest Backend Assessment
              </h2>
              {activeAnalysis && (
                <Link
                  to={`/analysis/${activeAnalysis.analysis_id}`}
                  className="px-space-md py-space-xs rounded-lg bg-primary text-on-primary font-label-mono-sm text-label-mono-sm font-semibold"
                >
                  Open Analysis &amp; Approvals →
                </Link>
              )}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-space-md">
              <div className="p-space-md rounded-lg bg-surface-container-low">
                <div className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                  Baseline Travel
                </div>
                <div className="font-headline-sm text-headline-sm text-on-surface mt-1">
                  {commute?.baseline_travel_minutes ??
                    realtimeContext?.baseline_travel_minutes ??
                    'N/A'}{' '}
                  min
                </div>
              </div>
              <div className="p-space-md rounded-lg bg-surface-container-low">
                <div className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                  Current Est.
                </div>
                <div className="font-headline-sm text-headline-sm text-error mt-1">
                  {commute?.estimated_travel_minutes ??
                    realtimeContext?.current_estimated_travel_minutes ??
                    'N/A'}{' '}
                  min
                </div>
              </div>
              <div className="p-space-md rounded-lg bg-surface-container-low">
                <div className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                  Weather Risk / Delay
                </div>
                <div className="font-headline-sm text-headline-sm text-tertiary mt-1">
                  {realtimeContext?.weather_risk || commute?.weather_context || 'N/A'}
                </div>
              </div>
              <div className="p-space-md rounded-lg bg-surface-container-low">
                <div className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                  Impacted Events
                </div>
                <div className="font-headline-sm text-headline-sm text-on-surface mt-1">
                  {schedule?.impacted_events.length ?? (realtimeContext?.next_event ? 1 : 0)}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Controlled Simulation Lab */}
        <section id="demo-scenarios" className="flex flex-col gap-space-md">
          <div className="flex items-center justify-between flex-wrap gap-space-sm">
            <div>
              <h2 className="font-headline-md text-headline-md text-on-surface">
                Controlled Simulation Lab
              </h2>
              <p className="font-body-sm text-body-sm text-on-surface-variant">
                Calls <code>POST /api/simulation/run</code> with backend-supported scenarios (labeled
                as simulated).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-space-md">
            {SCENARIO_CARDS.map((card) => (
              <div
                key={card.key}
                className="bg-surface-container p-space-lg rounded-xl flex flex-col justify-between gap-space-md shadow-md"
              >
                <div>
                  <span className="font-label-mono-sm text-label-mono-sm text-tertiary">
                    {card.code} • SIMULATED
                  </span>
                  <h3 className="font-headline-sm text-headline-sm text-on-surface mt-1">
                    {card.title}
                  </h3>
                  <p className="font-body-sm text-body-sm text-on-surface-variant mt-1">
                    {card.description}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={analysisLoading}
                  onClick={() => handleRunSim(card.key)}
                  className="w-full py-space-sm rounded-lg bg-surface-container-high hover:bg-primary hover:text-on-primary text-on-surface font-label-mono-sm text-label-mono-sm font-semibold transition-all disabled:opacity-50"
                >
                  {analysisLoading ? 'Running...' : `Run ${card.code}`}
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Live Backend Observability */}
        <section className="bg-surface-container/85 p-space-xl rounded-xl shadow-lg flex flex-col gap-space-md">
          <div className="flex items-center justify-between flex-wrap gap-space-sm">
            <h2 className="font-headline-md text-headline-md text-on-surface">
              Backend Observability (Live Metrics &amp; SSE)
            </h2>
            <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
              OSRM: {integrations?.osrm?.available ? 'Available (estimate only)' : 'Unknown'} •
              Gemini: {integrations?.gemini?.configured ? integrations.gemini.model : 'Not configured'}
            </span>
          </div>
          {obsError && <div className="text-error text-body-sm">{obsError}</div>}
          {metrics && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-space-md font-label-mono-sm text-label-mono-sm">
              <div className="p-space-sm rounded-lg bg-surface-container-low">
                Total Requests: <strong className="text-on-surface">{metrics.total_requests}</strong>
              </div>
              <div className="p-space-sm rounded-lg bg-surface-container-low">
                RPM: <strong className="text-on-surface">{metrics.requests_per_minute}</strong>
              </div>
              <div className="p-space-sm rounded-lg bg-surface-container-low">
                Avg Latency:{' '}
                <strong className="text-on-surface">{Math.round(metrics.avg_latency_ms)} ms</strong>
              </div>
              <div className="p-space-sm rounded-lg bg-surface-container-low">
                4xx / 5xx:{' '}
                <strong className="text-on-surface">
                  {metrics.error_4xx_count} / {metrics.error_5xx_count}
                </strong>
              </div>
            </div>
          )}
          {obsEvents.length > 0 && (
            <div className="flex flex-col gap-1 max-h-40 overflow-y-auto font-label-mono-sm text-label-mono-sm">
              {obsEvents.map((ev, i) => (
                <div
                  key={`${ev.timestamp}-${i}`}
                  className="p-2 rounded bg-surface-container-low flex justify-between gap-2"
                >
                  <span className="text-on-surface">{ev.description}</span>
                  <span className="text-on-surface-variant shrink-0">{ev.event_type}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
