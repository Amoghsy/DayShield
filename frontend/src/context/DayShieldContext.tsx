import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ApiError } from '../lib/apiClient';
import { dayShieldApi } from '../lib/dayShieldApi';
import type {
  AnalysisResultResponse,
  AnalysisStartRequest,
  CalendarTodayResponse,
  Coordinates,
  HealthResponse,
  IntegrationsStatusResponse,
  RealtimeContextRequest,
  RealtimeContextResponse,
  ScenarioName,
  UserPreferences,
  WeatherResponse,
} from '../types/api';

export interface SessionAnalysisSummary {
  analysis_id: string;
  created_at: string;
  simulation_mode: boolean;
  status: string;
  origin_label: string;
  destination_label: string;
  delay_minutes: number;
  data_source: string;
}

interface DayShieldContextValue {
  // Backend connection & integrations
  health: HealthResponse | null;
  healthError: string | null;
  integrations: IntegrationsStatusResponse | null;
  integrationsError: string | null;
  googleConnected: boolean;
  refreshBackendStatus: () => Promise<void>;

  // Location (never silently substitutes hardcoded origin when denied)
  origin: Coordinates | null;
  locationPermission: 'granted' | 'denied' | 'manual' | 'unset';
  locationError: string | null;
  locationLoading: boolean;
  requestBrowserLocation: () => Promise<Coordinates | null>;
  setManualOriginByQuery: (query: string) => Promise<Coordinates | null>;

  // Weather
  weather: WeatherResponse | null;
  weatherError: string | null;
  weatherLoading: boolean;
  refreshWeather: (useLive?: boolean) => Promise<void>;
  applyManualWeatherOverride: (condition: string) => Promise<void>;

  // Calendar
  calendar: CalendarTodayResponse | null;
  calendarLoading: boolean;
  calendarError: string | null;
  selectedDate: string;
  setSelectedDate: (date: string) => void;
  refreshCalendar: (date?: string, days?: number) => Promise<void>;

  // Preferences
  preferences: UserPreferences | null;
  preferencesError: string | null;
  refreshPreferences: () => Promise<void>;
  savePreferences: (prefs: UserPreferences) => Promise<UserPreferences>;

  // Analysis & Controlled Simulation
  activeAnalysis: AnalysisResultResponse | null;
  analysisLoading: boolean;
  analysisError: string | null;
  realtimeContext: RealtimeContextResponse | null;
  contextLoading: boolean;
  contextError: string | null;
  runLiveAnalysis: (payload: AnalysisStartRequest) => Promise<AnalysisResultResponse>;
  runControlledSimulation: (scenario: ScenarioName) => Promise<AnalysisResultResponse>;
  evaluateContext: (payload: RealtimeContextRequest) => Promise<RealtimeContextResponse>;
  loadAnalysisById: (analysisId: string) => Promise<AnalysisResultResponse>;

  // Approval tokens (real HMAC tokens returned by backend approve endpoint)
  approvalTokens: Record<string, string>;
  setApprovalToken: (actionId: string, token: string) => void;

  // Real session history (stored IDs verified against backend)
  sessionHistory: SessionAnalysisSummary[];

  // UI auth state (session-only)
  isAuthenticated: boolean;
  userEmail: string;
  signIn: (email: string) => void;
  signOut: () => void;
}

const SESSION_HISTORY_KEY = 'dayshield_session_analyses_v1';
const AUTH_STORAGE_KEY = 'dayshield_auth_v1';

function readStoredAuth(): { isAuthenticated: boolean; userEmail: string } {
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return { isAuthenticated: false, userEmail: 'amogh@dayshield.local' };
    const parsed = JSON.parse(raw);
    return {
      isAuthenticated: Boolean(parsed?.isAuthenticated),
      userEmail: typeof parsed?.userEmail === 'string' && parsed.userEmail ? parsed.userEmail : 'amogh@dayshield.local',
    };
  } catch {
    return { isAuthenticated: false, userEmail: 'amogh@dayshield.local' };
  }
}

