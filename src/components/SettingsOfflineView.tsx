import { useEffect, useState } from 'react';
import { Wifi, WifiOff, CloudUpload, Trash2, LogIn, LogOut, ShieldCheck } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AuditLogItem, UserProfile } from '../types/resqtrix.ts';
import { apiFetch, signInWithGoogle, logOut } from '../lib/firebase.ts';
import {
  clearAllOfflineCache,
  listLocalReports,
  type PendingSosItem,
  type SavedReportItem,
} from '../lib/offlineDb.ts';
import { formatRelativeTime } from '../lib/formatters.ts';

interface Props {
  user: User | null;
  profile: UserProfile | null;
  isOnline: boolean;
  backendStatus?: 'checking' | 'connected' | 'unavailable';
  simulatedOffline: boolean;
  onToggleSimulatedOffline: () => void;
  lastSyncAt: string | null;
  pendingSos: PendingSosItem[];
  onSyncNow: () => Promise<void>;
  onRefresh: () => Promise<void>;
}

export default function SettingsOfflineView({
  user,
  profile,
  isOnline,
  backendStatus = 'checking',
  simulatedOffline,
  onToggleSimulatedOffline,
  lastSyncAt,
  pendingSos,
  onSyncNow,
  onRefresh,
}: Props) {
  const [reports, setReports] = useState<SavedReportItem[]>([]);
  const [audits, setAudits] = useState<AuditLogItem[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    listLocalReports().then(setReports);
  }, []);

  useEffect(() => {
    if (user && isOnline) {
      apiFetch('/api/audit-logs')
        .then((r) => (r.ok ? r.json() : { auditLogs: [] }))
        .then((d) => setAudits(d.auditLogs ?? []))
        .catch(() => setAudits([]));
    } else {
      setAudits([]);
    }
  }, [user, isOnline]);

  const handleClearCache = async () => {
    await clearAllOfflineCache();
    setReports([]);
    setNotice('Offline cached snapshots and saved reports cleared. Pending SOS queue was preserved for safety.');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#292522] md:text-3xl">Settings &amp; Offline Data</h1>
        <p className="mt-1 text-sm text-[#77716C]">
          Manage offline simulation mode, IndexedDB sync queue, account authentication, and activity audit logs.
        </p>
      </div>

      {notice && (
        <div className="rounded-lg border border-[#B49A86]/55 bg-[#E6E0F0] px-4 py-3 text-xs text-[#292522]">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Connectivity & Offline Controls */}
        <div className="rq-panel space-y-4 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#292522]">Offline-First Mode</h2>
            {isOnline ? <Wifi className="h-5 w-5 text-[#36856A]" /> : <WifiOff className="h-5 w-5 text-[#D69A42]" />}
          </div>

          <div className="space-y-2 text-xs text-[#77716C]">
            <div className="flex justify-between border-b border-[#E5E4E2] pb-2">
              <span className="text-[#77716C]">Internet Status</span>
              <span className={isOnline ? 'font-semibold text-[#36856A]' : 'font-semibold text-[#D69A42]'}>
                {isOnline ? 'ONLINE' : 'OFFLINE'}
              </span>
            </div>
            <div className="flex justify-between border-b border-[#E5E4E2] pb-2">
              <span className="text-[#77716C]">Backend / API Status</span>
              <span
                className={
                  backendStatus === 'connected'
                    ? 'font-semibold text-[#36856A]'
                    : backendStatus === 'checking'
                      ? 'font-semibold text-[#77716C]'
                      : 'font-semibold text-[#B87A1E]'
                }
              >
                {backendStatus === 'connected'
                  ? 'CONNECTED'
                  : backendStatus === 'checking'
                    ? 'CHECKING…'
                    : 'UNAVAILABLE'}
              </span>
            </div>
            <div className="flex justify-between border-b border-[#E5E4E2] pb-2">
              <span className="text-[#77716C]">Last Successful Sync</span>
              <span className="font-mono text-[#292522]">{lastSyncAt ? formatRelativeTime(lastSyncAt) : 'Not synced yet'}</span>
            </div>
            <div className="flex justify-between border-b border-[#E5E4E2] pb-2">
              <span className="text-[#77716C]">Pending Local SOS Requests</span>
              <span className="font-mono text-[#B87A1E] tabular-nums">{pendingSos.length}</span>
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] p-3 text-xs">
            <span className="text-[#292522]">Simulate Offline Mode (for hackathon testing)</span>
            <input
              type="checkbox"
              checked={simulatedOffline}
              onChange={onToggleSimulatedOffline}
              className="h-4 w-4 accent-amber-400"
            />
          </label>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onSyncNow}
              disabled={!isOnline}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B6F5C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#765D4C] disabled:opacity-40"
            >
              <CloudUpload className="h-3.5 w-3.5" />
              Sync Now
            </button>
            <button
              type="button"
              onClick={onRefresh}
              disabled={!isOnline}
              className="rounded-lg border border-[#E5E4E2] bg-white px-3.5 py-2 text-xs font-medium text-[#292522] hover:border-[#B49A86] disabled:opacity-40"
            >
              Refresh Snapshot
            </button>
            <button
              type="button"
              onClick={handleClearCache}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9534F]/40 bg-[#FDF2F2] px-3.5 py-2 text-xs font-medium text-[#A1332F] hover:bg-[#FDF2F2]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Non-SOS Cache
            </button>
          </div>
        </div>

        {/* Account & Access Control */}
        <div className="rq-panel space-y-4 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#292522]">Operator Account</h2>
            <ShieldCheck className="h-5 w-5 text-[#8B6F5C]" />
          </div>

          {user ? (
            <div className="space-y-3 text-xs">
              <div className="rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] p-3.5">
                <div className="text-sm font-semibold text-[#292522]">{profile?.displayName || user.displayName || 'Operator'}</div>
                <div className="mt-0.5 text-[#77716C]">{user.email}</div>
                <div className="mt-2 font-mono text-[#8B6F5C]">
                  Role: {profile?.role ?? 'operator'} · {profile?.organization ?? 'RESQTRIX Network'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => logOut()}
                className="inline-flex items-center gap-2 rounded-lg border border-[#E5E4E2] bg-white px-4 py-2 text-xs font-medium text-[#292522] hover:bg-[#F2EFF7]"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          ) : (
            <div className="space-y-3 text-xs text-[#77716C]">
              <p>
                Sign in with Google to access private SOS history, command operator triage actions, delete crisis events, and inspect activity audit logs.
              </p>
              <button
                type="button"
                onClick={() => signInWithGoogle().catch(() => {})}
                className="inline-flex items-center gap-2 rounded-lg bg-[#8B6F5C] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#765D4C]"
              >
                <LogIn className="h-4 w-4" />
                Sign In with Google
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Saved Local Reports */}
      <div className="rq-panel rounded-xl p-5">
        <h2 className="font-display mb-3 text-lg font-semibold text-[#292522]">Locally Saved Reports (IndexedDB)</h2>
        {reports.length === 0 ? (
          <p className="text-xs text-[#77716C]">
            AI Crisis Brain assessments and What-If simulations you run are automatically saved here for offline review.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {reports.map((rep) => (
              <div key={rep.id} className="rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] p-3 text-xs">
                <div className="text-[#8B6F5C] capitalize">{rep.kind.replace('_', ' ')}</div>
                <div className="mt-1 font-medium text-[#292522]">{rep.title}</div>
                <div className="mt-1 font-mono text-[11px] text-[#77716C]">{formatRelativeTime(rep.savedAt)}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Audit Logs */}
      {user && (
        <div className="rq-panel rounded-xl p-5">
          <h2 className="font-display mb-3 text-lg font-semibold text-[#292522]">Recent Database Audit Logs</h2>
          {audits.length === 0 ? (
            <p className="text-xs text-[#77716C]">No recent audit logs available for this account.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5E4E2] text-[#77716C]">
                    <th className="py-2 pr-4 font-medium">Action</th>
                    <th className="py-2 pr-4 font-medium">Entity</th>
                    <th className="py-2 pr-4 font-medium">Role</th>
                    <th className="py-2 text-right font-medium">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5E4E2]">
                  {audits.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2 pr-4 font-mono text-[#8B6F5C]">{log.action}</td>
                      <td className="py-2 pr-4 text-[#77716C]">
                        {log.entityType} ({log.entityId})
                      </td>
                      <td className="py-2 pr-4 text-[#77716C]">{log.actorRole}</td>
                      <td className="py-2 text-right font-mono text-[#77716C]">{formatRelativeTime(log.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
