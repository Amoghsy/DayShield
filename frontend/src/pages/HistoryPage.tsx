import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDayShield } from '../context/DayShieldContext';

export const HistoryPage: React.FC = () => {
  const navigate = useNavigate();
  const { sessionHistory } = useDayShield();
  const [searchQuery, setSearchQuery] = useState('');
  const [lookupId, setLookupId] = useState('');

  const filteredRecords = sessionHistory.filter((rec) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      rec.analysis_id.toLowerCase().includes(q) ||
      rec.origin_label.toLowerCase().includes(q) ||
      rec.destination_label.toLowerCase().includes(q)
    );
  });

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    if (lookupId.trim()) {
      navigate(`/analysis/${lookupId.trim()}`);
    }
  };

  return (
    <div className="flex flex-col w-full">
      <div className="w-full max-w-[1440px] mx-auto px-margin-mobile lg:px-margin py-space-xl flex flex-col gap-space-xl">
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-space-lg">
          <div className="flex flex-col gap-space-xs">
            <span className="font-label-mono-sm text-label-mono-sm text-tertiary uppercase tracking-widest">
              Session History &amp; Persisted Lookup
            </span>
            <h1 className="font-headline-lg text-headline-lg font-semibold text-on-surface">
              Analysis History
            </h1>
            <p className="font-body-md text-body-md text-on-surface-variant max-w-2xl">
              Displays real analyses executed in this browser session and allows looking up any
              persisted <code>analysis_id</code> via <code>GET /api/analysis/{'{id}'}</code>.
            </p>
          </div>

          <form onSubmit={handleLookup} className="flex gap-space-xs">
            <input
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
              placeholder="Lookup analysis_id..."
              className="px-space-md py-space-xs rounded-lg bg-surface-container-low border border-outline-variant/40 text-on-surface text-body-sm"
            />
            <button
              type="submit"
              disabled={!lookupId.trim()}
              className="px-space-md py-space-xs rounded-lg bg-primary text-on-primary font-label-mono-sm text-label-mono-sm font-semibold disabled:opacity-50"
            >
              Load ID
            </button>
          </form>
        </section>

        <section className="rounded-xl bg-surface-container-high p-space-lg flex flex-col md:flex-row items-start md:items-center justify-between gap-space-md">
          <div className="text-body-sm text-on-surface-variant">
            <strong>Backend Limitation Notice:</strong> The FastAPI backend persists analyses in
            SQLite and exposes <code>GET /api/analysis/{'{analysis_id}'}</code>, but does not expose
            a list-all endpoint. Only real analyses created in your session (or looked up by ID) are
            shown here.
          </div>
          <Link
            to="/run"
            className="px-space-md py-space-xs rounded-lg bg-primary text-on-primary font-label-mono-sm text-label-mono-sm font-semibold shrink-0"
          >
            Run New Analysis
          </Link>
        </section>

        <section className="bg-surface-container rounded-xl p-space-lg flex flex-col gap-space-md">
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter session analyses by ID, origin, or destination..."
            className="w-full max-w-md px-space-md py-space-xs rounded-lg bg-surface-container-low border border-outline-variant/40 text-on-surface text-body-sm"
          />

          {filteredRecords.length === 0 ? (
            <div className="text-on-surface-variant text-body-md py-space-lg">
              No analyses recorded in this session yet. Run a Live Analysis or Controlled Simulation
              to populate real backend records.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-body-sm">
                <thead>
                  <tr className="border-b border-outline-variant/30 text-on-surface-variant font-label-mono-sm">
                    <th className="py-2 pr-4">Analysis ID</th>
                    <th className="py-2 pr-4">Created</th>
                    <th className="py-2 pr-4">Mode</th>
                    <th className="py-2 pr-4">Route</th>
                    <th className="py-2 pr-4">Delay</th>
                    <th className="py-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRecords.map((rec) => (
                    <tr key={rec.analysis_id} className="border-b border-outline-variant/15">
                      <td className="py-2 pr-4 font-label-mono-sm text-tertiary">
                        {rec.analysis_id.slice(0, 12)}...
                      </td>
                      <td className="py-2 pr-4 text-on-surface-variant">
                        {new Date(rec.created_at).toLocaleString()}
                      </td>
                      <td className="py-2 pr-4 font-label-mono-sm">
                        {rec.simulation_mode ? 'SIMULATED' : 'LIVE'}
                      </td>
                      <td className="py-2 pr-4 text-on-surface">
                        {rec.origin_label} → {rec.destination_label}
                      </td>
                      <td className="py-2 pr-4 font-label-mono-sm text-error">
                        +{rec.delay_minutes}m ({rec.data_source})
                      </td>
                      <td className="py-2">
                        <Link
                          to={`/analysis/${rec.analysis_id}`}
                          className="text-primary font-label-mono-sm underline"
                        >
                          Open Detail →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
