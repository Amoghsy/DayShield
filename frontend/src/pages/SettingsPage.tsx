import React, { useEffect, useState } from 'react';
import { useDayShield } from '../context/DayShieldContext';
import { ApiError } from '../lib/apiClient';
import { dayShieldApi } from '../lib/dayShieldApi';
import type { UserPreferences } from '../types/api';

export const SettingsPage: React.FC = () => {
  const {
    integrations,
    integrationsError,
    googleConnected,
    refreshBackendStatus,
    preferences,
    preferencesError,
    savePreferences,
  } = useDayShield();

  const [form, setForm] = useState<UserPreferences | null>(preferences);
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [oauthError, setOauthError] = useState<string | null>(null);

  useEffect(() => {
    if (preferences) {
      setForm(preferences);
    }
  }, [preferences]);

  const handleConnectGoogle = async () => {
    setOauthError(null);
    try {
      const res = await dayShieldApi.getGoogleLoginUrl();
      if (res.authorization_url) {
        window.open(res.authorization_url, '_blank', 'noopener,noreferrer');
      }
    } catch (err) {
      setOauthError(err instanceof ApiError ? err.detail : 'Failed to get Google OAuth URL.');
    }
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setSaveMessage(null);
    try {
      await savePreferences(form);
      setSaveMessage('Preferences saved to backend.');
    } catch (err) {
      setSaveMessage(err instanceof ApiError ? `Error: ${err.detail}` : 'Failed to save preferences.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col w-full px-margin-mobile lg:px-margin py-space-xl max-w-[1440px] mx-auto gap-space-2xl">
      <section className="flex flex-wrap items-end justify-between gap-space-lg">
        <div>
          <span className="font-label-mono-sm text-label-mono-sm text-primary uppercase tracking-widest">
            Backend Integrations &amp; Preferences
          </span>
          <h1 className="font-headline-lg text-headline-lg font-semibold text-on-surface mt-1">
            Settings &amp; Integrations
          </h1>
          <p className="font-body-md text-body-md text-on-surface-variant mt-1">
            Live status from <code>GET /api/integrations/status</code> and persisted settings via{' '}
            <code>GET/PUT /api/preferences</code>.
          </p>
        </div>
        <button
          type="button"
          onClick={refreshBackendStatus}
          className="px-space-md py-space-xs rounded-lg bg-surface-container-high hover:bg-surface-bright text-on-surface font-label-mono-sm text-label-mono-sm"
        >
          Refresh Status
        </button>
      </section>

      {integrationsError && (
        <div className="p-space-md rounded-xl bg-error-container/25 border border-error/40 text-error text-body-sm">
          {integrationsError}
        </div>
      )}

      {/* Real Integration Status Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-space-md">
        <article className="bg-surface-container rounded-xl p-space-lg flex flex-col justify-between gap-space-md">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="font-headline-sm text-headline-sm text-on-surface">
                Google Calendar &amp; Gmail
              </h2>
              <span
                className={`px-2 py-0.5 rounded-full font-label-mono-sm text-label-mono-sm ${
                  googleConnected ? 'bg-tertiary/20 text-tertiary' : 'bg-error/20 text-error'
                }`}
              >
                {googleConnected ? 'Connected' : 'Disconnected'}
              </span>
            </div>
            <p className="text-body-sm text-on-surface-variant mt-2">
              OAuth 2.0 credentials managed by the FastAPI backend.
            </p>
            {oauthError && <p className="text-body-sm text-error mt-2">{oauthError}</p>}
          </div>
          <button
            type="button"
            onClick={handleConnectGoogle}
            className="px-space-md py-space-xs rounded-lg bg-primary text-on-primary font-label-mono-sm text-label-mono-sm font-semibold self-start"
          >
            {googleConnected ? 'Reconnect Google OAuth' : 'Connect Google OAuth'}
          </button>
        </article>

        <article className="bg-surface-container rounded-xl p-space-lg flex flex-col gap-2">
          <h2 className="font-headline-sm text-headline-sm text-on-surface">OSRM &amp; Weather</h2>
          <div className="text-body-sm text-on-surface-variant">
            OSRM: {integrations?.osrm?.available ? 'Available (route estimates only)' : 'Unavailable'}
          </div>
          <div className="text-body-sm text-on-surface-variant">
            Open-Meteo: {integrations?.open_meteo?.available ? 'Available (no key)' : 'Unavailable'}
          </div>
          <div className="text-body-sm text-on-surface-variant">
            OpenWeatherMap:{' '}
            {integrations?.openweathermap?.configured ? 'Configured' : 'Not configured (using Open-Meteo)'}
          </div>
        </article>

        <article className="bg-surface-container rounded-xl p-space-lg flex flex-col gap-2">
          <h2 className="font-headline-sm text-headline-sm text-on-surface">Gemini &amp; WhatsApp</h2>
          <div className="text-body-sm text-on-surface-variant">
            Gemini:{' '}
            {integrations?.gemini?.configured
              ? `Configured (${integrations.gemini.model})`
              : 'Not configured'}
          </div>
          <div className="text-body-sm text-on-surface-variant">
            WhatsApp:{' '}
            {integrations?.whatsapp?.test_mode
              ? 'Test API Mode'
              : integrations?.whatsapp?.cloud_api_configured
                ? 'Meta Cloud API Configured'
                : 'Cloud API Not Configured'}
          </div>
        </article>
      </section>

      {/* Persisted UserPreferences Form */}
      <section className="bg-surface-container rounded-xl p-space-xl shadow-lg">
        <h2 className="font-headline-md text-headline-md text-on-surface mb-space-md">
          Persisted User Preferences
        </h2>
        {preferencesError && <div className="text-error text-body-sm mb-2">{preferencesError}</div>}
        {!form ? (
          <div className="text-on-surface-variant text-body-sm">Loading preferences...</div>
        ) : (
          <form onSubmit={handleSavePreferences} className="grid grid-cols-1 md:grid-cols-2 gap-space-md">
            <div>
              <label className="block font-label-mono-sm text-label-mono-sm text-on-surface-variant mb-1">
                User Name
              </label>
              <input
                value={form.user_name}
                onChange={(e) => setForm({ ...form, user_name: e.target.value })}
                className="w-full px-space-sm py-space-xs rounded-lg bg-surface-container-low border border-outline-variant/40 text-on-surface"
              />
            </div>
            <div>
              <label className="block font-label-mono-sm text-label-mono-sm text-on-surface-variant mb-1">
                Transport Mode
              </label>
              <select
                value={form.transport_mode}
                onChange={(e) =>
                  setForm({
                    ...form,
                    transport_mode: e.target.value as UserPreferences['transport_mode'],
                  })
                }
                className="w-full px-space-sm py-space-xs rounded-lg bg-surface-container-low border border-outline-variant/40 text-on-surface"
              >
                <option value="driving">driving</option>
                <option value="two_wheeler">two_wheeler</option>
                <option value="transit">transit</option>
                <option value="walking">walking</option>
              </select>
            </div>
            <div>
              <label className="block font-label-mono-sm text-label-mono-sm text-on-surface-variant mb-1">
                Home Label
              </label>
              <input
                value={form.home_label}
                onChange={(e) => setForm({ ...form, home_label: e.target.value })}
                className="w-full px-space-sm py-space-xs rounded-lg bg-surface-container-low border border-outline-variant/40 text-on-surface"
              />
            </div>
            <div>
              <label className="block font-label-mono-sm text-label-mono-sm text-on-surface-variant mb-1">
                Frequent Destination Label
              </label>
              <input
                value={form.frequent_destination_label}
                onChange={(e) => setForm({ ...form, frequent_destination_label: e.target.value })}
                className="w-full px-space-sm py-space-xs rounded-lg bg-surface-container-low border border-outline-variant/40 text-on-surface"
              />
            </div>
            <div>
              <label className="block font-label-mono-sm text-label-mono-sm text-on-surface-variant mb-1">
                Normal Travel Buffer (mins)
              </label>
              <input
                type="number"
                min={0}
                max={120}
                value={form.normal_travel_buffer_minutes}
                onChange={(e) =>
                  setForm({ ...form, normal_travel_buffer_minutes: Number(e.target.value || 0) })
                }
                className="w-full px-space-sm py-space-xs rounded-lg bg-surface-container-low border border-outline-variant/40 text-on-surface"
              />
            </div>
            <div>
              <label className="block font-label-mono-sm text-label-mono-sm text-on-surface-variant mb-1">
                Preferred Departure (HH:MM)
              </label>
              <input
                value={form.preferred_departure_time}
                onChange={(e) => setForm({ ...form, preferred_departure_time: e.target.value })}
                className="w-full px-space-sm py-space-xs rounded-lg bg-surface-container-low border border-outline-variant/40 text-on-surface"
              />
            </div>
            <div className="md:col-span-2 flex items-center gap-space-md">
              <button
                type="submit"
                disabled={saving}
                className="px-space-lg py-space-xs rounded-lg bg-primary text-on-primary font-label-mono-sm text-label-mono-sm font-semibold disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Preferences'}
              </button>
              {saveMessage && <span className="text-body-sm text-tertiary">{saveMessage}</span>}
            </div>
          </form>
        )}
      </section>
    </div>
  );
};
