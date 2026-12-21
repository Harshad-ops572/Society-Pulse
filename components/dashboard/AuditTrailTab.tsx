'use client';

import React, { useEffect, useState } from 'react';
import { History, Sparkles, ShieldAlert, RefreshCw } from 'lucide-react';
import { formatDate } from '@/lib/utils';

interface AuditEntry {
  _id: string;
  action: string;
  actorName: string;
  actorRole: string;
  details: string;
  createdAt: string;
}

export default function AuditTrailTab() {
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/audit-logs');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load audit logs');
      setLogs(Array.isArray(data.logs) ? data.logs : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load audit trail');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch('/api/audit-logs')
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!active) return;
        if (!ok) throw new Error(data.error || 'Failed to load audit logs');
        setLogs(Array.isArray(data.logs) ? data.logs : []);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load audit trail');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section
      aria-label="AI override and escalation audit trail"
      className="glass-panel rounded-2xl border border-white/10 p-5 sm:p-6 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
            <History className="w-5 h-5 text-cyan-400" aria-hidden="true" />
            <span>AI Overrides &amp; Escalations Audit Trail</span>
          </h2>
          <p className="text-sm text-slate-300 mt-0.5">
            Every committee override of AI category/urgency and automatic safety escalation is recorded here.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadLogs()}
          className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 border border-white/10 text-xs font-semibold cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-sm text-red-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-2.5" aria-busy="true" aria-label="Loading audit logs">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-14 rounded-xl bg-white/5 animate-pulse" />
          ))}
        </div>
      ) : logs.length === 0 ? (
        <div className="p-8 rounded-xl bg-white/5 border border-white/10 text-center text-sm text-slate-300">
          No AI overrides or safety escalations recorded yet.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <caption className="sr-only">Audit log of AI overrides and safety escalations</caption>
            <thead className="text-xs text-slate-300 border-b border-white/10 uppercase tracking-wider">
              <tr>
                <th scope="col" className="py-2.5 px-3">Timestamp</th>
                <th scope="col" className="py-2.5 px-3">Event</th>
                <th scope="col" className="py-2.5 px-3">Actor</th>
                <th scope="col" className="py-2.5 px-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {logs.map((entry) => (
                <tr key={entry._id} className="hover:bg-white/[0.03]">
                  <td className="py-3 px-3 text-xs font-mono text-slate-300 whitespace-nowrap">
                    {formatDate(entry.createdAt)}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    {entry.action === 'safety_escalation' ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-500/20 text-red-300 text-xs font-bold border border-red-500/35">
                        <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                        Safety escalation
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-xs font-bold border border-amber-500/35">
                        <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                        AI override
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-slate-200 whitespace-nowrap">
                    {entry.actorName}{' '}
                    <span className="text-xs text-slate-400">({entry.actorRole})</span>
                  </td>
                  <td className="py-3 px-3 text-slate-200">{entry.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
