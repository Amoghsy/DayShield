import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useDayShield } from '../context/DayShieldContext';
import { AIAgentAvatar } from './AIAgentAvatar';
import { CursorEffects } from './CursorEffects';
import { TelemetryBackdrop } from './TelemetryBackdrop';

interface LayoutProps {
  children: React.ReactNode;
  minimalHeader?: boolean;
}

const NAV_ITEMS = [
  { label: 'Dashboard', path: '/', match: (p: string) => p === '/' },
  {
    label: 'Custom Analysis',
    path: '/run',
    match: (p: string) => p === '/run' || p === '/custom-analysis',
  },
  {
    label: 'Analysis Detail',
    path: '/analysis/ds-blr-8422',
    match: (p: string) => p.startsWith('/analysis'),
  },
  { label: 'History', path: '/history', match: (p: string) => p === '/history' },
  { label: 'Settings', path: '/settings', match: (p: string) => p === '/settings' },
  { label: 'Help', path: '/help', match: (p: string) => p === '/help' },
];

function formatISTTime(): string {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());
  } catch {
    return '18:32';
  }
}

export const Layout: React.FC<LayoutProps> = ({ children, minimalHeader = false }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { googleConnected, activeAnalysis, sessionHistory, health, healthError, userEmail, signOut } =
    useDayShield();
  const [istTime, setIstTime] = useState<string>(formatISTTime);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setIstTime(formatISTTime()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setNotifOpen(false);
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [location.pathname]);

  const latestId = activeAnalysis?.analysis_id || sessionHistory[0]?.analysis_id;
  const analysisDetailPath = latestId ? `/analysis/${latestId}` : '/run';
  const isExcludedFromFx =
    location.pathname === '/login' || location.pathname === '/assistant';

  return (
    <div className="bg-surface font-body-md text-on-surface min-h-screen flex flex-col relative antialiased">
      {!isExcludedFromFx && location.pathname !== '/' && <TelemetryBackdrop />}
      {!isExcludedFromFx && <CursorEffects />}
      <header className="fixed top-0 left-0 right-0 z-50 bg-surface/85 backdrop-blur-xl shadow-[0_1px_8px_rgba(0,0,0,0.25)]">
        <div className="h-16 sm:h-20 w-full max-w-[1560px] mx-auto px-4 lg:px-6 flex items-center justify-between gap-3">
          {/* Brand */}
          <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
            <div className="w-9 h-9 rounded-lg bg-surface-container-high flex items-center justify-center shadow-[0_0_20px_rgba(208,188,255,0.15)] group-hover:shadow-[0_0_24px_rgba(208,188,255,0.3)] transition-all">
              <span className="material-symbols-outlined text-primary text-[22px]">
                shield_with_heart
              </span>
            </div>
            <div className="flex flex-col">
              <span className="font-headline-sm text-headline-sm text-on-surface tracking-tight leading-none">
                DayShield
              </span>
              <span className="hidden sm:block font-label-mono-sm text-label-mono-sm text-tertiary tracking-wide uppercase mt-0.5">
                AI Commute Defense
              </span>
            </div>
          </Link>

          {/* Desktop Nav */}
          {!minimalHeader && (
            <nav className="hidden xl:flex items-center gap-1 bg-surface-container-lowest/60 p-1 rounded-xl">
              {NAV_ITEMS.map((item) => {
                const isActive = item.match(location.pathname);
                const target =
                  item.label === 'Analysis Detail' ? analysisDetailPath : item.path;
                return (
                  <Link
                    key={item.label}
                    to={target}
                    aria-current={isActive ? 'page' : undefined}
                    className={
                      isActive
                        ? 'px-3 py-1.5 whitespace-nowrap transition-all bg-surface-container-high text-primary font-medium rounded-lg font-body-sm text-body-sm'
                        : 'px-3 py-1.5 whitespace-nowrap rounded-lg text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface transition-all font-body-sm text-body-sm'
                    }
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          )}

          {/* Right Status & Controls */}
          {!minimalHeader && (
            <div className="flex items-center gap-2 shrink-0">
              <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-container-low">
                <div
                  className={`w-2 h-2 rounded-full ${
                    health?.status === 'ok' ? 'bg-tertiary animate-pulse' : 'bg-error'
                  }`}
                />
                <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant whitespace-nowrap">
                  <span className="hidden 2xl:inline">
                    {health?.status === 'ok' ? 'Backend Online' : 'Offline'} •{' '}
                  </span>
                  {istTime} IST
                </span>
              </div>

              <Link
                to="/settings"
                className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-container-low hover:bg-surface-container-high transition-colors whitespace-nowrap"
              >
                <span
                  className={`material-symbols-outlined text-[15px] ${
                    googleConnected ? 'text-secondary' : 'text-error'
                  }`}
                >
                  {googleConnected ? 'sync' : 'sync_problem'}
                </span>
                <span
                  className={`font-label-mono-sm text-label-mono-sm ${
                    googleConnected ? 'text-secondary' : 'text-error'
                  }`}
                >
                  {googleConnected ? 'G-Cal Synced' : 'G-Cal Offline'}
                </span>
              </Link>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((o) => !o)}
                  aria-label="Notifications"
                  className="w-9 h-9 rounded-lg bg-surface-container-low flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-all relative"
                >
                  <span className="material-symbols-outlined text-[20px]">notifications</span>
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-error" />
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-xl bg-surface-container-high border border-outline-variant/40 shadow-2xl p-space-md z-50 flex flex-col gap-space-sm">
                    <div className="flex items-center justify-between">
                      <span className="font-label-mono-sm text-label-mono-sm text-primary uppercase">
                        Telemetry Alerts
                      </span>
                      <span className="font-label-mono-sm text-label-mono-sm text-outline">
                        {health?.status === 'ok' ? 'API ONLINE' : healthError ? 'API OFFLINE' : '...'}
                      </span>
                    </div>
                    <div className="p-space-sm rounded-lg bg-surface-container-low text-body-sm">
                      {activeAnalysis ? (
                        <>
                          <div className="text-error font-medium">
                            Analysis {activeAnalysis.analysis_id.slice(0, 8)} (+
                            {activeAnalysis.commute_assessment?.delay_minutes ?? 0}m)
                          </div>
                          <div className="text-on-surface-variant mt-0.5">
                            {activeAnalysis.recovery_plan?.summary ||
                              'Review recovery actions in Analysis Detail.'}
                          </div>
                        </>
                      ) : (
                        <div className="text-on-surface-variant">
                          No active analysis yet. Run Live Analysis or Simulation.
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate(analysisDetailPath)}
                      className="w-full py-1.5 rounded-lg bg-primary text-on-primary font-label-mono-sm text-label-mono-sm font-semibold hover:brightness-110 transition-all"
                    >
                      {latestId ? 'Open Recovery Plan →' : 'Run Analysis →'}
                    </button>
                  </div>
                )}
              </div>

              <Link
                to="/settings"
                title={`Signed in as ${userEmail}`}
                className="w-8 h-8 rounded-full bg-primary flex items-center justify-center shrink-0 hover:brightness-110 transition-all"
              >
                <span className="material-symbols-outlined text-on-primary text-[18px]">
                  person
                </span>
              </Link>

              <button
                type="button"
                onClick={() => {
                  signOut();
                  navigate('/login');
                }}
                title="Logout"
                className="px-space-sm py-1 rounded-lg bg-surface-container-low hover:bg-error-container/30 text-on-surface-variant hover:text-error font-label-mono-sm text-label-mono-sm flex items-center gap-1 transition-all shrink-0"
              >
                <span className="material-symbols-outlined text-[16px]">logout</span>
                <span className="hidden sm:inline">Logout</span>
              </button>

              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label="Toggle navigation menu"
                className="xl:hidden w-9 h-9 rounded-lg bg-surface-container-low flex items-center justify-center text-on-surface-variant hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[22px]">
                  {mobileMenuOpen ? 'close' : 'menu'}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Mobile / Tablet Nav Drawer */}
        {!minimalHeader && mobileMenuOpen && (
          <nav className="xl:hidden px-margin-mobile pb-space-md pt-space-xs bg-surface-container-low border-t border-outline-variant/20 flex flex-wrap gap-space-xs">
            {NAV_ITEMS.map((item) => {
              const isActive = item.match(location.pathname);
              const target =
                item.label === 'Analysis Detail' ? analysisDetailPath : item.path;
              return (
                <Link
                  key={item.label}
                  to={target}
                  className={
                    isActive
                      ? 'px-space-md py-space-xs bg-surface-container-high text-primary font-medium rounded-lg font-body-sm text-body-sm'
                      : 'px-space-md py-space-xs rounded-lg text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface font-body-sm text-body-sm'
                  }
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        )}
      </header>

      <main className="w-full pt-20 flex-1 relative z-10">{children}</main>

      {/* Floating Ask DayShield AI Trigger -> /assistant */}
      {location.pathname !== '/assistant' && (
        <aside className="fixed bottom-6 right-6 sm:bottom-8 sm:right-8 z-40 group flex items-center gap-space-md">
          <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none px-space-md py-space-xs rounded-lg bg-surface-container-highest shadow-xl">
            <span className="font-label-mono-sm text-label-mono-sm text-on-surface">
              Ask DayShield AI
            </span>
          </div>
          <Link
            to="/assistant"
            aria-label="Ask DayShield AI"
            className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-surface-container-high/95 backdrop-blur-md border border-primary/40 flex items-center justify-center shadow-[0_0_36px_rgba(160,120,255,0.45),0_0_16px_rgba(123,208,255,0.35)] hover:scale-110 active:scale-95 transition-all overflow-hidden"
          >
            <AIAgentAvatar sizeClass="w-14 h-14 sm:w-[70px] sm:h-[70px]" />
          </Link>
        </aside>
      )}

      <footer className="w-full bg-surface-container-lowest/90 backdrop-blur-md py-space-xl mt-auto relative z-10">
        <div className="w-full px-margin-mobile lg:px-margin flex flex-col sm:flex-row items-center justify-between gap-space-md">
          <div className="flex items-center gap-space-md">
            <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
              Team NEXUS • wHACKiest 2026
            </span>
            <span className="w-1 h-1 rounded-full bg-outline-variant" />
            <span className="font-label-mono-sm text-label-mono-sm text-on-surface-variant">
              Asia/Kolkata Node
            </span>
          </div>
          <div className="font-label-mono-sm text-label-mono-sm text-outline">
            © 2026 DayShield Commute Defense Platform. All rights reserved.
          </div>
        </div>
      </footer>
    </div>
  );
};
