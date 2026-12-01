import React, { useEffect, useState } from 'react';
import { AIAgentAvatar } from './AIAgentAvatar';

interface AgentWorkflowModalProps {
  isOpen: boolean;
  modeLabel?: string;
}

const AGENT_STAGES = [
  {
    id: 'commute_agent',
    name: 'Commute Agent',
    icon: 'directions_car',
    detail: 'Querying OSRM route geometry & Open-Meteo weather telemetry...',
  },
  {
    id: 'schedule_agent',
    name: 'Schedule Agent',
    icon: 'calendar_month',
    detail: 'Scanning Google Calendar events, attendees & free time slots...',
  },
  {
    id: 'priority_agent',
    name: 'Priority Agent',
    icon: 'low_priority',
    detail: 'Computing deterministic 0–100 priority scores & handling rules...',
  },
  {
    id: 'recovery_agent',
    name: 'Recovery Agent',
    icon: 'shield_with_heart',
    detail: 'Synthesizing approval-gated email, WhatsApp & reschedule actions...',
  },
];

export const AgentWorkflowModal: React.FC<AgentWorkflowModalProps> = ({
  isOpen,
  modeLabel = 'ADK Multi-Agent Workflow',
}) => {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!isOpen) {
      setActiveIndex(0);
      return;
    }
    setActiveIndex(0);
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev < AGENT_STAGES.length - 1 ? prev + 1 : prev));
    }, 1800);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[70] bg-surface/80 backdrop-blur-md flex items-center justify-center p-space-md">
      <div className="w-full max-w-2xl bg-surface-container border border-primary/35 rounded-2xl shadow-[0_0_60px_rgba(160,120,255,0.28)] p-space-xl flex flex-col gap-space-lg">
        {/* Header with Agentic Avatar */}
        <div className="flex items-center gap-space-md">
          <div className="w-16 h-16 rounded-full bg-surface-container-high border border-primary/40 flex items-center justify-center shrink-0 shadow-[0_0_24px_rgba(160,120,255,0.4)]">
            <AIAgentAvatar sizeClass="w-14 h-14" />
          </div>
          <div>
            <span className="font-label-mono-sm text-label-mono-sm text-tertiary uppercase tracking-widest">
              {modeLabel}
            </span>
            <h2 className="font-headline-md text-headline-md text-on-surface mt-0.5">
              4 Agents Processing Sequentially
            </h2>
            <p className="text-body-sm text-on-surface-variant">
              Waiting for FastAPI + Google ADK workflow response...
            </p>
          </div>
        </div>

        {/* Sequential 4-Agent Pipeline */}
        <div className="flex flex-col gap-space-sm">
          {AGENT_STAGES.map((stage, idx) => {
            const isDone = idx < activeIndex;
            const isActive = idx === activeIndex;
            return (
              <div
                key={stage.id}
                className={`p-space-md rounded-xl border transition-all duration-300 flex items-center justify-between gap-space-md ${
                  isActive
                    ? 'bg-primary/15 border-primary/60 shadow-[0_0_20px_rgba(160,120,255,0.2)]'
                    : isDone
                      ? 'bg-tertiary/10 border-tertiary/40'
                      : 'bg-surface-container-low border-outline-variant/20 opacity-60'
                }`}
              >
                <div className="flex items-center gap-space-md min-w-0">
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                      isActive
                        ? 'bg-primary text-on-primary animate-pulse'
                        : isDone
                          ? 'bg-tertiary text-on-tertiary'
                          : 'bg-surface-container-high text-on-surface-variant'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[22px]">{stage.icon}</span>
                  </div>
                  <div className="min-w-0">
                    <div className="font-headline-sm text-headline-sm text-on-surface flex items-center gap-2">
                      <span>
                        0{idx + 1}. {stage.name}
                      </span>
                      {isActive && (
                        <span className="w-2 h-2 rounded-full bg-primary animate-ping" />
                      )}
                    </div>
                    <div className="text-body-sm text-on-surface-variant truncate">
                      {stage.detail}
                    </div>
                  </div>
                </div>

                <span
                  className={`px-space-sm py-0.5 rounded-full font-label-mono-sm text-label-mono-sm uppercase shrink-0 ${
                    isActive
                      ? 'bg-primary/25 text-primary'
                      : isDone
                        ? 'bg-tertiary/25 text-tertiary'
                        : 'bg-surface-container-high text-on-surface-variant'
                  }`}
                >
                  {isDone ? 'Completed' : isActive ? 'Running...' : 'Queued'}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
