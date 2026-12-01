export type ScenarioKey = 'A' | 'B' | 'C' | 'CUSTOM';

export interface RouteNode {
  label: string;
  sublabel: string;
  isChokepoint?: boolean;
  statusText?: string;
  originalTime?: string;
}

export interface TimelineEvent {
  id: string;
  timeRange: string;
  statusLabel: string;
  statusTone: 'completed' | 'risk' | 'shielded' | 'locked';
  title: string;
  description: string;
  platformBadge: string;
  priorityTag?: string;
  icon: string;
}

export interface MitigationAction {
  id: string;
  type: 'suggest_online_join' | 'reschedule_event' | 'create_email_draft';
  badgeLabel: string;
  title: string;
  description: string;
  statusLabel: string;
  metaLabel: string;
  beforeSlot?: string;
  afterSlot?: string;
  emailTo?: string;
  emailSubject?: string;
  emailSnippet?: string;
  emailFullBody?: string;
}

export interface AuditEntry {
  timestamp: string;
  title: string;
  detail: string;
  tone: 'tertiary' | 'secondary' | 'primary' | 'neutral';
}

export interface AnalysisScenario {
  id: string;
  key: ScenarioKey;
  code: string;
  title: string;
  shortName: string;
  corridor: string;
  corridorRegion: string;
  weatherBadge: string;
  weatherSummary: string;
  telemetryEngine: string;
  baselineMinutes: number;
  currentEstimateMinutes: number;
  delayMinutes: number;
  bufferDeltaMinutes: number;
  departureTime: string;
  originalEta: string;
  projectedEta: string;
  advisoryHeadline: string;
  advisoryBody: string;
  breachProbability: string;
  averageSpeedKmh: number;
  densityIndex: string;
  nodes: [RouteNode, RouteNode, RouteNode];
  atRiskEvent: {
    title: string;
    timeRange: string;
    location: string;
    deficitLabel: string;
    deadlineTime: string;
    progressPercent: number;
    rootCause: string;
    recommendedHint: string;
  };
  quickActions: Array<{
    icon: string;
    title: string;
    description: string;
    tone: 'primary' | 'tertiary' | 'secondary';
  }>;
  actions: MitigationAction[];
  auditTrail: AuditEntry[];
  timeline: TimelineEvent[];
}

