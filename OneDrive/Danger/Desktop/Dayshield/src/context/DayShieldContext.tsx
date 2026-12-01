import React, { createContext, useContext, useState } from 'react';
import {
  AnalysisScenario,
  HistoryRecord,
  PREVIEW_HISTORY_RECORDS,
  SCENARIOS,
} from '../data/scenarios';

interface CustomAnalysisInput {
  origin: string;
  destination: string;
  departureTime: string;
  deadlineTime: string;
  delayMinutes: number;
}

interface DayShieldContextValue {
  activeScenarioKey: 'A' | 'B' | 'C';
  setActiveScenarioKey: (key: 'A' | 'B' | 'C') => void;
  activeScenario: AnalysisScenario;
  analysesById: Record<string, AnalysisScenario>;
  getAnalysisById: (id?: string) => AnalysisScenario;
  runCustomAnalysis: (input: CustomAnalysisInput) => AnalysisScenario;
  executedIds: Record<string, { txHash: string; executedAt: string }>;
  rejectedIds: Record<string, boolean>;
  markExecuted: (id: string) => string;
  markRejected: (id: string) => void;
  googleConnected: boolean;
  toggleGoogleConnected: () => void;
  historyRecords: HistoryRecord[];
  isAuthenticated: boolean;
  userEmail: string;
  signIn: (email: string) => void;
  signOut: () => void;
}

const DayShieldContext = createContext<DayShieldContextValue | null>(null);

function addMinutesToHHMM(hhmm: string, deltaMinutes: number): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = parseInt(hStr || '9', 10);
  const m = parseInt(mStr || '0', 10);
  const total = ((h * 60 + m + deltaMinutes) % 1440 + 1440) % 1440;
  const outH = String(Math.floor(total / 60)).padStart(2, '0');
  const outM = String(total % 60).padStart(2, '0');
  return `${outH}:${outM}`;
}

function diffHHMM(a: string, b: string): number {
  const [ah, am] = a.split(':').map((n) => parseInt(n || '0', 10));
  const [bh, bm] = b.split(':').map((n) => parseInt(n || '0', 10));
  return bh * 60 + bm - (ah * 60 + am);
}

