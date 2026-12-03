import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useDayShield } from '../context/DayShieldContext';
import { ApiError } from '../lib/apiClient';
import { dayShieldApi } from '../lib/dayShieldApi';
import type {
  AgentStatusItem,
  AnalysisResultResponse,
  AuditLogEntry,
  RecoveryActionRecord,
} from '../types/api';

type TabKey = 'overview' | 'recovery' | 'audit';

export const AnalysisDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const {
    activeAnalysis,
    loadAnalysisById,
    approvalTokens,
    setApprovalToken,
  } = useDayShield();

  const [analysis, setAnalysis] = useState<AnalysisResultResponse | null>(
    activeAnalysis?.analysis_id === id ? activeAnalysis : null
  );
  const [agents, setAgents] = useState<AgentStatusItem[]>([]);
  const [actions, setActions] = useState<RecoveryActionRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [recipientInputs, setRecipientInputs] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState<TabKey>('recovery');
  const [loading, setLoading] = useState(true);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const refreshDetails = useCallback(async (analysisId: string) => {
    const [recRes, auditRes, statusRes] = await Promise.all([
      dayShieldApi.getRecoveryActions(analysisId),
      dayShieldApi.getAuditLogs(analysisId),
      dayShieldApi.getAgentStatus(analysisId),
    ]);
    setActions(recRes.actions || []);
    setAuditLogs(auditRes.audit_logs || []);
    setAgents(statusRes.agents || []);
  }, []);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      setError('No analysis ID provided.');
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    Promise.all([loadAnalysisById(id), refreshDetails(id)])
      .then(([loaded]) => {
        if (!cancelled) {
          setAnalysis(loaded);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof ApiError ? err.detail : 'Failed to load analysis details.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    let es: EventSource | null = null;
    let pollTimer: number | null = null;

    const startPolling = () => {
      if (pollTimer !== null) return;
      pollTimer = window.setInterval(() => {
        dayShieldApi
          .getAgentStatus(id)
          .then((s) => {
            if (!cancelled) setAgents(s.agents || []);
            if (s.overall_status === 'completed' || s.overall_status === 'failed') {
              if (pollTimer !== null) {
                window.clearInterval(pollTimer);
                pollTimer = null;
              }
            }
          })
          .catch(() => {});
      }, 4000);
    };

    try {
      es = new EventSource(dayShieldApi.getAgentStreamUrl(id));
      es.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(ev.data);
          if (Array.isArray(parsed.agents)) {
            setAgents(parsed.agents);
          }
          if (parsed.overall_status === 'completed' || parsed.overall_status === 'failed') {
            es?.close();
          }
        } catch {
          // Ignore malformed SSE frame
        }
      };
      es.onerror = () => {
        es?.close();
        startPolling();
      };
    } catch {
      startPolling();
    }

    return () => {
      cancelled = true;
      es?.close();
      if (pollTimer !== null) window.clearInterval(pollTimer);
    };
  }, [id, loadAnalysisById, refreshDetails]);

  const handleApprove = async (action: RecoveryActionRecord) => {
    if (!id) return;
    setBusyActionId(action.id);
    setActionFeedback(null);
    setError(null);
    try {
      const rawRec = String(action.parameters?.recipient || '');
      const fallbackRec =
        action.action_type !== 'send_whatsapp' && (!rawRec || rawRec === 'client@example.com')
          ? 'catmog98931@gmail.com'
          : undefined;
      const recOverride =
        recipientInputs[action.id]?.trim() ||
        (action.action_type === 'reschedule_event'
          ? rawRec || 'catmog98931@gmail.com, amganti23@gmail.com'
          : action.validation_status !== 'valid'
            ? fallbackRec
            : undefined);
      const resp = await dayShieldApi.approveAction(action.id, recOverride);
      setApprovalToken(action.id, resp.approval_token);
      setActionFeedback(`Approved ${action.action_type} (token expires ${resp.expires_at}).`);
      await refreshDetails(id);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Approval failed.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleReject = async (action: RecoveryActionRecord) => {
    if (!id) return;
    setBusyActionId(action.id);
    setActionFeedback(null);
    setError(null);
    try {
      await dayShieldApi.rejectAction(action.id, 'Rejected by user');
      setActionFeedback(`Rejected ${action.action_type}.`);
      await refreshDetails(id);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Rejection failed.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleExecute = async (action: RecoveryActionRecord) => {
    if (!id) return;
    const token = approvalTokens[action.id];
    if (!token) {
      setError('Approval token missing. Approve the action first in this session.');
      return;
    }
    setBusyActionId(action.id);
    setActionFeedback(null);
    setError(null);
    try {
      const resp = await dayShieldApi.executeApprovedAction(action.id, token);
      const statusLabel = String(resp.result?.status || resp.execution_status);
      setActionFeedback(`Executed ${action.action_type}: ${statusLabel}`);
      await refreshDetails(id);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Execution failed.');
    } finally {
      setBusyActionId(null);
    }
  };

  const handleConfirmRsvp = async (action: RecoveryActionRecord, force = false) => {
    if (!id) return;
    setBusyActionId(action.id);
    setActionFeedback(null);
    setError(null);
    try {
      const resp = await dayShieldApi.confirmRescheduleRsvp(action.id, force);
      if (resp.rescheduled) {
        setActionFeedback(
          force
            ? 'Confirmed & rescheduled on Google Calendar.'
            : 'Attendees agreed! Meeting rescheduled on Google Calendar.',
        );
      } else {
        setActionFeedback(resp.message || 'No attendee RSVP confirmation received yet.');
      }
      await refreshDetails(id);
    } catch (err) {
      setError(err instanceof ApiError ? err.detail : 'Failed to check RSVP.');
    } finally {
      setBusyActionId(null);
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-margin-mobile lg:px-margin py-space-xl text-on-surface-variant">
        Loading analysis {id} from FastAPI backend...
      </div>
    );
  }

  const commute = analysis?.commute_assessment;
  const schedule = analysis?.schedule_assessment;
  const priority = analysis?.priority_assessment;
  const plan = analysis?.recovery_plan;

  return (
    <div className="flex flex-col w-full px-margin-mobile lg:px-margin py-space-xl max-w-7xl mx-auto gap-space-xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-space-md">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-space-sm font-label-mono-sm text-label-mono-sm text-on-surface-variant">
            <Link to="/history" className="hover:text-primary">
              HISTORY
            </Link>
            <span>/</span>
            <span className="text-tertiary">{id}</span>
          </div>
          <h1 className="font-headline-lg text-headline-lg font-semibold text-on-surface">
            Analysis Pipeline &amp; Approval Gate
          </h1>
        </div>

        <div className="flex items-center gap-space-sm flex-wrap">
          <span
            className={`px-3 py-1 rounded-full font-label-mono-sm text-label-mono-sm uppercase ${
              analysis?.simulation_mode
                ? 'bg-secondary/20 text-secondary'
                : 'bg-tertiary/20 text-tertiary'
            }`}
          >
            {analysis?.simulation_mode ? 'SIMULATION MODE' : 'LIVE MODE'}
          </span>
          <span className="px-3 py-1 rounded-full bg-surface-container-high font-label-mono-sm text-label-mono-sm text-on-surface">
            Status: {analysis?.status || 'unknown'}
          </span>
          {id && (
            <button
              type="button"
              onClick={() => refreshDetails(id)}
              className="px-3 py-1 rounded-lg bg-surface-container-high hover:bg-surface-bright font-label-mono-sm text-label-mono-sm text-on-surface"
            >
              Refresh
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-space-md rounded-xl bg-error-container/25 border border-error/40 text-error text-body-sm">
          {error}
        </div>
      )}
      {actionFeedback && (
        <div className="p-space-md rounded-xl bg-tertiary/15 border border-tertiary/40 text-tertiary text-body-sm">
          {actionFeedback}
        </div>
      )}

      {/* Agent Pipeline Status */}
      <section className="bg-surface-container p-space-lg rounded-xl shadow-md">
        <h2 className="font-headline-sm text-headline-sm text-on-surface mb-space-md">
          Agent Execution Pipeline
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-space-sm">
          {agents.map((ag) => {
            const iconMap: Record<string, string> = {
              commute_agent: 'directions_car',
              schedule_agent: 'calendar_month',
              impact_merge: 'hub',
              priority_agent: 'low_priority',
              recovery_agent: 'shield_with_heart',
            };
            const icon = iconMap[ag.agent] || 'smart_toy';
            return (
              <div
                key={ag.agent}
                className="p-space-md rounded-lg bg-surface-container-low flex items-center gap-space-sm"
              >
                <div
                  className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                    ag.status === 'completed'
                      ? 'bg-tertiary/20 text-tertiary'
                      : ag.status === 'failed'
                        ? 'bg-error/20 text-error'
                        : 'bg-primary/20 text-primary animate-pulse'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]">{icon}</span>
                </div>
                <div className="min-w-0">
                  <div className="font-label-mono-sm text-label-mono-sm text-on-surface-variant truncate">
                    {ag.agent}
                  </div>
                  <div
                    className={`mt-0.5 font-label-mono-md text-label-mono-md font-semibold uppercase ${
                      ag.status === 'completed'
                        ? 'text-tertiary'
                        : ag.status === 'failed'
                          ? 'text-error'
                          : 'text-primary'
                    }`}
                  >
                    {ag.status}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Tabs */}
      <div className="flex gap-space-sm border-b border-outline-variant/30 pb-space-sm">
        {(['recovery', 'overview', 'audit'] as TabKey[]).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`px-space-lg py-space-xs rounded-lg font-label-mono-sm text-label-mono-sm uppercase transition-all ${
              activeTab === tab
                ? 'bg-primary text-on-primary font-semibold'
                : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
            }`}
          >
            {tab === 'recovery'
              ? `Recovery & Approvals (${actions.length})`
              : tab === 'overview'
                ? 'Assessments'
                : `Audit Trail (${auditLogs.length})`}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {activeTab === 'recovery' && (
        <section className="flex flex-col gap-space-md">
          {plan?.summary && (
            <div className="p-space-lg rounded-xl bg-surface-container-low text-body-md text-on-surface">
              <strong className="text-primary">Recovery Plan Summary:</strong> {plan.summary}
            </div>
          )}

          {actions.length === 0 ? (
            <div className="p-space-xl rounded-xl bg-surface-container text-on-surface-variant">
              No recovery actions were proposed for this analysis.
            </div>
          ) : (
            actions.map((act) => {
              const isValid = act.validation_status === 'valid';
              const isComm =
                act.action_type === 'send_email' ||
                act.action_type === 'create_email_draft' ||
                act.action_type === 'send_whatsapp';
              const rawRec = String(act.parameters?.recipient || '');
              const defaultRec =
                act.action_type === 'send_whatsapp'
                  ? rawRec
                  : !rawRec || rawRec === 'client@example.com'
                    ? 'catmog98931@gmail.com'
                    : rawRec;
              const currentRec = (recipientInputs[act.id] ?? defaultRec).trim();
              const canApprove =
                act.approval_status === 'pending' &&
                busyActionId !== act.id &&
                (isValid || (isComm && Boolean(currentRec)));
              const canExec =
                act.approval_status === 'approved' &&
                act.execution_status !== 'executed' &&
                Boolean(approvalTokens[act.id]) &&
                busyActionId !== act.id;

              const matchedImpact = schedule?.impacted_events?.find(
                (ev) => ev.event_id === act.event_id,
              );
              const matchedRanked = priority?.ranked_events?.find(
                (ev) => ev.event_id === act.event_id,
              );
              const eventTitle = matchedImpact?.title || matchedRanked?.title || null;

              return (
                <div
                  key={act.id}
                  className="bg-surface-container p-space-xl rounded-xl shadow-md flex flex-col gap-space-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-space-sm">
                    <div className="flex flex-wrap items-center gap-space-sm">
                      <span className="font-headline-sm text-headline-sm text-on-surface">
                        {act.action_type}
                      </span>
                      {eventTitle && (
                        <span className="px-2.5 py-0.5 rounded-full bg-primary/15 text-primary font-label-mono-sm text-label-mono-sm">
                          Event: {eventTitle}
                          {matchedImpact ? ` (${matchedImpact.start_time} → ${matchedImpact.end_time})` : ''}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 font-label-mono-sm text-label-mono-sm">
                      <span
                        className={`px-2 py-0.5 rounded-full ${
                          isValid ? 'bg-tertiary/20 text-tertiary' : 'bg-error/20 text-error'
                        }`}
                      >
                        {act.validation_status}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface">
                        {act.approval_status} / {act.execution_status}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-surface-container-low text-on-surface-variant">
                        {act.data_source}
                      </span>
                    </div>
                  </div>

                  <p className="text-body-md text-on-surface">{act.description}</p>
                  <p className="text-body-sm text-on-surface-variant">Reason: {act.reason}</p>
                  {!isValid && (
                    <p className="text-body-sm text-error">
                      Validation error: {act.validation_reason}
                    </p>
                  )}

                  <pre className="p-space-sm rounded-lg bg-surface-container-low text-label-mono-sm overflow-x-auto text-on-surface-variant">
                    {JSON.stringify(act.parameters, null, 2)}
                  </pre>

                  {(isComm || act.action_type === 'reschedule_event') &&
                    act.approval_status === 'pending' && (
                      <div className="mt-1">
                        <label className="block font-label-mono-sm text-label-mono-sm text-on-surface-variant mb-1">
                          {act.action_type === 'reschedule_event'
                            ? 'Attendees for Compulsory RSVP (comma-separated emails)'
                            : 'Recipient Override (required if empty or invalid)'}
                        </label>
                        <input
                          value={
                            recipientInputs[act.id] ??
                            (act.action_type === 'reschedule_event'
                              ? rawRec || 'catmog98931@gmail.com, amganti23@gmail.com'
                              : defaultRec)
                          }
                          onChange={(e) =>
                            setRecipientInputs((prev) => ({ ...prev, [act.id]: e.target.value }))
                          }
                          placeholder={
                            act.action_type === 'send_whatsapp'
                              ? '+919876543210'
                              : act.action_type === 'reschedule_event'
                                ? 'catmog98931@gmail.com, amganti23@gmail.com'
                                : 'catmog98931@gmail.com'
                          }
                          className="w-full max-w-md px-space-sm py-space-xs rounded-lg bg-surface-container-low border border-outline-variant/40 text-on-surface text-body-sm"
                        />
                      </div>
                    )}

                  <div className="flex flex-wrap gap-space-sm mt-2">
                    <button
                      type="button"
                      disabled={!canApprove}
                      onClick={() => handleApprove(act)}
                      className="px-space-md py-space-xs rounded-lg bg-tertiary text-on-tertiary font-label-mono-sm text-label-mono-sm font-semibold disabled:opacity-40"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={!canApprove}
                      onClick={() => handleReject(act)}
                      className="px-space-md py-space-xs rounded-lg bg-error text-on-error font-label-mono-sm text-label-mono-sm font-semibold disabled:opacity-40"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={!canExec || act.execution_status === 'awaiting_rsvp'}
                      onClick={() => handleExecute(act)}
                      className="px-space-md py-space-xs rounded-lg bg-primary text-on-primary font-label-mono-sm text-label-mono-sm font-semibold disabled:opacity-40"
                    >
                      {act.action_type === 'reschedule_event' ? 'Send RSVP Request' : 'Execute Approved'}
                    </button>
                    {act.execution_status === 'awaiting_rsvp' && (
                      <button
                        type="button"
                        disabled={busyActionId === act.id}
                        onClick={() => handleConfirmRsvp(act, false)}
                        className="px-space-md py-space-xs rounded-lg bg-secondary text-on-secondary font-label-mono-sm text-label-mono-sm font-semibold disabled:opacity-40"
                      >
                        Check Attendee RSVP &amp; Reschedule
                      </button>
                    )}
                  </div>

                  {(act.execution_status === 'executed' || act.execution_status === 'awaiting_rsvp') &&
                    act.execution_result && (
                      <div
                        className={`mt-2 p-space-sm rounded-lg font-label-mono-sm text-label-mono-sm overflow-hidden ${
                          act.execution_status === 'awaiting_rsvp'
                            ? 'bg-secondary/15 text-secondary'
                            : 'bg-tertiary/15 text-tertiary'
                        }`}
                      >
                        <div className="font-semibold mb-1">
                          {act.execution_status === 'awaiting_rsvp'
                            ? 'Awaiting Attendee RSVP:'
                            : 'Executed Result:'}
                        </div>
                        <pre className="whitespace-pre-wrap break-all overflow-x-auto text-label-mono-sm">
                          {JSON.stringify(act.execution_result, null, 2)}
                        </pre>
                        {typeof act.execution_result.wa_me_link === 'string' && (
                          <a
                            href={act.execution_result.wa_me_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 mt-2 px-space-md py-1.5 rounded-lg bg-tertiary text-on-tertiary font-label-mono-sm text-label-mono-sm font-semibold hover:brightness-110"
                          >
                            Open in WhatsApp (wa.me) →
                          </a>
                        )}
                      </div>
                    )}
                </div>
              );
            })
          )}
        </section>
      )}

      {activeTab === 'overview' && (
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-space-md">
          <div className="bg-surface-container p-space-lg rounded-xl">
            <h3 className="font-headline-sm text-headline-sm text-on-surface mb-2">
              Commute Assessment
            </h3>
            <pre className="text-label-mono-sm overflow-x-auto text-on-surface-variant">
              {JSON.stringify(commute, null, 2)}
            </pre>
          </div>
          <div className="bg-surface-container p-space-lg rounded-xl">
            <h3 className="font-headline-sm text-headline-sm text-on-surface mb-2">
              Schedule Assessment
            </h3>
            <pre className="text-label-mono-sm overflow-x-auto text-on-surface-variant">
              {JSON.stringify(schedule, null, 2)}
            </pre>
          </div>
          <div className="bg-surface-container p-space-lg rounded-xl">
            <h3 className="font-headline-sm text-headline-sm text-on-surface mb-2">
              Priority Assessment
            </h3>
            <pre className="text-label-mono-sm overflow-x-auto text-on-surface-variant">
              {JSON.stringify(priority, null, 2)}
            </pre>
          </div>
        </section>
      )}

      {activeTab === 'audit' && (
        <section className="bg-surface-container p-space-lg rounded-xl overflow-x-auto">
          {auditLogs.length === 0 ? (
            <div className="text-on-surface-variant text-body-sm">No audit logs recorded yet.</div>
          ) : (
            <table className="w-full text-left text-body-sm">
              <thead>
                <tr className="border-b border-outline-variant/30 text-on-surface-variant font-label-mono-sm">
                  <th className="py-2 pr-4">Timestamp</th>
                  <th className="py-2 pr-4">Actor</th>
                  <th className="py-2 pr-4">Event</th>
                  <th className="py-2">Details</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log.id} className="border-b border-outline-variant/15">
                    <td className="py-2 pr-4 font-label-mono-sm text-on-surface-variant">
                      {new Date(log.created_at).toLocaleString()}
                    </td>
                    <td className="py-2 pr-4 font-label-mono-sm text-primary">{log.actor}</td>
                    <td className="py-2 pr-4 font-label-mono-sm text-tertiary">{log.event_type}</td>
                    <td className="py-2 font-label-mono-sm text-on-surface-variant max-w-md break-all">
                      <code className="whitespace-pre-wrap break-all">{JSON.stringify(log.details)}</code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </div>
  );
};
