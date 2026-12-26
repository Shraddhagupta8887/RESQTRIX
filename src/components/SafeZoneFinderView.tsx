import { useState, useMemo } from 'react';
import { Search, AlertTriangle, MapPin } from 'lucide-react';
import type { SafeLocation } from '../types/resqtrix.ts';
import { formatRelativeTime, isStaleVerification, locationStatusClass } from '../lib/formatters.ts';

interface Props {
  locations: SafeLocation[];
}

export default function SafeZoneFinderView({ locations }: Props) {
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | SafeLocation['locationType']>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return locations.filter((l) => {
      if (typeFilter !== 'all' && l.locationType !== typeFilter) return false;
      if (!q) return true;
      return (
        l.name.toLowerCase().includes(q) ||
        l.sector.toLowerCase().includes(q) ||
        l.address.toLowerCase().includes(q)
      );
    });
  }, [locations, query, typeFilter]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#292522] md:text-3xl">Safe Zone Finder</h1>
        <p className="mt-1 text-sm text-[#77716C]">
          Offline-cached shelters, hospitals, assembly points, and relief centres. Distance is omitted when real GPS coordinates are unavailable.
        </p>
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-[#D69A42]/45 bg-[#FDF7EC] p-3.5 text-xs text-[#7D5311]">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D69A42]" />
        <span>
          Sample hackathon directory. RESQTRIX never guarantees that a location is currently safe or open — always verify with local authorities before travel.
        </span>
      </div>

      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#77716C]" />
          <input
            type="text"
            placeholder="Search by name or sector..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] py-2 pl-9 pr-3 text-sm text-[#292522] placeholder-[#77716C]/75 focus:border-[#8B6F5C] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E5E4E2] bg-white p-1">
          {(
            [
              ['all', 'All'],
              ['shelter', 'Shelters'],
              ['hospital', 'Hospitals'],
              ['assembly', 'Assembly'],
              ['relief_centre', 'Relief'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTypeFilter(key)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                typeFilter === key
                  ? 'bg-[#E6E0F0] text-[#292522]'
                  : 'text-[#77716C] hover:text-[#292522]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rq-panel rounded-xl p-10 text-center text-sm text-[#77716C]">
          No locations match your current search or filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((loc) => {
            const stale = isStaleVerification(loc.lastVerifiedAt) || loc.status === 'unverified';
            return (
              <div key={loc.id} className="rq-panel rounded-xl p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs text-[#77716C] capitalize">
                      {loc.locationType.replace('_', ' ')} · {loc.sector}
                    </div>
                    <h3 className="font-display mt-0.5 text-lg font-semibold text-[#292522]">{loc.name}</h3>
                  </div>
                  <span className={`text-xs font-semibold uppercase ${locationStatusClass(loc.status)}`}>
                    {loc.status}
                  </span>
                </div>

                <div className="mt-2 flex items-center gap-1.5 text-xs text-[#77716C]">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#77716C]" />
                  <span>{loc.address}</span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#E5E4E2] pt-3 text-xs">
                  <div>
                    <div className="text-[#77716C]">Available Capacity</div>
                    <div className="font-mono text-sm font-semibold text-[#292522] tabular-nums">
                      {loc.availableCapacity.toLocaleString()} / {loc.totalCapacity.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#77716C]">Last Verified</div>
                    <div className={`font-mono text-sm ${stale ? 'text-[#D69A42]' : 'text-[#292522]'}`}>
                      {formatRelativeTime(loc.lastVerifiedAt)}
                    </div>
                  </div>
                </div>

                <div className="mt-3 text-xs text-[#77716C]">
                  Services: {loc.resourcesSummary.join(' · ')}
                </div>

                {stale && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#D69A42]/45 bg-[#FDF7EC] p-2.5 text-[11px] text-[#7D5311]">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>Warning: Verification is outdated or unverified. Do not assume this site is safe or accepting people.</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
