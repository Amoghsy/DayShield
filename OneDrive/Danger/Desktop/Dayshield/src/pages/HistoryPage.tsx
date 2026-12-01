import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useDayShield } from '../context/DayShieldContext';

export const HistoryPage: React.FC = () => {
  const { historyRecords } = useDayShield();
  const [searchQuery, setSearchQuery] = useState('');

  const filteredRecords = historyRecords.filter((rec) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      rec.scenarioCode.toLowerCase().includes(q) ||
      rec.origin.toLowerCase().includes(q) ||
      rec.destination.toLowerCase().includes(q) ||
      rec.id.toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex flex-col w-full">
      <div className="w-full max-w-[1440px] mx-auto px-margin-mobile lg:px-margin py-space-xl flex flex-col gap-space-xl">
        {/* Page Header */}
        <section className="flex flex-col md:flex-row md:items-end justify-between gap-space-lg">
          <div className="flex flex-col gap-space-xs">
            <div className="flex items-center gap-space-sm">
              <span className="font-label-mono-sm text-label-mono-sm text-tertiary uppercase tracking-widest">
                05 / Telemetry Archive
              </span>
              <span className="w-1 h-1 rounded-full bg-outline-variant" />
              <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant uppercase">
                Asia/Kolkata
              </span>
            </div>
            <h1 className="font-headline-lg text-headline-lg font-semibold text-on-surface">
              Analysis History
            </h1>
            <p className="font-body-lg text-body-lg text-on-surface-variant max-w-2xl">
              Review past commute disruption analyses, recovery plans, and execution outcomes.
            </p>
          </div>

          <div className="flex items-center gap-space-md bg-surface-container-low px-space-lg py-space-md rounded-xl shadow-sm shrink-0">
            <div className="flex flex-col">
              <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant uppercase">
                Schema Status
              </span>
              <span className="font-headline-sm text-headline-sm text-primary">Preview Mode</span>
            </div>
            <svg
              aria-hidden="true"
              className="w-24 h-10 text-tertiary"
              fill="none"
              viewBox="0 0 96 40"
            >
              <path
                d="M2 32C12 32 16 14 28 16C40 18 44 28 56 22C68 16 74 6 94 8"
                opacity="0.85"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
              />
              <circle cx="28" cy="16" fill="currentColor" r="2.5" />
              <circle cx="56" cy="22" fill="currentColor" r="2.5" />
              <circle cx="94" cy="8" fill="currentColor" r="3" />
            </svg>
          </div>
        </section>

        {/* Notice Banner */}
        <section className="relative overflow-hidden rounded-xl bg-surface-container-high p-space-lg shadow-lg">
          <div className="absolute inset-0 bg-gradient-to-r from-primary/10 via-tertiary/5 to-transparent pointer-events-none" />
          <div className="relative flex flex-col md:flex-row items-start md:items-center justify-between gap-space-lg">
            <div className="flex items-start gap-space-md">
              <div className="w-11 h-11 rounded-lg bg-surface-container-highest flex items-center justify-center shrink-0 text-tertiary shadow-sm">
                <span className="material-symbols-outlined text-[24px]">cloud_off</span>
              </div>
              <div className="flex flex-col gap-space-xs">
                <div className="flex flex-wrap items-center gap-space-sm">
                  <span className="px-space-sm py-space-xs rounded-full bg-surface-container-lowest font-label-mono-sm text-label-mono-sm text-tertiary uppercase">
                    Live Records Unavailable
                  </span>
                  <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                    FastAPI Backend • Endpoint Pending
                  </span>
                </div>
                <p className="font-body-md text-body-md text-on-surface max-w-3xl">
                  The current FastAPI backend does not yet expose an analysis-history listing
                  endpoint, so live persisted database records are unavailable. The table below
                  renders the <span className="text-primary font-medium">Preview Schema</span>{' '}
                  plus any simulations run in your active session.
                </p>
              </div>
            </div>

            <Link
              to="/run"
              className="px-space-lg py-space-sm rounded-lg bg-primary-container text-on-primary-container font-body-md text-body-md font-medium hover:bg-primary hover:text-on-primary transition-all shadow-md shrink-0 flex items-center gap-space-xs"
            >
              <span className="material-symbols-outlined text-[18px]">add_chart</span>
              <span>Run New Analysis</span>
            </Link>
          </div>
        </section>

        {/* Search & Filter Bar */}
        <section className="bg-surface-container-low rounded-xl p-space-md shadow-sm flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-space-md">
          <div className="relative flex-1 min-w-0">
            <span className="material-symbols-outlined text-on-surface-variant text-[20px] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">
              search
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter preview & session records by route, scenario ID, or origin..."
              className="w-full h-11 pl-10 pr-4 rounded-lg bg-surface-container text-on-surface placeholder:text-outline font-body-md text-body-md focus:outline-none focus:bg-surface-container-high transition-colors"
            />
          </div>
          <div className="flex flex-wrap items-center gap-space-sm shrink-0">
            <span className="h-11 px-space-md rounded-lg bg-surface-container text-on-surface-variant font-label-mono-sm text-label-mono-sm flex items-center gap-space-xs">
              <span className="material-symbols-outlined text-[16px]">filter_list</span>
              <span>Scenario: All</span>
            </span>
            <span className="h-11 px-space-md rounded-lg bg-surface-container text-on-surface-variant font-label-mono-sm text-label-mono-sm flex items-center gap-space-xs">
              <span className="material-symbols-outlined text-[16px]">event</span>
              <span>Range: Asia/Kolkata</span>
            </span>
            <span className="px-space-md py-space-xs rounded-full bg-surface-container-highest font-label-mono-sm text-label-mono-sm text-secondary uppercase">
              {filteredRecords.length} Records
            </span>
          </div>
        </section>

        {/* Preview Schema Table */}
        <section className="flex flex-col gap-space-md">
          <div className="flex flex-wrap items-center justify-between gap-space-sm">
            <div className="flex items-center gap-space-sm">
              <h2 className="font-headline-md text-headline-md text-on-surface">
                Historical Record Structure
              </h2>
              <span className="px-space-sm py-space-xs rounded-full bg-secondary-container text-on-secondary-container font-label-mono-sm text-label-mono-sm uppercase">
                Preview Schema
              </span>
            </div>
            <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
              {filteredRecords.length} Entries • Interactive Drill-Down
            </span>
          </div>

          <div className="bg-surface-container rounded-xl shadow-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container-low">
                    <th className="py-space-md px-space-lg font-label-mono-sm text-label-mono-sm text-on-surface-variant uppercase whitespace-nowrap">
                      Date &amp; Time (IST)
                    </th>
                    <th className="py-space-md px-space-lg font-label-mono-sm text-label-mono-sm text-on-surface-variant uppercase whitespace-nowrap">
                      Scenario
                    </th>
                    <th className="py-space-md px-space-lg font-label-mono-sm text-label-mono-sm text-on-surface-variant uppercase whitespace-nowrap">
                      Route
                    </th>
                    <th className="py-space-md px-space-lg font-label-mono-sm text-label-mono-sm text-on-surface-variant uppercase whitespace-nowrap">
                      Disruption Severity
                    </th>
                    <th className="py-space-md px-space-lg font-label-mono-sm text-label-mono-sm text-on-surface-variant uppercase whitespace-nowrap">
                      Data-Source
                    </th>
                    <th className="py-space-md px-space-lg font-label-mono-sm text-label-mono-sm text-on-surface-variant uppercase whitespace-nowrap">
                      Analysis Status
                    </th>
                    <th className="py-space-md px-space-lg font-label-mono-sm text-label-mono-sm text-on-surface-variant uppercase whitespace-nowrap">
                      Approval &amp; Outcome
                    </th>
                    <th className="py-space-md px-space-lg font-label-mono-sm text-label-mono-sm text-on-surface-variant uppercase text-right whitespace-nowrap">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRecords.map((row, idx) => (
                    <tr
                      key={`${row.id}-${idx}`}
                      className={`${
                        idx % 2 === 0 ? 'bg-surface-container' : 'bg-surface-container-low'
                      } hover:bg-surface-container-high transition-colors`}
                    >
                      <td className="py-space-md px-space-lg font-label-mono-md text-label-mono-md text-on-surface whitespace-nowrap">
                        {row.timestamp}
                      </td>
                      <td className="py-space-md px-space-lg whitespace-nowrap">
                        <span className="px-space-sm py-space-xs rounded-md bg-surface-container-lowest font-label-mono-sm text-label-mono-sm text-primary">
                          {row.scenarioCode}
                        </span>
                      </td>
                      <td className="py-space-md px-space-lg font-body-md text-body-md text-on-surface whitespace-nowrap">
                        <div className="flex items-center gap-space-xs">
                          <span>{row.origin}</span>
                          <span className="material-symbols-outlined text-[16px] text-tertiary">
                            arrow_forward
                          </span>
                          <span>{row.destination}</span>
                        </div>
                      </td>
                      <td className="py-space-md px-space-lg whitespace-nowrap">
                        <span className="inline-flex items-center gap-space-xs px-space-sm py-space-xs rounded-full bg-error-container text-on-error-container font-label-mono-sm text-label-mono-sm">
                          <span className="w-1.5 h-1.5 rounded-full bg-error" />+
                          {row.delayMinutes}m Delay
                        </span>
                      </td>
                      <td className="py-space-md px-space-lg whitespace-nowrap">
                        <span className="px-space-sm py-space-xs rounded-full bg-surface-container-highest font-label-mono-sm text-label-mono-sm text-tertiary">
                          {row.dataSource}
                        </span>
                      </td>
                      <td className="py-space-md px-space-lg whitespace-nowrap">
                        <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
                          {row.status}
                        </span>
                      </td>
                      <td className="py-space-md px-space-lg whitespace-nowrap">
                        <span className="px-space-sm py-space-xs rounded-full bg-secondary-container text-on-secondary-container font-label-mono-sm text-label-mono-sm">
                          {row.outcome}
                        </span>
                      </td>
                      <td className="py-space-md px-space-lg text-right whitespace-nowrap">
                        <Link
                          to={`/analysis/${row.id}`}
                          className="inline-flex items-center gap-space-xs px-space-md py-space-xs rounded-lg bg-surface-container-highest text-primary hover:bg-primary hover:text-on-primary transition-all font-body-sm text-body-sm font-medium"
                        >
                          <span>Open Analysis</span>
                          <span className="material-symbols-outlined text-[16px]">open_in_new</span>
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