export const SCENARIOS: Record<'A' | 'B' | 'C', AnalysisScenario> = {
  A: {
    id: 'ds-blr-8422',
    key: 'A',
    code: 'SCENARIO A',
    title: 'Monsoon Transit Breach',
    shortName: 'scenario_a',
    corridor: 'Hebbal Flyover → Ecospace Business Park, Bellandur',
    corridorRegion: 'Bengaluru ORR Node Corridor',
    weatherBadge: 'Monsoon Alert • Open-Meteo Synced',
    weatherSummary: 'Rain • 24°C Precipitation 88%',
    telemetryEngine: 'OSRM + Live Sensor Feed',
    baselineMinutes: 42,
    currentEstimateMinutes: 78,
    delayMinutes: 36,
    bufferDeltaMinutes: -18,
    departureTime: '09:00',
    originalEta: '09:42',
    projectedEta: '10:18',
    advisoryHeadline: 'Monsoon waterlogging advisory:',
    advisoryBody:
      'Heavy inundation near Marathahalli junction causing +36 min transit deceleration. Estimated destination arrival postponed from 09:42 to 10:18 IST.',
    breachProbability: '94.2%',
    averageSpeedKmh: 14,
    densityIndex: '88.4 (High Congestion)',
    nodes: [
      { label: 'Hebbal', sublabel: '09:00' },
      { label: 'Marathahalli', sublabel: '+36m Stall', isChokepoint: true },
      { label: 'Ecospace', sublabel: '10:18', originalTime: '09:42' },
    ],
    atRiskEvent: {
      title: 'wHACKiest 2026 Jury Pitch & Product Demo',
      timeRange: '10:00 - 10:45 IST',
      location: 'Room Sigma (Floor 4)',
      deficitLabel: 'CRITICAL DEFICIT: -18 MIN',
      deadlineTime: '10:00',
      progressPercent: 84,
      rootCause:
        'Transit arrival at 10:18 IST results in an unavoidable direct miss of the opening presentation and hardware evaluation demo.',
      recommendedHint: 'Shift slot with Team Synapse (+30 min) or join remotely while in transit.',
    },
    quickActions: [
      {
        icon: 'videocam',
        title: 'Virtual Join Trigger',
        description: 'Auto-connect audio bridge via mobile vehicle link at 09:58 IST.',
        tone: 'primary',
      },
      {
        icon: 'swap_horiz',
        title: 'Slot Swap Protocol',
        description: 'Trade pitch queue with Team Synapse for 10:30 IST (+30m).',
        tone: 'tertiary',
      },
      {
        icon: 'schedule_send',
        title: 'Defer 1:1 Sync',
        description: 'Slide mentor meeting with Sarah to 14:15 IST buffer window.',
        tone: 'secondary',
      },
    ],
    actions: [
      {
        id: 'act-a-1',
        type: 'suggest_online_join',
        badgeLabel: 'suggest_online_join',
        title: 'Provide 1-click Google Meet fallback for Opening Jury Remarks (10:00 - 10:15 IST)',
        description:
          'In-transit audio/video sync allows zero pitch downtime while vehicle transits Bellandur ring road bottleneck. Audio isolation configured automatically.',
        statusLabel: 'Ready for Executive Sign-off',
        metaLabel: 'Target: meet.google.com/ds-whack-pitch',
      },
      {
        id: 'act-a-2',
        type: 'reschedule_event',
        badgeLabel: 'reschedule_event',
        title: 'Shift "1:1 Architecture Review with Lead Mentor" to Afternoon Slot',
        description:
          'Target slot verified conflict-free via Google Calendar API query across both participant calendars. 45m buffer guaranteed prior to 15:15 Demo Day round.',
        statusLabel: 'Validation: PASSED',
        metaLabel: 'Mentor Calendar: ACK-SYN OK',
        beforeSlot: '11:00 - 11:30 IST',
        afterSlot: '14:00 - 14:30 IST',
      },
      {
        id: 'act-a-3',
        type: 'create_email_draft',
        badgeLabel: 'create_email_draft',
        title: 'Prepare Transit Notification Draft to Jury Chairs & Track Mentors',
        description:
          'Draft only — email will NOT be dispatched without review.',
        statusLabel: 'Preview Mail Full Body',
        metaLabel: 'MIME Generated (RFC-2822)',
        emailTo: 'jury-chairs@whackiest2026.org, track-mentor-arch@whackiest.io',
        emailSubject: 'Transit Update: Team NEXUS (wHACKiest Pitch 10:00 IST Hybrid Transition)',
        emailSnippet:
          '"Brief notification of transit hybrid join, zero agenda delay. The team is logged into Google Meet and prepared to pitch as scheduled."',
        emailFullBody:
          'Dear Jury Chairs & Track Mentors,\n\nDue to severe corridor congestion and monsoon waterlogging along Outer Ring Road (+36m transit drift), Team NEXUS will initiate Opening Jury Remarks via Google Meet at 10:00 IST sharp with zero agenda downtime.\n\nOur in-person hardware team is projected to arrive at Room Sigma at 10:18 IST for the live demonstration segment.\n\nBest regards,\nTeam NEXUS (Asia/Kolkata Node)',
      },
    ],
    auditTrail: [
      {
        timestamp: '09:12:04 IST',
        title: 'OSRM Corridor Speed Degradation Detected',
        detail: 'Nagavara interchange crawl speed flagged at 8.4 km/h (Nominal: 44.0 km/h). Incident hash: 0x9f32b.',
        tone: 'tertiary',
      },
      {
        timestamp: '09:12:18 IST',
        title: 'Temporal Constraint Violation Projected',
        detail: 'Opening Jury Remarks (10:00 IST) breached with probability p = 0.942. Recovery pipeline initiated.',
        tone: 'secondary',
      },
      {
        timestamp: '09:12:44 IST',
        title: '3 Mitigation Vectors Synthesized',
        detail: 'Online join fallback constructed, 1:1 Review targeted to 14:00 slot, notification dispatch staged in dry-run mode.',
        tone: 'primary',
      },
      {
        timestamp: '09:13:01 IST',
        title: 'Ephemeral Token Generated',
        detail: 'Volatile token DSP-VAL-7729-AUTH minted for 300 seconds session window.',
        tone: 'neutral',
      },
    ],
    timeline: [
      {
        id: 'ev-a-1',
        timeRange: '09:00 - 09:25 IST',
        statusLabel: 'Completed',
        statusTone: 'completed',
        title: 'Team Daily Standup & Architecture Sync',
        description: 'Virtual async check-in conducted prior to ORR commute embarkation.',
        platformBadge: 'Google Meet',
        icon: 'check',
      },
      {
        id: 'ev-a-2',
        timeRange: '10:00 - 10:45 IST',
        statusLabel: 'At Severe Risk (-18m Buffer)',
        statusTone: 'risk',
        title: 'wHACKiest 2026 Jury Pitch & Live Prototype Demonstration',
        description:
          'Room Sigma • In-Person presentation before 4 enterprise judges. Physical arrival projected for 10:18 IST.',
        platformBadge: 'Mitigate Conflict',
        priorityTag: 'Priority 1 / Jury Evaluation',
        icon: 'priority_high',
      },
      {
        id: 'ev-a-3',
        timeRange: '12:30 - 13:30 IST',
        statusLabel: 'Safe Buffer (72m gap)',
        statusTone: 'shielded',
        title: 'Venture Partner & Sponsor Roundtable',
        description: 'Executive Dining Room 2 • Discussion on edge transit deployment models.',
        platformBadge: 'Status: Shielded',
        icon: 'business',
      },
      {
        id: 'ev-a-4',
        timeRange: '15:00 IST Hard Deadline',
        statusLabel: 'Final Artifact Lock',
        statusTone: 'locked',
        title: 'wHACKiest Repository Code Freeze & Devpost Submission',
        description: 'Platform deployment verification and smart contract hash lock.',
        platformBadge: 'Devpost Portal',
        icon: 'flag',
      },
    ],
  },
  B: {
    id: 'ds-blr-8490',
    key: 'B',
    code: 'SCENARIO B',
    title: 'Flight UA842 De-ice Delay',
    shortName: 'scenario_b',
    corridor: 'Kempegowda Int’l Terminal 2 → Indiranagar Tech Hub',
    corridorRegion: 'Airport Expressway Elevated Corridor',
    weatherBadge: 'Low Visibility Fog • Open-Meteo Synced',
    weatherSummary: 'Mist • 19°C Visibility 1.8 km',
    telemetryEngine: 'Aviation ADS-B + OSRM Feed',
    baselineMinutes: 48,
    currentEstimateMinutes: 93,
    delayMinutes: 45,
    bufferDeltaMinutes: -27,
    departureTime: '08:15',
    originalEta: '09:03',
    projectedEta: '09:48',
    advisoryHeadline: 'Aviation turnaround & expressway mist:',
    advisoryBody:
      'Connecting arrival UA842 slipped +30m plus fog throttling on NH-44 toll plaza (+15m). Arrival shifts from 09:03 to 09:48 IST.',
    breachProbability: '97.1%',
    averageSpeedKmh: 21,
    densityIndex: '74.2 (Elevated Drag)',
    nodes: [
      { label: 'KIAL T2', sublabel: '08:15' },
      { label: 'Yelahanka', sublabel: '+45m Slip', isChokepoint: true },
      { label: 'Indiranagar', sublabel: '09:48', originalTime: '09:03' },
    ],
    atRiskEvent: {
      title: 'In-Person Keynote Architecture Handover',
      timeRange: '09:20 - 10:15 IST',
      location: 'Main Auditorium (Indiranagar)',
      deficitLabel: 'CRITICAL DEFICIT: -27 MIN',
      deadlineTime: '09:20',
      progressPercent: 91,
      rootCause:
        'Projected arrival at 09:48 IST leaves a 28-minute opening gap in the keynote stage handover sequence.',
      recommendedHint: 'Promote co-lead speaker for opening slides and bridge via cab audio.',
    },
    quickActions: [
      {
        icon: 'record_voice_over',
        title: 'Co-Lead Stage Handoff',
        description: 'Delegate first 20m deck intro to co-presenter at 09:20 IST.',
        tone: 'primary',
      },
      {
        icon: 'videocam',
        title: 'Airport Cab Telemetry Link',
        description: 'Enable low-bandwidth HD stream from NH-44 expressway.',
        tone: 'tertiary',
      },
      {
        icon: 'schedule_send',
        title: 'Slide Partner Briefing',
        description: 'Shift post-keynote partner sync from 10:30 to 11:15 IST.',
        tone: 'secondary',
      },
    ],
    actions: [
      {
        id: 'act-b-1',
        type: 'suggest_online_join',
        badgeLabel: 'suggest_online_join',
        title: 'Activate Mobile Keynote Audio Bridge (09:20 - 09:48 IST)',
        description:
          'Connects directly to Auditorium AV console while transit progresses down Bellary Road expressway.',
        statusLabel: 'Ready for Executive Sign-off',
        metaLabel: 'Target: meet.google.com/ds-keynote-av',
      },
      {
        id: 'act-b-2',
        type: 'reschedule_event',
        badgeLabel: 'reschedule_event',
        title: 'Move "Partner Briefing & SLA Signoff" to 11:15 IST Window',
        description:
          'Verified zero overlap across all 4 calendar attendees with 30m decompression buffer after keynote.',
        statusLabel: 'Validation: PASSED',
        metaLabel: 'Partner Calendar: ACK-SYN OK',
        beforeSlot: '10:30 - 11:00 IST',
        afterSlot: '11:15 - 11:45 IST',
      },
      {
        id: 'act-b-3',
        type: 'create_email_draft',
        badgeLabel: 'create_email_draft',
        title: 'Draft Stage Manager & Co-Presenter Handover Brief',
        description: 'Draft only — email will NOT be dispatched without review.',
        statusLabel: 'Preview Mail Full Body',
        metaLabel: 'MIME Generated (RFC-2822)',
        emailTo: 'stage-ops@dayshield.io, colead@nexus.ai',
        emailSubject: 'Flight UA842 Shift: Opening Keynote Handoff Protocol (09:20 IST)',
        emailSnippet:
          '"Expressway arrival adjusted to 09:48 IST. Co-lead takes slides 1-6 while I join live on audio bridge."',
        emailFullBody:
          'Hi Stage Ops & Co-Lead,\n\nFlight UA842 arrival and NH-44 mist pushed arrival to 09:48 IST (+45m total variance). Please trigger the co-presenter opening deck at 09:20 IST; I will join live on the AV bridge and step onto the stage at 09:50 IST.\n\nBest,\nTeam NEXUS',
      },
    ],
    auditTrail: [
      {
        timestamp: '08:16:10 IST',
        title: 'ADS-B Arrival Shift Ingested',
        detail: 'Flight UA842 touchdown revised +30m; airport taxi queue telemetry added +15m.',
        tone: 'tertiary',
      },
      {
        timestamp: '08:16:29 IST',
        title: 'Keynote Breach Flagged',
        detail: 'Main Auditorium handover (09:20 IST) deficit calculated at -27m.',
        tone: 'secondary',
      },
      {
        timestamp: '08:16:50 IST',
        title: 'Recovery Blueprint Validated',
        detail: 'Co-lead handoff + Partner Briefing slide passed all 3 safety axioms.',
        tone: 'primary',
      },
    ],
    timeline: [
      {
        id: 'ev-b-1',
        timeRange: '08:15 - 08:40 IST',
        statusLabel: 'Completed',
        statusTone: 'completed',
        title: 'Baggage Fast-Track & Cab Dispatch',
        description: 'Terminal 2 priority pickup verified via telemetry beacon.',
        platformBadge: 'Airport Express',
        icon: 'check',
      },
      {
        id: 'ev-b-2',
        timeRange: '09:20 - 10:15 IST',
        statusLabel: 'At Severe Risk (-27m Buffer)',
        statusTone: 'risk',
        title: 'In-Person Keynote Architecture Handover',
        description: 'Main Auditorium • Projected arrival at 09:48 IST due to UA842 + NH-44 fog.',
        platformBadge: 'Mitigate Conflict',
        priorityTag: 'Priority 1 / Keynote Stage',
        icon: 'priority_high',
      },
      {
        id: 'ev-b-3',
        timeRange: '11:15 - 11:45 IST',
        statusLabel: 'Safe Buffer (45m gap)',
        statusTone: 'shielded',
        title: 'Partner Briefing & SLA Signoff',
        description: 'Rescheduled window preserves full decompression margin.',
        platformBadge: 'Status: Shielded',
        icon: 'business',
      },
    ],
  },
  C: {
    id: 'ds-blr-8514',
    key: 'C',
    code: 'SCENARIO C',
    title: 'Metro Purple Line Signal Fault',
    shortName: 'scenario_c',
    corridor: 'Whitefield (Kadugodi) → MG Road Central Station',
    corridorRegion: 'Namma Metro Purple Line + Feeder',
    weatherBadge: 'Clear Skies • Open-Meteo Synced',
    weatherSummary: 'Clear • 27°C Wind 11 km/h',
    telemetryEngine: 'GTFS-RT + Cab Feeder Routing',
    baselineMinutes: 34,
    currentEstimateMinutes: 59,
    delayMinutes: 25,
    bufferDeltaMinutes: -11,
    departureTime: '09:10',
    originalEta: '09:44',
    projectedEta: '10:09',
    advisoryHeadline: 'Traction & signaling fault at Baiyappanahalli:',
    advisoryBody:
      'Purple Line headway slowed to 18-min intervals. Switching to cab feeder via Old Airport Road limits delay to +25m (ETA 10:09 IST).',
    breachProbability: '86.5%',
    averageSpeedKmh: 19,
    densityIndex: '79.1 (Moderate-High)',
    nodes: [
      { label: 'Whitefield', sublabel: '09:10' },
      { label: 'Baiyappanahalli', sublabel: '+25m Fault', isChokepoint: true },
      { label: 'MG Road', sublabel: '10:09', originalTime: '09:44' },
    ],
    atRiskEvent: {
      title: 'Enterprise Security Review & Token Audit',
      timeRange: '09:58 - 10:45 IST',
      location: 'MG Road Tower B, Suite 702',
      deficitLabel: 'WARNING DEFICIT: -11 MIN',
      deadlineTime: '09:58',
      progressPercent: 72,
      rootCause:
        'Arrival at 10:09 IST misses the first 11 minutes of the security architecture verification check-in.',
      recommendedHint: 'Auto-reroute to cab feeder at Indiranagar and push start by 15 min.',
    },
    quickActions: [
      {
        icon: 'local_taxi',
        title: 'Multi-Modal Cab Feeder',
        description: 'Exit at Indiranagar station for 11m road bypass to Tower B.',
        tone: 'primary',
      },
      {
        icon: 'videocam',
        title: 'Pre-Brief Meet Link',
        description: 'Open security checklist remotely at 09:58 IST while en route.',
        tone: 'tertiary',
      },
      {
        icon: 'schedule_send',
        title: 'Buffer +15m Shift',
        description: 'Slide security review start to 10:15 IST with zero downstream collision.',
        tone: 'secondary',
      },
    ],
    actions: [
      {
        id: 'act-c-1',
        type: 'suggest_online_join',
        badgeLabel: 'suggest_online_join',
        title: 'Launch Mobile Check-in Bridge for Opening Audit Checklist (09:58 IST)',
        description:
          'Allows credential verification to start on time while cab feeder completes final 3.2 km leg.',
        statusLabel: 'Ready for Executive Sign-off',
        metaLabel: 'Target: meet.google.com/ds-sec-audit',
      },
      {
        id: 'act-c-2',
        type: 'reschedule_event',
        badgeLabel: 'reschedule_event',
        title: 'Shift "Security Review & Token Audit" by +17m',
        description: 'Clean conflict-free shift preserving lunch block and afternoon sprint.',
        statusLabel: 'Validation: PASSED',
        metaLabel: 'SecOps Calendar: ACK-SYN OK',
        beforeSlot: '09:58 - 10:45 IST',
        afterSlot: '10:15 - 11:00 IST',
      },
      {
        id: 'act-c-3',
        type: 'create_email_draft',
        badgeLabel: 'create_email_draft',
        title: 'Draft SecOps Lead Transit Advisory Note',
        description: 'Draft only — email will NOT be dispatched without review.',
        statusLabel: 'Preview Mail Full Body',
        metaLabel: 'MIME Generated (RFC-2822)',
        emailTo: 'secops-audit@enterprise.io',
        emailSubject: 'Transit Update: Metro Purple Line Fault (+15m Start Shift)',
        emailSnippet:
          '"Switching to cab feeder after Baiyappanahalli signal delay. ETA 10:09 IST; proposing 10:15 IST room start."',
        emailFullBody:
          'Hi SecOps Team,\n\nNamma Metro Purple Line is experiencing a signaling fault near Baiyappanahalli. I have shifted to a road feeder cab with ETA 10:09 IST and proposed moving our Suite 702 start to 10:15 IST.\n\nBest,\nTeam NEXUS',
      },
    ],
    auditTrail: [
      {
        timestamp: '09:14:02 IST',
        title: 'GTFS-RT Headway Anomaly Flagged',
        detail: 'Baiyappanahalli traction alert added +25m expected corridor delay.',
        tone: 'tertiary',
      },
      {
        timestamp: '09:14:21 IST',
        title: 'Suite 702 Arrival Drift (-11m)',
        detail: 'Enterprise Security Review flagged as medium-high risk.',
        tone: 'secondary',
      },
      {
        timestamp: '09:14:38 IST',
        title: 'Multi-Modal Bypass Synthesized',
        detail: 'Cab feeder + 10:15 IST slot shift validated with 0 conflicts.',
        tone: 'primary',
      },
    ],
    timeline: [
      {
        id: 'ev-c-1',
        timeRange: '09:10 - 09:30 IST',
        statusLabel: 'Completed',
        statusTone: 'completed',
        title: 'Morning Transit Telemetry Lock',
        description: 'Purple Line boarding verified at Kadugodi terminal.',
        platformBadge: 'Namma Metro',
        icon: 'check',
      },
      {
        id: 'ev-c-2',
        timeRange: '09:58 - 10:45 IST',
        statusLabel: 'At Risk (-11m Buffer)',
        statusTone: 'risk',
        title: 'Enterprise Security Review & Token Audit',
        description: 'MG Road Tower B • Projected arrival 10:09 IST unless shifted.',
        platformBadge: 'Mitigate Conflict',
        priorityTag: 'Priority 1 / SecOps Audit',
        icon: 'priority_high',
      },
      {
        id: 'ev-c-3',
        timeRange: '13:00 - 14:00 IST',
        statusLabel: 'Safe Buffer (120m gap)',
        statusTone: 'shielded',
        title: 'Platform Engineering Sync',
        description: 'Fully protected from morning rail variance.',
        platformBadge: 'Status: Shielded',
        icon: 'business',
      },
    ],
  },
};

