import { useEffect, useState, type FormEvent } from 'react';
import {
  ShieldAlert,
  WifiOff,
  CheckCircle2,
  CloudUpload,
  AlertTriangle,
  RefreshCw,
  Clock,
  XCircle,
  Loader2,
} from 'lucide-react';
import { apiFetch } from '../lib/firebase.ts';
import {
  savePendingSos,
  type PendingSosItem,
} from '../lib/offlineDb.ts';
import {
  REQUEST_STAGES,
  statusLabel,
  severityTextClass,
  formatRelativeTime,
} from '../lib/formatters.ts';
import type {
  EmergencyRequest,
  RequestStatus,
  RescueTeam,
  SelectedLocation,
} from '../types/resqtrix.ts';
import LgdLocationSelector from './LgdLocationSelector.tsx';

interface Props {
  isOnline: boolean;
  defaultLocation: SelectedLocation;
  requests: EmergencyRequest[];
  teams: RescueTeam[];
  pendingSos: PendingSosItem[];
  syncingIds: string[];
  onPendingChange: () => Promise<void>;
  onRequestsRefresh: () => Promise<void>;
  onSyncNow: () => Promise<void>;
  onRetryItem: (item: PendingSosItem) => Promise<void>;
}

const EMERGENCY_TYPES = [
  'Flood Trapped',
  'Medical Emergency',
  'Building Collapse / Damage',
  'Fire / Smoke Hazard',
  'Drinking Water Shortage',
  'Stranded Elderly / Child',
  'Other Urgent Need',
];

function syncBadge(status: PendingSosItem['syncStatus'], isActivelySyncing: boolean) {
  if (isActivelySyncing || status === 'syncing') {
    return {
      label: 'Syncing',
      cls: 'border-[#C9BDDC] bg-[#E6E0F0] text-[#5A4638]',
      Icon: Loader2,
      spin: true,
    };
  }
  if (status === 'synced') {
    return {
      label: 'Synced',
      cls: 'border-[#36856A]/40 bg-[#EEF7F3] text-[#26644E]',
      Icon: CheckCircle2,
      spin: false,
    };
  }
  if (status === 'failed') {
    return {
      label: 'Failed',
      cls: 'border-[#D9534F]/40 bg-[#FDF2F2] text-[#A1332F]',
      Icon: XCircle,
      spin: false,
    };
  }
  return {
    label: 'Pending',
    cls: 'border-[#D69A42]/45 bg-[#FDF7EC] text-[#7D5311]',
    Icon: Clock,
    spin: false,
  };
}

