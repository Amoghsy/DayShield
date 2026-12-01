export type DataSourceType = 'live' | 'estimated' | 'simulated' | 'sample';

export interface HealthResponse {
  status: string;
  app?: string;
  version?: string;
}

export interface IntegrationsStatusResponse {
  simulation_mode: boolean;
  gemini: {
    configured: boolean;
    model: string;
  };
  osrm: {
    available: boolean;
    mode: string;
    note?: string;
  };
  open_meteo: {
    available: boolean;
    requires_key?: boolean;
  };
  openweathermap?: {
    configured: boolean;
  };
  whatsapp?: {
    test_mode: boolean;
    cloud_api_configured: boolean;
  };
  google_oauth: {
    connected: boolean;
    client_configured?: boolean;
    scopes?: string[];
    [key: string]: unknown;
  };
}

export interface GoogleLoginResponse {
  authorization_url: string;
  state?: string;
}

export interface Coordinates {
  latitude: number;
  longitude: number;
  label?: string;
  source?: 'device_gps' | 'manual' | 'default';
  timestamp?: string | null;
  accuracy_meters?: number | null;
}

export interface StoredLocation extends Coordinates {
  stale?: boolean;
}

export interface LocationCurrentResponse {
  available: boolean;
  location: StoredLocation | null;
  note?: string;
}

export interface LocationUpdateResponse {
  ok: boolean;
  location: StoredLocation;
}

export interface GeocodeResponse {
  ok: boolean;
  latitude: number;
  longitude: number;
  label: string;
}

export interface WeatherResponse {
  ok: boolean;
  provider?: string;
  data_source: 'live' | 'manual' | string;
  fetched_at?: string;
  condition: string;
  temperature_c?: number | null;
  precipitation_mm?: number | null;
  wind_speed_kmh?: number | null;
  visibility_m?: number | null;
  weather_risk?: string;
  weather_evidence?: string;
  summary: string;
  error?: string;
}

export interface CalendarEvent {
  event_id: string;
  title: string;
  description?: string;
  start_time: string;
  end_time: string;
  location?: string;
  attendees?: string[];
  has_external_attendees?: boolean;
  is_online?: boolean;
  can_join_online?: boolean;
  event_category?: string;
}

export interface FreeSlot {
  start_time: string;
  end_time: string;
  duration_minutes: number;
}

export interface CalendarTodayResponse {
  data_source: 'live' | 'sample' | string;
  oauth_connected: boolean;
  date?: string;
  timezone?: string;
  events: CalendarEvent[];
  free_slots: FreeSlot[];
  calendar_error?: string;
}

export type ScenarioName = 'scenario_a' | 'scenario_b' | 'scenario_c' | 'combined';

export interface SimulationConfig {
  enabled: boolean;
  scenario: ScenarioName | 'custom';
  added_delay_minutes: number;
  weather_condition: string;
}

export interface AnalysisStartRequest {
  origin: Coordinates;
  destination: Coordinates;
  required_arrival_time: string;
  departure_time: string;
  simulation: SimulationConfig;
}

export interface CommuteAssessment {
  agent?: string;
  status: 'on_time' | 'at_risk' | 'disrupted';
  estimated_travel_minutes: number;
  baseline_travel_minutes: number;
  delay_minutes: number;
  recommended_route: string;
  alternative_routes: string[];
  weather_context: string;
  data_source: DataSourceType;
  confidence: number;
  reasoning_summary: string;
}

export interface ImpactedEvent {
  event_id: string;
  title: string;
  start_time: string;
  end_time: string;
  location?: string;
  attendees: string[];
  has_external_attendees?: boolean;
  is_online?: boolean;
  can_join_online?: boolean;
  minutes_late: number;
  impact_level?: string;
  event_category?: string;
}

export interface ScheduleAssessment {
  agent?: string;
  impacted_events: ImpactedEvent[];
  free_slots: FreeSlot[];
  data_source: DataSourceType;
  schedule_summary: string;
}

export interface RankedEvent {
  event_id: string;
  title: string;
  priority_score: number;
  priority: 'critical' | 'high' | 'medium' | 'low';
  recommended_handling: 'protect' | 'join_online' | 'reschedule' | 'monitor';
  reason: string;
}