export interface HistoryRecord {
  id: string;
  timestamp: string;
  scenarioCode: string;
  origin: string;
  destination: string;
  delayMinutes: number;
  dataSource: string;
  status: string;
  outcome: string;
  isLiveSession?: boolean;
}

export const PREVIEW_HISTORY_RECORDS: HistoryRecord[] = [
  {
    id: 'ds-blr-8422',
    timestamp: '2026-05-14 08:42 IST',
    scenarioCode: 'scenario_a',
    origin: 'Hebbal',
    destination: 'Bellandur',
    delayMinutes: 36,
    dataSource: 'OSRM + Open-Meteo',
    status: 'Completed',
    outcome: 'Approved / Executed',
  },
  {
    id: 'ds-blr-8490',
    timestamp: '2026-05-13 18:15 IST',
    scenarioCode: 'scenario_b',
    origin: 'Whitefield',
    destination: 'Indiranagar',
    delayMinutes: 22,
    dataSource: 'OSRM + Open-Meteo',
    status: 'Completed',
    outcome: 'Approved / Executed',
  },
  {
    id: 'ds-blr-8514',
    timestamp: '2026-05-12 09:05 IST',
    scenarioCode: 'scenario_c',
    origin: 'Electronic City',
    destination: 'Koramangala',
    delayMinutes: 48,
    dataSource: 'OSRM + Open-Meteo',
    status: 'Completed',
    outcome: 'Approved / Executed',
  },
];
