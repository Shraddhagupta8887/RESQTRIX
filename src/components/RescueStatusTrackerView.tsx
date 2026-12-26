import { useState } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import type { EmergencyRequest, RequestStatus, RescueTeam } from '../types/resqtrix.ts';
import { apiFetch } from '../lib/firebase.ts';
import { REQUEST_STAGES, statusLabel, severityTextClass, formatRelativeTime } from '../lib/formatters.ts';

interface Props {
  requests: EmergencyRequest[];
  teams: RescueTeam[];
  isOnline: boolean;
  onRefresh: () => Promise<void>;
}

export default function RescueStatusTrackerView({ requests, teams, isOnline, onRefresh }: Props) {
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleAdvance = async (req: EmergencyRequest, nextStatus: RequestStatus, assignedTeamId?: number | null) => {
    setUpdatingId(req.id);
    setError(null);
    try {
      const res = await apiFetch(`/api/emergency-requests/${req.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: nextStatus,
          ...(assignedTeamId !== undefined ? { assignedTeamId } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update request status.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#292522] md:text-3xl">Rescue Status Tracker</h1>
        <p className="mt-1 text-sm text-[#77716C]">
          Simulated workflow stages backed by PostgreSQL. No live GPS tracking or fabricated rescue arrival times are displayed.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-[#D9534F]/40 bg-[#FDF2F2] px-4 py-3 text-xs text-[#A1332F]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {requests.length === 0 ? (
        <div className="rq-panel rounded-xl p-10 text-center text-sm text-[#77716C]">
          No emergency requests found in the current view.
        </div>
      ) : (
        <div className="space-y-4">
          {requests.map((req) => {
            const stageIdx = Math.max(0, REQUEST_STAGES.indexOf(req.status));
            return (
              <div key={req.id} className="rq-panel rounded-xl p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-semibold text-[#8B6F5C]">{req.requestCode}</span>
                      <span aria-hidden="true" className="text-[#77716C]">·</span>
                      <span className={`font-semibold uppercase ${severityTextClass(req.severity)}`}>{req.severity}</span>
                      <span aria-hidden="true" className="text-[#77716C]">·</span>
                      <span className="text-[#77716C]">
                        {req.isSimulated ? 'Simulated Demo Record' : req.syncedFromOffline ? 'Synced from Offline Queue' : 'Saved in Database'}
                      </span>
                    </div>
                    <h3 className="font-display mt-1 text-lg font-semibold text-[#292522]">{req.emergencyType}</h3>
                    <p className="mt-0.5 text-xs text-[#77716C]">{req.description}</p>
                    <div className="mt-1 text-xs text-[#77716C]">
                      Location: {req.locationText} · Sector: {req.sector} · Logged {formatRelativeTime(req.createdAt)}
                    </div>
                  </div>

                  {isOnline && (req.isSimulated || req.isOwner) && (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={req.assignedTeamId ?? ''}
                        disabled={updatingId === req.id}
                        onChange={(e) => {
                          const teamVal = e.target.value ? Number(e.target.value) : null;
                          handleAdvance(req, req.status === 'received' ? 'team_assigned' : req.status, teamVal);
                        }}
                        className="rounded-md border border-[#E5E4E2] bg-[#FAF9F7] px-2.5 py-1.5 text-xs text-[#292522]"
                      >
                        <option value="">Unassigned team</option>
                        {teams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.code} ({t.name})
                          </option>
                        ))}
                      </select>

                      <select
                        value={req.status}
                        disabled={updatingId === req.id}
                        onChange={(e) => handleAdvance(req, e.target.value as RequestStatus)}
                        className="rounded-md border border-[#B49A86]/55 bg-[#FAF9F7] px-2.5 py-1.5 text-xs text-[#292522]"
                      >
                        {REQUEST_STAGES.map((st) => (
                          <option key={st} value={st}>
                            {statusLabel(st)}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* 5-stage progress rail */}
                <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {REQUEST_STAGES.map((stage, i) => {
                    const active = i <= stageIdx;
                    return (
                      <div
                        key={stage}
                        className={`rounded-lg border px-2.5 py-2 text-[11px] ${
                          active
                            ? 'border-[#B49A86]/55 bg-[#E6E0F0] text-[#292522]'
                            : 'border-[#E5E4E2] bg-[#FAF9F7] text-[#77716C]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-medium">
                          {active && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#8B6F5C]" />}
                          <span className="truncate">{statusLabel(stage)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