export interface PriorityAssessment {
  agent?: string;
  ranked_events: RankedEvent[];
}

export interface ActionParameters {
  recipient?: string | null;
  subject?: string | null;
  body?: string | null;
  event_id?: string | null;
  route_id?: string | null;
  new_start_time?: string | null;
  new_end_time?: string | null;
  note?: string | null;
  user_supplied_recipient?: boolean;
  [key: string]: unknown;
}

export type ActionType =
  | 'create_email_draft'
  | 'send_email'
  | 'send_whatsapp'
  | 'suggest_online_join'
  | 'reschedule_event'
  | 'switch_route'
  | 'notify_only';

export interface ProposedRecoveryAction {
  action_id: string;
  action_type: ActionType;
  event_id?: string | null;
  description: string;
  reason: string;
  parameters: ActionParameters;
  requires_approval: boolean;
}

export interface RecoveryPlan {
  agent?: string;
  recovery_plan: ProposedRecoveryAction[];
  summary: string;
}

export interface AnalysisResultResponse {
  analysis_id: string;
  status: 'completed' | 'failed';
  simulation_mode: boolean;
  created_at: string;
  commute_assessment: CommuteAssessment | null;
  schedule_assessment: ScheduleAssessment | null;
  priority_assessment: PriorityAssessment | null;
  recovery_plan: RecoveryPlan | null;
  error?: string | null;
}

export interface AgentStatusItem {
  agent: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | string;
}

export interface AgentStatusResponse {
  analysis_id: string;
  overall_status: string;
  simulation_mode: boolean;
  agents: AgentStatusItem[];
}

export interface RecoveryActionRecord {
  id: string;
  action_id: string;
  action_type: ActionType;
  event_id?: string | null;
  description: string;
  reason: string;
  parameters: ActionParameters;
  data_source: DataSourceType;
  validation_status: 'valid' | 'invalid' | string;
  validation_reason: string;
  approval_status: 'pending' | 'approved' | 'rejected' | string;
  execution_status: 'not_executed' | 'executed' | string;
  execution_result?: Record<string, unknown> | null;
  created_at: string;
}

export interface RecoveryActionsResponse {
  analysis_id: string;
  simulation_mode: boolean;
  actions: RecoveryActionRecord[];
}

export interface ApproveResponse {
  action_id: string;
  approval_status: 'approved';
  approval_token: string;
  expires_at: string;
}

export interface RejectResponse {
  action_id: string;
  approval_status: 'rejected';
  reason?: string;
}

export interface ExecuteApprovedResponse {
  action_id: string;
  execution_status: 'executed';
  result: Record<string, unknown>;
}

export interface AuditLogEntry {
  id: string;
  actor: string;
  event_type: string;
  simulation_mode: boolean;
  details: Record<string, unknown>;
  created_at: string;
}

export interface AuditLogsResponse {
  analysis_id: string;
  count: number;
  audit_logs: AuditLogEntry[];
}

export interface SimulationInjection {
  enabled: boolean;
  traffic_delay_minutes?: number;
  weather_condition?: string | null;
  weather_penalty_minutes?: number;
  make_unreachable?: boolean;
}

export interface RealtimeContextRequest {
  date?: string | null;
  origin_latitude?: number | null;
  origin_longitude?: number | null;
  origin_label?: string;
  location_permission_status?: 'granted' | 'denied' | 'manual' | 'unset';
  location_source?: 'device_gps' | 'manual' | 'unset';
  location_timestamp?: string | null;
  destination_latitude?: number | null;
  destination_longitude?: number | null;
  destination_label?: string;
  required_buffer_minutes?: number | null;
  simulation?: SimulationInjection;
}