export default function EmergencySosView({
  isOnline,
  defaultLocation,
  requests,
  teams,
  pendingSos,
  syncingIds,
  onPendingChange,
  onRequestsRefresh,
  onSyncNow,
  onRetryItem,
}: Props) {
  const [emergencyType, setEmergencyType] = useState(EMERGENCY_TYPES[0]);
  const [severity, setSeverity] = useState<'low' | 'moderate' | 'high' | 'critical'>('high');
  const [location, setLocation] = useState<SelectedLocation>(defaultLocation);
  const [locationText, setLocationText] = useState('');
  const [peopleAffected, setPeopleAffected] = useState<string>('1');
  const [description, setDescription] = useState('');
  const [contactInfo, setContactInfo] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [trackerError, setTrackerError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<{
    id: string;
    syncState: 'synced' | 'pending' | 'failed';
    message: string;
  } | null>(null);

  useEffect(() => {
    setLocation(defaultLocation);
  }, [
    defaultLocation.state,
    defaultLocation.stateCode,
    defaultLocation.district,
    defaultLocation.districtCode,
    defaultLocation.taluka,
    defaultLocation.subdistrictCode,
    defaultLocation.city,
  ]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setReceipt(null);

    if (!location.state || !location.district || !location.city) {
      setError('Please select State, District, and City.');
      return;
    }
    if (locationText.trim().length < 2) {
      setError('Please enter specific location details or a nearby landmark.');
      return;
    }
    const count = Number.parseInt(peopleAffected, 10);
    if (!Number.isFinite(count) || count < 1 || count > 100000) {
      setError('Number of people affected must be between 1 and 100,000.');
      return;
    }
    if (description.trim().length < 5) {
      setError('Please describe the emergency (at least 5 characters).');
      return;
    }

    setSubmitting(true);
    const localId = `LOC-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    const nowIso = new Date().toISOString();

    const payload = {
      emergencyType,
      severity,
      description: description.trim(),
      locationText: locationText.trim(),
      sector: 'Central Sector',
      state: location.state,
      district: location.district,
      taluka: location.taluka ?? '',
      city: location.city,
      peopleAffected: count,
      contactInfo: contactInfo.trim(),
    };

    const item: PendingSosItem = {
      localId,
      payload,
      createdAt: nowIso,
      updatedAt: nowIso,
      syncStatus: isOnline ? 'syncing' : 'pending',
    };

    try {
      await savePendingSos(item);
      await onPendingChange();

      if (isOnline) {
        try {
          const res = await apiFetch('/api/emergency-requests', {
            method: 'POST',
            body: JSON.stringify({
              ...payload,
              syncedFromOffline: false,
              clientLocalId: localId,
            }),
          });
          const data = await res.json();
          if (res.ok && data.request?.requestCode) {
            await savePendingSos({
              ...item,
              syncStatus: 'synced',
              serverRequestCode: data.request.requestCode,
              updatedAt: new Date().toISOString(),
              lastError: undefined,
            });
            await onPendingChange();
            await onRequestsRefresh();
            setReceipt({
              id: data.request.requestCode,
              syncState: 'synced',
              message:
                'RESQTRIX is not currently connected to government emergency dispatch services. Submitting an SOS records a request within this application and does not dispatch rescue assistance. For immediate emergencies in India, call 112.',
            });
            setDescription('');
            setLocationText('');
            setContactInfo('');
            setPeopleAffected('1');
            return;
          }
          throw new Error(data.error || 'Server returned an error.');
        } catch (netErr) {
          const errMsg = netErr instanceof Error ? netErr.message : 'Unable to reach backend server.';
          await savePendingSos({
            ...item,
            syncStatus: 'failed',
            lastError: errMsg,
            updatedAt: new Date().toISOString(),
          });
          await onPendingChange();
          setReceipt({
            id: localId,
            syncState: 'failed',
            message:
              'Saved locally on this device, but syncing to the server failed. It has NOT been sent to rescue services. You can retry when connected.',
          });
          setDescription('');
          setLocationText('');
          setContactInfo('');
          setPeopleAffected('1');
          return;
        }
      }

      setReceipt({
        id: localId,
        syncState: 'pending',
        message:
          'You are offline. This SOS request is saved locally on this device and has NOT been sent to rescue services. It will sync automatically to the database when connectivity returns.',
      });
      setDescription('');
      setLocationText('');
      setContactInfo('');
      setPeopleAffected('1');
    } catch {
      setError('Could not save request locally. Check that browser storage (IndexedDB) is enabled.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdvanceStatus = async (
    req: EmergencyRequest,
    nextStatus: RequestStatus,
    assignedTeamId?: number | null,
  ) => {
    setUpdatingId(req.id);
    setTrackerError(null);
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
      await onRequestsRefresh();
    } catch (err) {
      setTrackerError(err instanceof Error ? err.message : 'Status update failed.');
    } finally {
      setUpdatingId(null);
    }
  };

  const unsyncedCount = pendingSos.filter(
    (p) => p.syncStatus === 'pending' || p.syncStatus === 'pending_local' || p.syncStatus === 'failed',
  ).length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#8B6F5C] md:text-3xl">SOS Requests</h1>
        <p className="mt-1 text-sm text-[#77716C]">
          Submit an offline-ready emergency record and track local sync and simulated response workflow stages.
        </p>
      </div>

      {/* Exact required honest emergency dispatch disclaimer */}
      <div className="flex items-start gap-3 rounded-xl border border-[#D69A42]/50 bg-[#FDF7EC] p-4 text-xs text-[#7D5311]">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D69A42]" />
        <div className="leading-relaxed">
          RESQTRIX is not currently connected to government emergency dispatch services. Submitting an SOS records a request within this application and does not dispatch rescue assistance. For immediate emergencies in India, call <span className="font-mono font-bold text-[#292522]">112</span>.
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* SOS Form */}
        <form onSubmit={handleSubmit} className="rq-panel space-y-4 rounded-xl p-5 xl:col-span-7" noValidate>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#292522]">New SOS Request</h2>
            <ShieldAlert className="h-5 w-5 text-[#D9534F]" />
          </div>

          {!isOnline && (
            <div className="flex items-center gap-2 rounded-lg border border-[#D69A42]/45 bg-[#FDF7EC] px-3 py-2 text-xs text-[#7D5311]">
              <WifiOff className="h-4 w-4 shrink-0 text-[#D69A42]" />
              <span>Offline: Request will be saved on this device only and is NOT sent to rescue services.</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#77716C]">Emergency Type *</label>
              <select
                value={emergencyType}
                onChange={(e) => setEmergencyType(e.target.value)}
                className="rq-input w-full rounded-lg px-3 py-2 text-sm"
                required
              >
                {EMERGENCY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#77716C]">Severity *</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as typeof severity)}
                className="rq-input w-full rounded-lg px-3 py-2 text-sm"
                required
              >
                <option value="low">Low</option>
                <option value="moderate">Moderate</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#77716C]">People Affected *</label>
              <input
                type="number"
                min={1}
                max={100000}
                value={peopleAffected}
                onChange={(e) => setPeopleAffected(e.target.value)}
                className="rq-input w-full rounded-lg px-3 py-2 font-mono text-sm tabular-nums"
                required
              />
            </div>
          </div>

          <div className="rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] p-3">
            <div className="mb-2 text-xs font-semibold text-[#8B6F5C]">Location (Required — LGD Directory) *</div>
            <LgdLocationSelector value={location} onChange={setLocation} isOnline={isOnline} compact />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#77716C]">Location Details / Landmark *</label>
            <input
              type="text"
              placeholder="e.g., Building name, street, or nearest landmark"
              value={locationText}
              onChange={(e) => setLocationText(e.target.value)}
              className="rq-input w-full rounded-lg px-3 py-2 text-sm"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#77716C]">Description *</label>
            <textarea
              rows={3}
              placeholder="Describe the situation, injuries, water level, or immediate needs..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="rq-input w-full rounded-lg px-3 py-2 text-sm"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[#77716C]">Contact Information (Optional, kept private)</label>
            <input
              type="text"
              placeholder="Phone number or alternate contact"
              value={contactInfo}
              onChange={(e) => setContactInfo(e.target.value)}
              className="rq-input w-full rounded-lg px-3 py-2 text-sm"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-[#D9534F]/40 bg-[#FDF2F2] p-3 text-xs text-[#A1332F]">
              {error}
            </div>
          )}

          {receipt && (
            <div
              className={`rounded-lg border p-4 text-xs ${
                receipt.syncState === 'synced'
                  ? 'border-[#36856A]/40 bg-[#EEF7F3] text-[#26644E]'
                  : receipt.syncState === 'failed'
                    ? 'border-[#D9534F]/40 bg-[#FDF2F2] text-[#A1332F]'
                    : 'border-[#D69A42]/45 bg-[#FDF7EC] text-[#7D5311]'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                {receipt.syncState === 'synced' ? (
                  <CheckCircle2 className="h-4 w-4 text-[#36856A]" />
                ) : receipt.syncState === 'failed' ? (
                  <XCircle className="h-4 w-4 text-[#D9534F]" />
                ) : (
                  <WifiOff className="h-4 w-4 text-[#D69A42]" />
                )}
                <span>
                  Confirmation Request ID: <span className="font-mono">{receipt.id}</span>
                </span>
              </div>
              <p className="mt-1.5 leading-relaxed">{receipt.message}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[#D9534F] px-4 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#C1413D] disabled:opacity-60"
          >
            {submitting
              ? 'Saving Request...'
              : isOnline
                ? 'Save & Submit SOS Request'
                : 'Save SOS Request Locally (Offline)'}
          </button>
        </form>

        {/* Local Device Sync Status Queue */}
        <div className="rq-panel flex flex-col rounded-xl p-5 xl:col-span-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#292522]">Local Sync Status</h2>
              <p className="text-xs text-[#77716C]">IndexedDB requests on this device</p>
            </div>
            <button
              type="button"
              onClick={onSyncNow}
              disabled={!isOnline || unsyncedCount === 0}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#C9BDDC] bg-[#E6E0F0] px-3 py-1.5 text-xs font-semibold text-[#292522] transition-colors hover:bg-[#DCD3EA] disabled:opacity-40"
            >
              <CloudUpload className="h-3.5 w-3.5 text-[#8B6F5C]" />
              Sync Pending ({unsyncedCount})
            </button>
          </div>

          {pendingSos.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-[#E5E4E2] bg-[#FAF9F7] p-8 text-center">
              <CheckCircle2 className="h-8 w-8 text-[#36856A]/75" />
              <p className="mt-2 text-sm font-medium text-[#77716C]">No requests stored on this device yet</p>
              <p className="mt-1 text-xs text-[#77716C]/85">
                Submit an SOS request to see its Pending, Syncing, Synced, or Failed status here.
              </p>
            </div>
          ) : (
            <div className="max-h-[460px] space-y-3 overflow-y-auto pr-1">
              {pendingSos.map((item) => {
                const badge = syncBadge(item.syncStatus, syncingIds.includes(item.localId));
                const BadgeIcon = badge.Icon;
                const canRetry =
                  isOnline &&
                  (item.syncStatus === 'pending' ||
                    item.syncStatus === 'pending_local' ||
                    item.syncStatus === 'failed');
                return (
                  <div
                    key={item.localId}
                    className="rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#8B6F5C]">
                        {item.serverRequestCode || item.localId}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-medium ${badge.cls}`}
                      >
                        <BadgeIcon className={`h-3 w-3 ${badge.spin ? 'animate-spin' : ''}`} />
                        {badge.label}
                      </span>
                    </div>
                    <div className="mt-1.5 font-medium text-[#292522]">
                      {item.payload.emergencyType} ({item.payload.severity}) · {item.payload.peopleAffected} affected
                    </div>
                    <div className="mt-0.5 text-[#77716C]">
                      {item.payload.city ? `${item.payload.city}, ${item.payload.state} — ` : ''}
                      {item.payload.locationText}
                    </div>
                    {item.syncStatus === 'pending' || item.syncStatus === 'pending_local' ? (
                      <div className="mt-1 font-medium text-[#B87A1E]">
                        Saved locally on this device — not sent to rescue services.
                      </div>
                    ) : null}
                    {item.lastError && (
                      <div className="mt-1 text-[#A1332F]">Sync error: {item.lastError}</div>
                    )}
                    <div className="mt-2 flex items-center justify-between">
                      <span className="font-mono text-[10px] text-[#77716C]">
                        {formatRelativeTime(item.createdAt)}
                      </span>
                      {canRetry && (
                        <button
                          type="button"
                          onClick={() => onRetryItem(item)}
                          className="inline-flex items-center gap-1 rounded border border-[#8B6F5C]/35 bg-white px-2 py-1 text-[11px] font-medium text-[#8B6F5C] hover:bg-[#F2EFF7]"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Retry Sync
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Stored Requests & Workflow Tracker */}
      <div className="rq-panel rounded-xl p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#292522]">Database SOS Records &amp; Status</h2>
            <p className="text-xs text-[#77716C]">
              Simulated workflow tracking stages stored in PostgreSQL (no live GPS tracking)
            </p>
          </div>
          <button
            type="button"
            onClick={onRequestsRefresh}
            disabled={!isOnline}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E4E2] bg-white px-3 py-1.5 text-xs font-medium text-[#292522] hover:border-[#B49A86] hover:bg-[#F2EFF7] disabled:opacity-40"
          >
            <RefreshCw className="h-3.5 w-3.5 text-[#8B6F5C]" />
            Refresh
          </button>
        </div>

        {trackerError && (
          <div className="mb-3 rounded-lg border border-[#D9534F]/40 bg-[#FDF2F2] px-3 py-2 text-xs text-[#A1332F]">
            {trackerError}
          </div>
        )}

        {requests.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#E5E4E2] bg-[#FAF9F7] p-8 text-center text-sm text-[#77716C]">
            No SOS requests loaded yet.
          </div>
        ) : (
          <div className="space-y-3">
            {requests.map((req) => {
              const stageIdx = Math.max(0, REQUEST_STAGES.indexOf(req.status));
              const locParts = [req.city, req.taluka, req.district, req.state].filter(Boolean).join(', ');
              return (
                <div key={req.id} className="rounded-xl border border-[#E5E4E2] bg-[#FAF9F7] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-[#8B6F5C]">{req.requestCode}</span>
                        <span className="text-[#B49A86]">·</span>
                        <span className={`font-semibold uppercase ${severityTextClass(req.severity)}`}>
                          {req.severity}
                        </span>
                        <span className="text-[#B49A86]">·</span>
                        <span className="text-[#77716C]">
                          {req.isSimulated
                            ? 'Simulated Demo Record'
                            : req.syncedFromOffline
                              ? 'Synced from Offline Queue'
                              : 'Saved in Database'}
                        </span>
                      </div>
                      <h3 className="font-display mt-1 text-base font-semibold text-[#292522]">
                        {req.emergencyType}
                        {req.peopleAffected ? ` · ${req.peopleAffected} affected` : ''}
                      </h3>
                      <p className="mt-0.5 text-xs text-[#77716C]">{req.description}</p>
                      <div className="mt-1 text-xs text-[#77716C]">
                        {locParts ? `${locParts} — ` : ''}
                        {req.locationText} · {formatRelativeTime(req.createdAt)}
                      </div>
                    </div>

                    {isOnline && (req.isSimulated || req.isOwner) && (
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={req.assignedTeamId ?? ''}
                          disabled={updatingId === req.id}
                          onChange={(e) => {
                            const teamVal = e.target.value ? Number(e.target.value) : null;
                            handleAdvanceStatus(
                              req,
                              req.status === 'received' ? 'team_assigned' : req.status,
                              teamVal,
                            );
                          }}
                          className="rq-input rounded-md px-2.5 py-1.5 text-xs"
                          aria-label="Assign demo rescue team"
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
                          onChange={(e) => handleAdvanceStatus(req, e.target.value as RequestStatus)}
                          className="rq-input rounded-md border-[#8B6F5C]/45 px-2.5 py-1.5 text-xs"
                          aria-label="Update workflow stage"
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

                  <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                    {REQUEST_STAGES.map((stage, i) => {
                      const active = i <= stageIdx;
                      return (
                        <div
                          key={stage}
                          className={`rounded-md border px-2 py-1.5 text-[11px] font-medium ${
                            active
                              ? 'border-[#C9BDDC] bg-[#E6E0F0] text-[#292522]'
                              : 'border-[#E5E4E2] bg-white text-[#77716C]'
                          }`}
                        >
                          {statusLabel(stage)}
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
    </div>
  );
}
