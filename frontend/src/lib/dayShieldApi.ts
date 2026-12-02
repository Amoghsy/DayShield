import { apiRequest, downloadApiFile, getSseUrl } from './apiClient';
import type {
  AgentStatusResponse,
  AnalysisResultResponse,
  AnalysisStartRequest,
  ApproveResponse,
  AuditLogsResponse,
  CalendarTodayResponse,
  ChatMessageRequest,
  ChatMessageResponse,
  Coordinates,
  DetectScenariosRequest,
  DetectScenariosResponse,
  DispatchCommunicationRequest,
  DispatchCommunicationResponse,
  ExecuteApprovedResponse,
  GeocodeResponse,
  GoogleLoginResponse,
  HealthResponse,
  IntegrationsStatusResponse,
  LocationCurrentResponse,
  LocationUpdateResponse,
  ObservabilityEventsResponse,
  ObservabilityMetricsResponse,
  RealtimeContextRequest,
  RealtimeContextResponse,
  RecoveryActionsResponse,
  RejectResponse,
  ScenarioName,
  TranscribeRequest,
  TranscribeResponse,
  UserPreferences,
  WeatherResponse,
} from '../types/api';

export const dayShieldApi = {
  // Health & Integrations
  getHealth: () => apiRequest<HealthResponse>('/health', { timeoutMs: 10000 }),
  getIntegrationsStatus: () =>
    apiRequest<IntegrationsStatusResponse>('/api/integrations/status', { timeoutMs: 10000 }),
  getGoogleLoginUrl: () =>
    apiRequest<GoogleLoginResponse>('/api/integrations/google/login', { timeoutMs: 10000 }),

  // Location
  getCurrentLocation: () =>
    apiRequest<LocationCurrentResponse>('/api/location/current', { timeoutMs: 10000 }),
  geocodeLocation: (query: string) =>
    apiRequest<GeocodeResponse>(
      `/api/location/geocode?query=${encodeURIComponent(query)}`,
      { timeoutMs: 15000 }
    ),
  updateLocation: (coords: Coordinates) =>
    apiRequest<LocationUpdateResponse>('/api/location/update', {
      method: 'POST',
      body: coords,
      timeoutMs: 10000,
    }),

  // Weather
  getCurrentWeather: (latitude: number, longitude: number, useLive = true) =>
    apiRequest<WeatherResponse>(
      `/api/weather/current?latitude=${encodeURIComponent(latitude)}&longitude=${encodeURIComponent(longitude)}&use_live=${useLive}`,
      { timeoutMs: 15000 }
    ),
  setManualWeather: (condition: string) =>
    apiRequest<WeatherResponse>('/api/weather/manual', {
      method: 'POST',
      body: { condition },
      timeoutMs: 10000,
    }),

  // Calendar & .ics downloads
  getCalendarToday: (params?: { scenario?: string; date?: string; days?: number }) => {
    const sp = new URLSearchParams();
    if (params?.scenario) sp.set('scenario', params.scenario);
    if (params?.date) sp.set('date', params.date);
    if (params?.days) sp.set('days', String(params.days));
    const qs = sp.toString();
    return apiRequest<CalendarTodayResponse>(`/api/calendar/today${qs ? `?${qs}` : ''}`, {
      timeoutMs: 15000,
    });
  },
  downloadDemoIcs: () =>
    downloadApiFile('/api/calendar/demo-ics', 'DayShield_Live_Test_Events.ics'),
  downloadOnlineDemoIcs: () =>
    downloadApiFile('/api/calendar/online-demo-ics', 'DayShield_Online_Meeting_Test_Events.ics'),

  // Multi-agent Analysis & Controlled Simulation
  startAnalysis: (payload: AnalysisStartRequest, signal?: AbortSignal) =>
    apiRequest<AnalysisResultResponse>('/api/analysis/start', {
      method: 'POST',
      body: payload,
      signal,
      timeoutMs: 90000,
    }),
  getAnalysis: (analysisId: string, signal?: AbortSignal) =>
    apiRequest<AnalysisResultResponse>(`/api/analysis/${encodeURIComponent(analysisId)}`, {
      signal,
      timeoutMs: 15000,
    }),
  runSimulation: (scenario: ScenarioName, signal?: AbortSignal) =>
    apiRequest<AnalysisResultResponse>('/api/simulation/run', {
      method: 'POST',
      body: { scenario },
      signal,
      timeoutMs: 90000,
    }),

  // Proactive Assistant & Context Engine
  evaluateRealtimeContext: (payload: RealtimeContextRequest, signal?: AbortSignal) =>
    apiRequest<RealtimeContextResponse>('/api/assistant/evaluate', {
      method: 'POST',
      body: payload,
      signal,
      timeoutMs: 30000,
    }),
  detectDynamicScenarios: (payload: DetectScenariosRequest, signal?: AbortSignal) =>
    apiRequest<DetectScenariosResponse>('/api/assistant/detect', {
      method: 'POST',
      body: payload,
      signal,
      timeoutMs: 30000,
    }),
  dispatchCommunication: (payload: DispatchCommunicationRequest) =>
    apiRequest<DispatchCommunicationResponse>('/api/assistant/dispatch', {
      method: 'POST',
      body: payload,
      timeoutMs: 30000,
    }),

  // Agent Status & SSE
  getAgentStatus: (analysisId: string) =>
    apiRequest<AgentStatusResponse>(`/api/agents/status/${encodeURIComponent(analysisId)}`, {
      timeoutMs: 10000,
    }),
  getAgentStreamUrl: (analysisId: string) =>
    getSseUrl(`/api/agents/stream/${encodeURIComponent(analysisId)}`),

  // Recovery Actions, Approvals & Audit
  getRecoveryActions: (analysisId: string) =>
    apiRequest<RecoveryActionsResponse>(`/api/recovery/${encodeURIComponent(analysisId)}`, {
      timeoutMs: 15000,
    }),
  approveAction: (actionId: string, recipient?: string) =>
    apiRequest<ApproveResponse>(`/api/approval/${encodeURIComponent(actionId)}/approve`, {
      method: 'POST',
      body: recipient ? { recipient } : {},
      timeoutMs: 15000,
    }),
  rejectAction: (actionId: string, reason = 'Rejected by user') =>
    apiRequest<RejectResponse>(`/api/approval/${encodeURIComponent(actionId)}/reject`, {
      method: 'POST',
      body: { reason },
      timeoutMs: 15000,
    }),
  executeApprovedAction: (actionId: string, approvalToken: string) =>
    apiRequest<ExecuteApprovedResponse>('/api/actions/execute-approved', {
      method: 'POST',
      body: { action_id: actionId, approval_token: approvalToken },
      timeoutMs: 30000,
    }),
  confirmRescheduleRsvp: (actionId: string, force = false) =>
    apiRequest<{
      ok: boolean;
      rescheduled: boolean;
      execution_status: string;
      message?: string;
      rsvp_check?: Record<string, unknown>;
      result?: Record<string, unknown>;
    }>(`/api/actions/${encodeURIComponent(actionId)}/confirm-rsvp`, {
      method: 'POST',
      body: { force },
      timeoutMs: 30000,
    }),
  getAuditLogs: (analysisId: string) =>
    apiRequest<AuditLogsResponse>(`/api/audit/${encodeURIComponent(analysisId)}`, {
      timeoutMs: 15000,
    }),

  // Preferences
  getPreferences: () => apiRequest<UserPreferences>('/api/preferences', { timeoutMs: 10000 }),
  updatePreferences: (prefs: UserPreferences) =>
    apiRequest<UserPreferences>('/api/preferences', {
      method: 'PUT',
      body: prefs,
      timeoutMs: 15000,
    }),

  // Voice Chatbot
  sendChatMessage: (payload: ChatMessageRequest) =>
    apiRequest<ChatMessageResponse>('/api/chatbot/message', {
      method: 'POST',
      body: payload,
      timeoutMs: 45000,
    }),
  transcribeAudio: (payload: TranscribeRequest) =>
    apiRequest<TranscribeResponse>('/api/chatbot/transcribe', {
      method: 'POST',
      body: payload,
      timeoutMs: 45000,
    }),

  // Observability
  getObservabilityMetrics: (windowSeconds = 60) =>
    apiRequest<ObservabilityMetricsResponse>(
      `/api/observability/metrics?window_seconds=${windowSeconds}`,
      { timeoutMs: 10000 }
    ),
  getObservabilityEvents: (limit = 50) =>
    apiRequest<ObservabilityEventsResponse>(`/api/observability/events?limit=${limit}`, {
      timeoutMs: 10000,
    }),
  getObservabilityStreamUrl: () => getSseUrl('/api/observability/stream'),
};