export interface RealtimeContextResponse {
  mode: 'live' | 'controlled_simulation' | string;
  evaluated_at: string;
  timezone: string;
  date: string;
  origin: Record<string, unknown>;
  destination: Record<string, unknown>;
  next_event: {
    event_id?: string;
    title: string;
    start_time: string;
    start_hhmm: string;
    end_time?: string;
    location?: string;
    is_online?: boolean;
    minutes_until_event: number;
  } | null;
  overlapping_events: Array<{ event_a: string; event_b: string; overlap_minutes: number }>;
  weather: WeatherResponse;
  routing: {
    provider: string;
    mode: string;
    traffic_data_available: boolean;
    alternative_routes: Array<{
      route_id: string;
      duration_minutes: number;
      distance_km: number;
      is_primary?: boolean;
    }>;
  };
  baseline_travel_minutes: number | null;
  current_estimated_travel_minutes: number | null;
  weather_risk: string;
  traffic_delay_minutes: number | null;
  schedule_slack_minutes: number | null;
  predicted_arrival_time: string | null;
  predicted_lateness_minutes: number;
  disruption_severity: 'none' | 'low' | 'medium' | 'high' | 'critical' | string;
  disruption_detected: boolean;
  evidence_sources: Array<{
    source: string;
    mode: string;
    provider?: string;
    timestamp: string;
    detail: string;
  }>;
  limitation_notes: string[];
}

export interface DetectScenariosRequest {
  date?: string | null;
  origin_latitude?: number | null;
  origin_longitude?: number | null;
  weather_override?: string | null;
}

export interface DetectScenariosResponse {
  date: string;
  calendar_source: string;
  events_count: number;
  events: CalendarEvent[];
  weather: WeatherResponse;
  routing: Record<string, unknown>;
  gmail: Record<string, unknown>;
  detected_scenarios: Array<{
    scenario_type: string;
    title: string;
    trigger: string;
    affected_event_ids: string[];
    urgency: string;
    confidence: number;
    data_source: string;
    recommended_next_step: string;
  }>;
  draft_previews: {
    email?: { recipient: string; subject: string; body: string };
    whatsapp?: { recipient: string; message: string; fallback_wa_link: string; sent: boolean };
  };
}

export interface DispatchCommunicationRequest {
  channel: 'gmail_draft' | 'gmail_send' | 'whatsapp_test';
  recipient: string;
  subject?: string;
  body: string;
  approved_by_user: boolean;
}

export interface DispatchCommunicationResponse {
  ok: boolean;
  channel: string;
  result: Record<string, unknown>;
}

export interface ContactInfo {
  name: string;
  email: string;
  phone: string;
  role: string;
}

export interface UserPreferences {
  user_name: string;
  home_label: string;
  home_latitude: number;
  home_longitude: number;
  frequent_destination_label: string;
  frequent_destination_latitude: number;
  frequent_destination_longitude: number;
  transport_mode: 'driving' | 'two_wheeler' | 'transit' | 'walking';
  normal_travel_buffer_minutes: number;
  preferred_departure_time: string;
  important_contacts: ContactInfo[];
}

export interface ChatMessageRequest {
  message: string;
  analysis_id?: string | null;
  date?: string | null;
  approval_tokens?: Record<string, string>;
}

export interface ChatMessageResponse {
  reply: string;
  intent: string;
  data_sources: Record<string, string>;
  issued_tokens: Record<string, string>;
  executed_results: ExecuteApprovedResponse[];
  proposed_actions: Array<{
    id: string;
    action_type: string;
    description: string;
    validation_status: string;
    approval_status: string;
    execution_status: string;
    parameters: ActionParameters;
  }>;
}

export interface TranscribeRequest {
  audio_base64: string;
  mime_type?: string;
}

export interface TranscribeResponse {
  ok: boolean;
  transcript?: string;
  error?: string;
}

export interface ObservabilityMetricsResponse {
  window_seconds: number;
  total_requests: number;
  requests_per_minute: number;
  error_4xx_count: number;
  error_5xx_count: number;
  avg_latency_ms: number;
  p95_latency_ms: number;
  active_sessions: number;
  [key: string]: unknown;
}

export interface ObservabilityEvent {
  id?: string;
  timestamp: string;
  event_type: string;
  actor: string;
  status: string;
  description: string;
  action_id?: string | null;
  simulation_mode?: boolean;
}

export interface ObservabilityEventsResponse {
  count: number;
  events: ObservabilityEvent[];
}