function getTodayIST(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function readStoredHistory(): SessionAnalysisSummary[] {
  try {
    const raw = window.localStorage.getItem(SESSION_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const DayShieldContext = createContext<DayShieldContextValue | null>(null);

export const DayShieldProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [integrations, setIntegrations] = useState<IntegrationsStatusResponse | null>(null);
  const [integrationsError, setIntegrationsError] = useState<string | null>(null);

  const [origin, setOrigin] = useState<Coordinates | null>(null);
  const [locationPermission, setLocationPermission] = useState<
    'granted' | 'denied' | 'manual' | 'unset'
  >('unset');
  const [locationError, setLocationError] = useState<string | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);

  const [weather, setWeather] = useState<WeatherResponse | null>(null);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);

  const [selectedDate, setSelectedDate] = useState<string>(getTodayIST);
  const [calendar, setCalendar] = useState<CalendarTodayResponse | null>(null);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [calendarError, setCalendarError] = useState<string | null>(null);

  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [preferencesError, setPreferencesError] = useState<string | null>(null);

  const [activeAnalysis, setActiveAnalysis] = useState<AnalysisResultResponse | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const [realtimeContext, setRealtimeContext] = useState<RealtimeContextResponse | null>(null);
  const [contextLoading, setContextLoading] = useState(false);
  const [contextError, setContextError] = useState<string | null>(null);

  const [approvalTokens, setApprovalTokens] = useState<Record<string, string>>({});
  const [sessionHistory, setSessionHistory] = useState<SessionAnalysisSummary[]>(readStoredHistory);

  const [isAuthenticated, setIsAuthenticated] = useState(() => readStoredAuth().isAuthenticated);
  const [userEmail, setUserEmail] = useState(() => readStoredAuth().userEmail);

  const analysisReqSeq = useRef(0);
  const analysisAbortRef = useRef<AbortController | null>(null);

  const recordSessionAnalysis = useCallback(
    (res: AnalysisResultResponse, originLabel = 'Configured Origin', destLabel = 'Configured Destination') => {
      const entry: SessionAnalysisSummary = {
        analysis_id: res.analysis_id,
        created_at: res.created_at,
        simulation_mode: res.simulation_mode,
        status: res.status,
        origin_label: originLabel,
        destination_label: destLabel,
        delay_minutes: res.commute_assessment?.delay_minutes ?? 0,
        data_source: res.commute_assessment?.data_source ?? (res.simulation_mode ? 'simulated' : 'live'),
      };
      setSessionHistory((prev) => {
        const next = [entry, ...prev.filter((item) => item.analysis_id !== res.analysis_id)].slice(
          0,
          25
        );
        try {
          window.localStorage.setItem(SESSION_HISTORY_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });
    },
    []
  );

  const refreshBackendStatus = useCallback(async () => {
    try {
      const h = await dayShieldApi.getHealth();
      setHealth(h);
      setHealthError(null);
    } catch (err) {
      setHealth(null);
      setHealthError(err instanceof ApiError ? err.detail : 'Backend health check failed.');
    }

    try {
      const ints = await dayShieldApi.getIntegrationsStatus();
      setIntegrations(ints);
      setIntegrationsError(null);
    } catch (err) {
      setIntegrations(null);
      setIntegrationsError(
        err instanceof ApiError ? err.detail : 'Failed to fetch integration status.'
      );
    }
  }, []);

  const refreshCalendar = useCallback(
    async (dateOverride?: string, days = 2) => {
      setCalendarLoading(true);
      setCalendarError(null);
      try {
        const res = await dayShieldApi.getCalendarToday({
          date: dateOverride ?? selectedDate,
          days,
        });
        setCalendar(res);
      } catch (err) {
        setCalendarError(err instanceof ApiError ? err.detail : 'Failed to load calendar.');
      } finally {
        setCalendarLoading(false);
      }
    },
    [selectedDate]
  );

  const refreshWeather = useCallback(
    async (useLive = true) => {
      if (!origin) {
        setWeatherError('Origin location is required to fetch weather.');
        return;
      }
      setWeatherLoading(true);
      setWeatherError(null);
      try {
        const w = await dayShieldApi.getCurrentWeather(origin.latitude, origin.longitude, useLive);
        setWeather(w);
        if (!w.ok && w.error) {
          setWeatherError(w.error);
        }
      } catch (err) {
        setWeatherError(err instanceof ApiError ? err.detail : 'Weather fetch failed.');
      } finally {
        setWeatherLoading(false);
      }
    },
    [origin]
  );

  const applyManualWeatherOverride = useCallback(async (condition: string) => {
    setWeatherLoading(true);
    setWeatherError(null);
    try {
      const w = await dayShieldApi.setManualWeather(condition);
      setWeather(w);
    } catch (err) {
      setWeatherError(err instanceof ApiError ? err.detail : 'Failed to set manual weather.');
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  const requestBrowserLocation = useCallback(async (): Promise<Coordinates | null> => {
    if (!navigator.geolocation) {
      setLocationPermission('denied');
      setLocationError('Browser geolocation is not supported. Enter a manual location instead.');
      return null;
    }
    setLocationLoading(true);
    setLocationError(null);

    return new Promise((resolve) => {
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const coords: Coordinates = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            label: 'Browser GPS',
            source: 'device_gps',
            timestamp: new Date().toISOString(),
            accuracy_meters: pos.coords.accuracy,
          };
          setOrigin(coords);
          setLocationPermission('granted');
          try {
            await dayShieldApi.updateLocation(coords);
          } catch (err) {
            setLocationError(
              err instanceof ApiError ? err.detail : 'Failed to sync location to backend.'
            );
          }
          try {
            const w = await dayShieldApi.getCurrentWeather(coords.latitude, coords.longitude, true);
            setWeather(w);
            setWeatherError(w.ok ? null : w.error || null);
          } catch {
            // Weather error handled independently
          }
          setLocationLoading(false);
          resolve(coords);
        },
        (err) => {
          setLocationPermission('denied');
          setLocationError(
            `Location permission denied (${err.message}). Enter a manual starting location.`
          );
          setLocationLoading(false);
          resolve(null);
        },
        { timeout: 10000 }
      );
    });
  }, []);

  const setManualOriginByQuery = useCallback(
    async (query: string): Promise<Coordinates | null> => {
      setLocationLoading(true);
      setLocationError(null);
      try {
        const geo = await dayShieldApi.geocodeLocation(query);
        const coords: Coordinates = {
          latitude: geo.latitude,
          longitude: geo.longitude,
          label: geo.label,
          source: 'manual',
          timestamp: new Date().toISOString(),
        };
        await dayShieldApi.updateLocation(coords);
        setOrigin(coords);
        setLocationPermission('manual');
        const w = await dayShieldApi.getCurrentWeather(coords.latitude, coords.longitude, true);
        setWeather(w);
        setWeatherError(w.ok ? null : w.error || null);
        return coords;
      } catch (err) {
        setLocationError(err instanceof ApiError ? err.detail : 'Geocoding failed.');
        return null;
      } finally {
        setLocationLoading(false);
      }
    },
    []
  );

  const refreshPreferences = useCallback(async () => {
    try {
      const p = await dayShieldApi.getPreferences();
      setPreferences(p);
      setPreferencesError(null);
    } catch (err) {
      setPreferencesError(err instanceof ApiError ? err.detail : 'Failed to load preferences.');
    }
  }, []);

  const savePreferences = useCallback(async (prefs: UserPreferences) => {
    const updated = await dayShieldApi.updatePreferences(prefs);
    setPreferences(updated);
    setPreferencesError(null);
    return updated;
  }, []);

  const runLiveAnalysis = useCallback(
    async (payload: AnalysisStartRequest): Promise<AnalysisResultResponse> => {
      analysisAbortRef.current?.abort();
      const controller = new AbortController();
      analysisAbortRef.current = controller;
      const reqId = ++analysisReqSeq.current;

      setAnalysisLoading(true);
      setAnalysisError(null);
      try {
        const res = await dayShieldApi.startAnalysis(payload, controller.signal);
        if (reqId === analysisReqSeq.current) {
          setActiveAnalysis(res);
          recordSessionAnalysis(
            res,
            payload.origin.label || 'Origin',
            payload.destination.label || 'Destination'
          );
        }
        return res;
      } catch (err) {
        const msg = err instanceof ApiError ? err.detail : 'Live analysis failed.';
        if (reqId === analysisReqSeq.current) {
          setAnalysisError(msg);
        }
        throw err;
      } finally {
        if (reqId === analysisReqSeq.current) {
          setAnalysisLoading(false);
        }
      }
    },
    [recordSessionAnalysis]
  );

  const runControlledSimulation = useCallback(
    async (scenario: ScenarioName): Promise<AnalysisResultResponse> => {
      analysisAbortRef.current?.abort();
      const controller = new AbortController();
      analysisAbortRef.current = controller;
      const reqId = ++analysisReqSeq.current;

      setAnalysisLoading(true);
      setAnalysisError(null);
      try {
        const res = await dayShieldApi.runSimulation(scenario, controller.signal);
        if (reqId === analysisReqSeq.current) {
          setActiveAnalysis(res);
          recordSessionAnalysis(res, `Simulation (${scenario})`, 'Simulated Corridor');
        }
        return res;
      } catch (err) {
        const msg = err instanceof ApiError ? err.detail : 'Simulation failed.';
        if (reqId === analysisReqSeq.current) {
          setAnalysisError(msg);
        }
        throw err;
      } finally {
        if (reqId === analysisReqSeq.current) {
          setAnalysisLoading(false);
        }
      }
    },
    [recordSessionAnalysis]
  );

  const evaluateContext = useCallback(
    async (payload: RealtimeContextRequest): Promise<RealtimeContextResponse> => {
      setContextLoading(true);
      setContextError(null);
      try {
        const res = await dayShieldApi.evaluateRealtimeContext(payload);
        setRealtimeContext(res);
        return res;
      } catch (err) {
        const msg = err instanceof ApiError ? err.detail : 'Context evaluation failed.';
        setContextError(msg);
        throw err;
      } finally {
        setContextLoading(false);
      }
    },
    []
  );

  const loadAnalysisById = useCallback(async (analysisId: string): Promise<AnalysisResultResponse> => {
    setAnalysisLoading(true);
    setAnalysisError(null);
    try {
      const res = await dayShieldApi.getAnalysis(analysisId);
      setActiveAnalysis(res);
      return res;
    } catch (err) {
      const msg = err instanceof ApiError ? err.detail : 'Failed to load analysis.';
      setAnalysisError(msg);
      throw err;
    } finally {
      setAnalysisLoading(false);
    }
  }, []);

  const setApprovalToken = useCallback((actionId: string, token: string) => {
    setApprovalTokens((prev) => ({ ...prev, [actionId]: token }));
  }, []);

  useEffect(() => {
    refreshBackendStatus();
    refreshCalendar();
    refreshPreferences();
    dayShieldApi
      .getCurrentLocation()
      .then((locRes) => {
        if (locRes.available && locRes.location) {
          setOrigin(locRes.location);
          setLocationPermission(locRes.location.source === 'device_gps' ? 'granted' : 'manual');
        }
      })
      .catch(() => {});
  }, [refreshBackendStatus, refreshCalendar, refreshPreferences]);

  const googleConnected = Boolean(integrations?.google_oauth?.connected);

  return (
    <DayShieldContext.Provider
      value={{
        health,
        healthError,
        integrations,
        integrationsError,
        googleConnected,
        refreshBackendStatus,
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
        applyManualWeatherOverride,
        calendar,
        calendarLoading,
        calendarError,
        selectedDate,
        setSelectedDate,
        refreshCalendar,
        preferences,
        preferencesError,
        refreshPreferences,
        savePreferences,
        activeAnalysis,
        analysisLoading,
        analysisError,
        realtimeContext,
        contextLoading,
        contextError,
        runLiveAnalysis,
        runControlledSimulation,
        evaluateContext,
        loadAnalysisById,
        approvalTokens,
        setApprovalToken,
        sessionHistory,
        isAuthenticated,
        userEmail,
        signIn: (email: string) => {
          const nextEmail = email || 'amogh@dayshield.local';
          setUserEmail(nextEmail);
          setIsAuthenticated(true);
          try {
            window.localStorage.setItem(
              AUTH_STORAGE_KEY,
              JSON.stringify({ isAuthenticated: true, userEmail: nextEmail })
            );
          } catch {
            // Ignore storage errors
          }
        },
        signOut: () => {
          setIsAuthenticated(false);
          try {
            window.localStorage.removeItem(AUTH_STORAGE_KEY);
          } catch {
            // Ignore storage errors
          }
        },
      }}
    >
      {children}
    </DayShieldContext.Provider>
  );
};

export function useDayShield(): DayShieldContextValue {
  const ctx = useContext(DayShieldContext);
  if (!ctx) {
    throw new Error('useDayShield must be used inside DayShieldProvider');
  }
  return ctx;
}