export const DayShieldProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeScenarioKey, setActiveScenarioKey] = useState<'A' | 'B' | 'C'>('A');
  const [customAnalyses, setCustomAnalyses] = useState<Record<string, AnalysisScenario>>({});
  const [executedIds, setExecutedIds] = useState<Record<string, { txHash: string; executedAt: string }>>({});
  const [rejectedIds, setRejectedIds] = useState<Record<string, boolean>>({});
  const [googleConnected, setGoogleConnected] = useState<boolean>(true);
  const [historyRecords, setHistoryRecords] = useState<HistoryRecord[]>(PREVIEW_HISTORY_RECORDS);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(true);
  const [userEmail, setUserEmail] = useState<string>('alex.mercer@nexus.ai');

  const analysesById: Record<string, AnalysisScenario> = {
    [SCENARIOS.A.id]: SCENARIOS.A,
    [SCENARIOS.B.id]: SCENARIOS.B,
    [SCENARIOS.C.id]: SCENARIOS.C,
    scenario_a: SCENARIOS.A,
    scenario_b: SCENARIOS.B,
    scenario_c: SCENARIOS.C,
    'ds-2026-blr': SCENARIOS.A,
    ...customAnalyses,
  };

  const activeScenario = SCENARIOS[activeScenarioKey];

  const getAnalysisById = (id?: string): AnalysisScenario => {
    if (!id) return activeScenario;
    return analysesById[id] || activeScenario;
  };

  const runCustomAnalysis = (input: CustomAnalysisInput): AnalysisScenario => {
    const baselineMinutes = 42;
    const totalMinutes = baselineMinutes + input.delayMinutes;
    const originalEta = addMinutesToHHMM(input.departureTime, baselineMinutes);
    const projectedEta = addMinutesToHHMM(input.departureTime, totalMinutes);
    const bufferDeltaMinutes = diffHHMM(projectedEta, input.deadlineTime);
    const shortOrigin = input.origin.split(',')[0].trim() || 'Origin';
    const shortDest = input.destination.split(',')[0].trim() || 'Destination';
    const newId = `ds-sim-${Math.floor(1000 + Math.random() * 9000)}-blr`;
    const isSevere = input.delayMinutes >= 30;
    const breachPct = Math.min(99.4, Math.max(12.5, 42 + input.delayMinutes * 0.95)).toFixed(1);

    const newScenario: AnalysisScenario = {
      ...SCENARIOS.A,
      id: newId,
      key: 'CUSTOM',
      code: 'CUSTOM SIM',
      title: `Custom Corridor Analysis (${shortOrigin} → ${shortDest})`,
      shortName: newId,
      corridor: `${input.origin} → ${input.destination}`,
      corridorRegion: 'Deterministic Custom Corridor',
      baselineMinutes,
      currentEstimateMinutes: totalMinutes,
      delayMinutes: input.delayMinutes,
      bufferDeltaMinutes,
      departureTime: input.departureTime,
      originalEta,
      projectedEta,
      advisoryHeadline: isSevere
        ? 'Synthetic corridor bottleneck modeled:'
        : 'Nominal corridor variance modeled:',
      advisoryBody: `Deterministic routing calculated +${input.delayMinutes}m delay along ${shortOrigin} → ${shortDest}. Arrival shifted from ${originalEta} to ${projectedEta} IST.`,
      breachProbability: `${breachPct}%`,
      averageSpeedKmh: Math.max(8, Math.round(42 - input.delayMinutes * 0.35)),
      nodes: [
        { label: shortOrigin.slice(0, 14), sublabel: input.departureTime },
        {
          label: 'ORR Chokepoint',
          sublabel: `+${input.delayMinutes}m Slip`,
          isChokepoint: input.delayMinutes > 15,
        },
        { label: shortDest.slice(0, 14), sublabel: projectedEta, originalTime: originalEta },
      ],
      atRiskEvent: {
        ...SCENARIOS.A.atRiskEvent,
        title: 'Product Strategy Review & Stakeholder Sync',
        timeRange: `${input.deadlineTime} - ${addMinutesToHHMM(input.deadlineTime, 45)} IST`,
        deadlineTime: input.deadlineTime,
        deficitLabel:
          bufferDeltaMinutes < 0
            ? `CRITICAL DEFICIT: ${bufferDeltaMinutes} MIN`
            : `BUFFER INTACT: +${bufferDeltaMinutes} MIN`,
        progressPercent: Math.min(96, Math.max(20, 40 + Math.round(input.delayMinutes * 0.6))),
        rootCause:
          bufferDeltaMinutes < 0
            ? `Projected arrival at ${projectedEta} IST breaches your ${input.deadlineTime} IST arrival gate by ${Math.abs(bufferDeltaMinutes)} minutes.`
            : `Arrival at ${projectedEta} IST stays within your ${input.deadlineTime} IST arrival gate with +${bufferDeltaMinutes}m buffer.`,
      },
      auditTrail: [
        {
          timestamp: 'Just now',
          title: 'Deterministic OSRM Simulation Executed',
          detail: `Baseline ${baselineMinutes}m + injected ${input.delayMinutes}m delay = ${totalMinutes}m total traversal.`,
          tone: 'tertiary',
        },
        {
          timestamp: 'Just now',
          title: 'Calendar Gate Evaluated',
          detail: `Arrival ETA ${projectedEta} IST compared against ${input.deadlineTime} IST target gate.`,
          tone: 'secondary',
        },
        {
          timestamp: 'Just now',
          title: 'Ephemeral Token Minted',
          detail: `Session token DSP-VAL-${newId.slice(-4).toUpperCase()}-AUTH staged in memory.`,
          tone: 'primary',
        },
      ],
    };

    setCustomAnalyses((prev) => ({ ...prev, [newId]: newScenario }));
    setHistoryRecords((prev) => [
      {
        id: newId,
        timestamp: 'Just now (Live Session)',
        scenarioCode: 'custom_sim',
        origin: shortOrigin,
        destination: shortDest,
        delayMinutes: input.delayMinutes,
        dataSource: 'OSRM + Open-Meteo',
        status: 'Completed',
        outcome: 'Awaiting Sign-off',
        isLiveSession: true,
      },
      ...prev,
    ]);

    return newScenario;
  };

  const markExecuted = (id: string) => {
    const txHash = `0x${Math.random().toString(16).slice(2, 6)}...${Math.random().toString(16).slice(2, 6)}`;
    const executedAt = 'Asia/Kolkata Node 09:14:22 IST';
    setExecutedIds((prev) => ({ ...prev, [id]: { txHash, executedAt } }));
    setRejectedIds((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setHistoryRecords((prev) =>
      prev.map((row) => (row.id === id ? { ...row, outcome: 'Approved / Executed' } : row))
    );
    return txHash;
  };

  const markRejected = (id: string) => {
    setRejectedIds((prev) => ({ ...prev, [id]: true }));
    setHistoryRecords((prev) =>
      prev.map((row) => (row.id === id ? { ...row, outcome: 'Overridden / Rejected' } : row))
    );
  };

  const toggleGoogleConnected = () => setGoogleConnected((v) => !v);

  const signIn = (email: string) => {
    setUserEmail(email || 'alex.mercer@nexus.ai');
    setIsAuthenticated(true);
  };

  const signOut = () => {
    setIsAuthenticated(false);
  };

  return (
    <DayShieldContext.Provider
      value={{
        activeScenarioKey,
        setActiveScenarioKey,
        activeScenario,
        analysesById,
        getAnalysisById,
        runCustomAnalysis,
        executedIds,
        rejectedIds,
        markExecuted,
        markRejected,
        googleConnected,
        toggleGoogleConnected,
        historyRecords,
        isAuthenticated,
        userEmail,
        signIn,
        signOut,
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
