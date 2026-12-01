import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AIAgentAvatar } from '../components/AIAgentAvatar';
import { useDayShield } from '../context/DayShieldContext';
import { ApiError } from '../lib/apiClient';
import { dayShieldApi } from '../lib/dayShieldApi';

interface HelpChatMessage {
  id: string;
  role: 'user' | 'bot';
  text: string;
}

export const HelpPage: React.FC = () => {
  const { health, healthError, refreshBackendStatus } = useDayShield();
  const [chatInput, setChatInput] = useState('');
  const [sending, setSending] = useState(false);
  const [chatMessages, setChatMessages] = useState<HelpChatMessage[]>([
    {
      id: 'help-welcome',
      role: 'bot',
      text: 'Ask about your calendar events, approval tokens, or DayShield pipeline.',
    },
  ]);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = chatInput.trim();
    if (!q || sending) return;
    setChatInput('');
    setSending(true);
    setChatMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: q }]);
    try {
      const res = await dayShieldApi.sendChatMessage({ message: q });
      setChatMessages((prev) => [...prev, { id: `b-${Date.now()}`, role: 'bot', text: res.reply }]);
    } catch (err) {
      const msg = err instanceof ApiError ? err.detail : 'Backend chatbot unavailable.';
      setChatMessages((prev) => [
        ...prev,
        { id: `e-${Date.now()}`, role: 'bot', text: `Error: ${msg}` },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex flex-col w-full px-margin-mobile lg:px-margin py-space-xl max-w-[1200px] mx-auto gap-space-xl">
      <div className="flex flex-wrap items-center justify-between gap-space-md">
        <div>
          <h1 className="font-headline-lg text-headline-lg font-semibold text-on-surface">
            DayShield Help &amp; Architecture
          </h1>
          <p className="text-body-md text-on-surface-variant mt-1">
            Approval-first commute &amp; schedule defense powered by FastAPI + Google ADK.
          </p>
        </div>
        <div className="flex items-center gap-space-sm">
          <span
            className={`px-3 py-1 rounded-full font-label-mono-sm text-label-mono-sm ${
              health?.status === 'ok' ? 'bg-tertiary/20 text-tertiary' : 'bg-error/20 text-error'
            }`}
          >
            {health?.status === 'ok' ? 'FASTAPI // 200 OK' : healthError || 'API OFFLINE'}
          </span>
          <button
            type="button"
            onClick={refreshBackendStatus}
            className="px-3 py-1 rounded-lg bg-surface-container-high text-on-surface font-label-mono-sm text-label-mono-sm"
          >
            Check Health
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-xl">
        <div className="lg:col-span-5 bg-surface-container p-space-xl rounded-xl flex flex-col gap-space-md">
          <AIAgentAvatar />
          <p className="text-body-sm text-on-surface-variant">
            Every external action (calendar reschedule, email send, WhatsApp send) requires explicit
            human approval and a one-time HMAC-bound token.
          </p>
          <Link
            to="/assistant"
            className="px-space-md py-space-xs rounded-lg bg-primary text-on-primary font-label-mono-sm text-label-mono-sm font-semibold self-start"
          >
            Open Full Voice Assistant →
          </Link>
        </div>

        <div className="lg:col-span-7 bg-surface-container p-space-xl rounded-xl flex flex-col gap-space-md">
          <h2 className="font-headline-sm text-headline-sm text-on-surface">
            Live Assistant Help
          </h2>
          <div className="flex-1 min-h-[200px] max-h-[300px] overflow-y-auto bg-surface-container-low p-space-md rounded-lg flex flex-col gap-2">
            {chatMessages.map((m) => (
              <div
                key={m.id}
                className={`p-2 rounded text-body-sm ${
                  m.role === 'user' ? 'bg-primary/20 self-end' : 'bg-surface-container self-start'
                }`}
              >
                <strong>{m.role === 'user' ? 'You' : 'DayShield'}:</strong> {m.text}
              </div>
            ))}
          </div>
          <form onSubmit={handleAsk} className="flex gap-space-sm">
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask a question..."
              className="flex-1 px-space-md py-space-xs rounded-lg bg-surface-container-low border border-outline-variant/40 text-on-surface"
            />
            <button
              type="submit"
              disabled={sending || !chatInput.trim()}
              className="px-space-md py-space-xs rounded-lg bg-primary text-on-primary font-label-mono-sm text-label-mono-sm font-semibold disabled:opacity-50"
            >
              Ask
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
