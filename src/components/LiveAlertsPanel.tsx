import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ExternalLink, Radio, RefreshCw } from 'lucide-react';
import type { FeedStatus, LiveAlertFeedSummary, LiveAlertItem, SelectedLocation } from '../types/resqtrix.ts';
import { formatRelativeTime } from '../lib/formatters.ts';

interface Props {
  selectedLocation: SelectedLocation;
  isOnline: boolean;
  maxAlerts?: number;
}

function statusTextClass(status: FeedStatus) {
  switch (status) {
    case 'LIVE':
      return 'text-[#36856A]';
    case 'DELAYED':
      return 'text-[#B87A1E]';
    case 'STALE':
      return 'text-[#B87A1E]';
    default:
      return 'text-[#D9534F]';
  }
}

export default function LiveAlertsPanel({ selectedLocation, isOnline, maxAlerts = 6 }: Props) {
  const [feeds, setFeeds] = useState<LiveAlertFeedSummary[]>([]);
  const [matchingAlerts, setMatchingAlerts] = useState<LiveAlertItem[]>([]);
  const [allAlerts, setAllAlerts] = useState<LiveAlertItem[]>([]);
  const [scope, setScope] = useState<'area' | 'india'>('area');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (refresh = false) => {
      if (!isOnline) {
        setError('Offline — cannot poll official live alert feeds.');
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (selectedLocation.state) params.set('state', selectedLocation.state);
        if (selectedLocation.district) params.set('district', selectedLocation.district);
        if (refresh) params.set('refresh', '1');
        const res = await fetch(`/api/live-alerts?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to fetch official alerts.');
        setFeeds((data.feeds as LiveAlertFeedSummary[]) ?? []);
        setMatchingAlerts((data.matchingAlerts as LiveAlertItem[]) ?? []);
        setAllAlerts((data.allAlerts as LiveAlertItem[]) ?? []);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Live alert feed unavailable.');
      } finally {
        setLoading(false);
      }
    },
    [isOnline, selectedLocation.state, selectedLocation.district],
  );

  useEffect(() => {
    load(false);
    const id = window.setInterval(() => load(false), 5 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [load]);

  const list = scope === 'area' ? matchingAlerts : allAlerts;

  return (
    <div className="rq-panel flex flex-col rounded-xl p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-[#8B6F5C]" />
            <h2 className="font-display text-lg font-semibold text-[#292522]">Official Live Alert Feeds</h2>
          </div>
          <p className="mt-0.5 text-xs text-[#77716C]">
            Real status of India disaster feeds — no fabricated alerts
          </p>
        </div>
        <button
          type="button"
          onClick={() => load(true)}
          disabled={loading || !isOnline}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] px-2.5 py-1.5 text-[11px] font-medium text-[#292522] transition-colors hover:border-[#8B6F5C]/50 disabled:opacity-45"
        >
          <RefreshCw className={`h-3 w-3 text-[#8B6F5C] ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Honest Feed Health Rows */}
      <div className="divide-y divide-[#E5E4E2] rounded-lg border border-[#E5E4E2] bg-[#FAF9F7]">
        {feeds.map((f) => (
          <div key={f.id} className="px-3 py-2.5 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <a
                href={f.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[#292522] transition-colors hover:text-[#8B6F5C]"
              >
                {f.name}
                <ExternalLink className="h-2.5 w-2.5 text-[#77716C]" />
              </a>
              <span className={`font-mono text-[10px] font-semibold ${statusTextClass(f.status)}`}>
                {f.status}
              </span>
            </div>
            <div className="mt-1 leading-snug text-[#77716C]">
              {f.message}
              {f.lastSuccessfulUpdate && (
                <span className="ml-1 font-mono text-[#77716C]/80">
                  ({formatRelativeTime(f.lastSuccessfulUpdate)})
                </span>
              )}
            </div>
          </div>
        ))}
      </div>

      {error && (
        <div className="mt-3 rounded-lg border border-[#D69A42]/40 bg-[#FDF7EC] px-3 py-2 text-xs text-[#7D5311]">
          {error}
        </div>
      )}

      {/* Segmented Scope Toggle */}
      <div className="mt-4 mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] p-1 text-[11px]">
          <button
            type="button"
            onClick={() => setScope('area')}
            className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
              scope === 'area'
                ? 'bg-[#8B6F5C] text-white'
                : 'text-[#77716C] hover:text-[#292522]'
            }`}
          >
            {selectedLocation.state || 'Selected Area'} ({matchingAlerts.length})
          </button>
          <button
            type="button"
            onClick={() => setScope('india')}
            className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
              scope === 'india'
                ? 'bg-[#8B6F5C] text-white'
                : 'text-[#77716C] hover:text-[#292522]'
            }`}
          >
            All India ({allAlerts.length})
          </button>
        </div>
      </div>

      {/* Real NDMA SACHET Alerts */}
      <div className="max-h-[340px] flex-1 space-y-2.5 overflow-y-auto pr-0.5">
        {list.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#E5E4E2] bg-[#FAF9F7] p-4 text-center text-xs text-[#77716C]">
            {loading
              ? 'Checking official NDMA SACHET CAP 1.2 feed...'
              : scope === 'area'
                ? `No matching active NDMA SACHET alerts found in the latest feed for ${selectedLocation.district || selectedLocation.state || 'this location'}.`
                : 'No official alerts returned right now.'}
          </div>
        ) : (
          list.slice(0, maxAlerts).map((a) => (
            <div
              key={a.identifier}
              className="rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] p-3 text-xs transition-colors hover:border-[#B49A86]"
            >
              <div className="flex items-center justify-between gap-2 text-[10px]">
                <span className="inline-flex items-center gap-1 font-semibold uppercase text-[#D9534F]">
                  <AlertTriangle className="h-3 w-3" />
                  {a.severity} · {a.event}
                </span>
                <span className="font-mono text-[#77716C]">{a.urgency}</span>
              </div>
              <div className="mt-1 font-semibold text-[#292522]">{a.headline}</div>
              {a.areaDesc && <div className="mt-0.5 text-[11px] font-medium text-[#8B6F5C]">{a.areaDesc}</div>}
              {a.description && (
                <p className="mt-1 line-clamp-3 text-[11px] leading-snug text-[#77716C]">
                  {a.description}
                </p>
              )}
              {a.instruction && (
                <div className="mt-1.5 rounded border border-[#D69A42]/35 bg-[#FDF7EC] px-2 py-1 text-[11px] text-[#7D5311]">
                  <span className="font-semibold">Official Instruction:</span> {a.instruction}
                </div>
              )}
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[10px] text-[#77716C]">
                <span>Sender: {a.sender}</span>
                <a
                  href={a.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#8B6F5C] hover:text-[#292522]"
                >
                  CAP 1.2 XML
                  <ExternalLink className="h-2.5 w-2.5" />
                </a>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
