import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Info, Search, X } from 'lucide-react';
import type { LgdMeta, SelectedLocation } from '../types/resqtrix.ts';

interface Props {
  value: SelectedLocation;
  onChange: (next: SelectedLocation) => void;
  compact?: boolean;
  isOnline?: boolean;
}

interface StateOpt {
  code: string;
  name: string;
  kind: 'State' | 'UT';
  districtCount: number;
}

interface DistrictOpt {
  code: string;
  name: string;
  stateCode: string;
  stateName: string;
  subdistrictCount: number;
  cityCount: number;
}

interface SubdistrictOpt {
  code: string;
  name: string;
  cityCount: number;
  cities: string[];
}

interface CityOpt {
  name: string;
  isTalukaHqFallback?: boolean;
  note?: string;
}

interface GlobalSearchResult {
  level: 'state' | 'district' | 'subdistrict' | 'city';
  label: string;
  stateCode: string;
  stateName: string;
  districtCode?: string;
  districtName?: string;
  subdistrictCode?: string;
  subdistrictName?: string;
  cityName?: string;
}

function SearchableSelect({
  label,
  value,
  placeholder,
  disabled,
  loading,
  options,
  onSelect,
}: {
  label: string;
  value: string;
  placeholder: string;
  disabled?: boolean;
  loading?: boolean;
  options: Array<{ key: string; label: string; sub?: string }>;
  onSelect: (key: string, label: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.sub && o.sub.toLowerCase().includes(q)),
    );
  }, [options, query]);

  return (
    <div ref={boxRef} className="relative min-w-0">
      <label className="mb-1 block text-[11px] font-medium text-[#77716C]">{label}</label>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          setQuery('');
          setOpen((v) => !v);
        }}
        className="rq-input flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs disabled:cursor-not-allowed disabled:opacity-60"
      >
        <span className={`truncate ${value ? 'text-[#292522]' : 'text-[#9B958F]'}`}>
          {loading ? 'Loading...' : value || placeholder}
        </span>
        <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-[#77716C] transition-transform ${open ? 'rotate-180 text-[#8B6F5C]' : ''}`} />
      </button>

      {open && !disabled && (
        <div className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-lg border border-[#E5E4E2] bg-white shadow-lg">
          <div className="flex items-center gap-2 border-b border-[#E5E4E2] bg-[#FAF9F7] px-2.5 py-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-[#8B6F5C]" />
            <input
              autoFocus
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search A–Z ${label.toLowerCase()}...`}
              className="w-full bg-transparent text-xs text-[#292522] placeholder-[#9B958F] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="text-[#77716C] hover:text-[#292522]"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
          <div className="max-h-56 overflow-y-auto py-1">
            {filtered.length === 0 ? (
              <div className="px-3 py-2.5 text-xs text-[#77716C]">No matches found</div>
            ) : (
              filtered.map((opt) => {
                const selected = opt.label === value;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => {
                      onSelect(opt.key, opt.label);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-[#F2EFF7] ${
                      selected ? 'bg-[#E6E0F0] text-[#292522]' : 'text-[#292522]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium">{opt.label}</div>
                      {opt.sub && <div className="truncate text-[10px] text-[#77716C]">{opt.sub}</div>}
                    </div>
                    {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[#8B6F5C]" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function LgdLocationSelector({
  value,
  onChange,
  compact = false,
  isOnline = true,
}: Props) {
  const [meta, setMeta] = useState<LgdMeta | null>(null);
  const [states, setStates] = useState<StateOpt[]>([]);
  const [districts, setDistricts] = useState<DistrictOpt[]>([]);
  const [subdistricts, setSubdistricts] = useState<SubdistrictOpt[]>([]);
  const [cities, setCities] = useState<CityOpt[]>([]);

  const [loadingStates, setLoadingStates] = useState(false);
  const [loadingDistricts, setLoadingDistricts] = useState(false);
  const [loadingSubdistricts, setLoadingSubdistricts] = useState(false);
  const [loadingCities, setLoadingCities] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [globalQuery, setGlobalQuery] = useState('');
  const [globalResults, setGlobalResults] = useState<GlobalSearchResult[]>([]);
  const [showGlobal, setShowGlobal] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setShowGlobal(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    if (!isOnline) return;
    let active = true;
    setLoadingStates(true);
    setFetchError(null);
    Promise.all([
      fetch('/api/locations/meta').then((r) => (r.ok ? r.json() : null)),
      fetch('/api/locations/states').then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([m, st]) => {
        if (!active) return;
        if (m) setMeta(m as LgdMeta);
        if (st?.states) setStates(st.states as StateOpt[]);
        else setFetchError('Could not load official LGD states list.');
      })
      .catch(() => {
        if (active) setFetchError('Location directory unreachable (offline). Current selection preserved.');
      })
      .finally(() => {
        if (active) setLoadingStates(false);
      });
    return () => {
      active = false;
    };
  }, [isOnline]);

  useEffect(() => {
    if (!isOnline || (!value.stateCode && !value.state)) {
      setDistricts([]);
      return;
    }
    let active = true;
    setLoadingDistricts(true);
    const param = value.stateCode
      ? `stateCode=${encodeURIComponent(value.stateCode)}`
      : `state=${encodeURIComponent(value.state)}`;
    fetch(`/api/locations/districts?${param}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active) return;
        setDistricts((d?.districts as DistrictOpt[]) ?? []);
      })
      .catch(() => {
        if (active) setDistricts([]);
      })
      .finally(() => {
        if (active) setLoadingDistricts(false);
      });
    return () => {
      active = false;
    };
  }, [isOnline, value.stateCode, value.state]);

  useEffect(() => {
    if (!isOnline || (!value.districtCode && !value.district)) {
      setSubdistricts([]);
      return;
    }
    let active = true;
    setLoadingSubdistricts(true);
    const q = value.districtCode
      ? `districtCode=${encodeURIComponent(value.districtCode)}`
      : `district=${encodeURIComponent(value.district)}&state=${encodeURIComponent(value.state)}`;
    fetch(`/api/locations/subdistricts?${q}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active) return;
        setSubdistricts((d?.subdistricts as SubdistrictOpt[]) ?? []);
      })
      .catch(() => {
        if (active) setSubdistricts([]);
      })
      .finally(() => {
        if (active) setLoadingSubdistricts(false);
      });
    return () => {
      active = false;
    };
  }, [isOnline, value.districtCode, value.district, value.state]);

  useEffect(() => {
    if (!isOnline || (!value.districtCode && !value.district)) {
      setCities([]);
      return;
    }
    let active = true;
    setLoadingCities(true);
    const params = new URLSearchParams();
    if (value.districtCode) params.set('districtCode', value.districtCode);
    else params.set('district', value.district);
    if (value.state) params.set('state', value.state);
    if (value.subdistrictCode) params.set('subdistrictCode', value.subdistrictCode);
    else if (value.taluka) params.set('taluka', value.taluka);

    fetch(`/api/locations/cities?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active) return;
        setCities((d?.cities as CityOpt[]) ?? []);
      })
      .catch(() => {
        if (active) setCities([]);
      })
      .finally(() => {
        if (active) setLoadingCities(false);
      });
    return () => {
      active = false;
    };
  }, [isOnline, value.districtCode, value.district, value.state, value.subdistrictCode, value.taluka]);

  useEffect(() => {
    if (!isOnline || globalQuery.trim().length < 2) {
      setGlobalResults([]);
      return;
    }
    const id = window.setTimeout(() => {
      fetch(`/api/locations/search?q=${encodeURIComponent(globalQuery.trim())}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => setGlobalResults((d?.results as GlobalSearchResult[]) ?? []))
        .catch(() => setGlobalResults([]));
    }, 220);
    return () => window.clearTimeout(id);
  }, [isOnline, globalQuery]);

  const applyGlobalResult = (hit: GlobalSearchResult) => {
    onChange({
      state: hit.stateName,
      stateCode: hit.stateCode,
      district: hit.districtName ?? '',
      districtCode: hit.districtCode ?? '',
      taluka: hit.subdistrictName ?? '',
      subdistrictCode: hit.subdistrictCode ?? '',
      city: hit.cityName || hit.subdistrictName || hit.districtName || '',
    });
    setGlobalQuery('');
    setShowGlobal(false);
  };

  return (
    <div className="space-y-3">
      {/* Global Quick Search */}
      <div ref={searchRef} className="relative">
        <div className="rq-input flex items-center gap-2 rounded-lg px-3 py-2">
          <Search className="h-3.5 w-3.5 shrink-0 text-[#8B6F5C]" />
          <input
            type="text"
            value={globalQuery}
            disabled={!isOnline}
            onFocus={() => setShowGlobal(true)}
            onChange={(e) => {
              setGlobalQuery(e.target.value);
              setShowGlobal(true);
            }}
            placeholder={
              isOnline
                ? 'Quick search any State, District, Taluka, or City (e.g. Palghar, Vasai, Pune, Guwahati)...'
                : 'Offline — showing saved location'
            }
            className="w-full bg-transparent text-xs text-[#292522] placeholder-[#9B958F] focus:outline-none disabled:opacity-60"
          />
          {globalQuery && (
            <button
              type="button"
              onClick={() => {
                setGlobalQuery('');
                setGlobalResults([]);
              }}
              className="text-[#77716C] hover:text-[#292522]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {showGlobal && globalResults.length > 0 && (
          <div className="absolute left-0 right-0 top-full z-50 mt-1 max-h-60 overflow-y-auto rounded-lg border border-[#E5E4E2] bg-white py-1 shadow-lg">
            {globalResults.map((hit, idx) => (
              <button
                key={`${hit.level}-${hit.stateCode}-${hit.districtCode ?? ''}-${hit.subdistrictCode ?? ''}-${idx}`}
                type="button"
                onClick={() => applyGlobalResult(hit)}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs text-[#292522] transition-colors hover:bg-[#F2EFF7]"
              >
                <span className="truncate">{hit.label}</span>
                <span className="shrink-0 font-mono text-[10px] font-semibold uppercase text-[#8B6F5C]">
                  {hit.level}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 4-Level Cascading Selectors */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <SearchableSelect
          label="State / UT"
          value={value.state}
          placeholder="Select State / UT"
          loading={loadingStates}
          disabled={!isOnline && states.length === 0}
          options={states.map((s) => ({
            key: s.code,
            label: s.name,
            sub: `${s.kind} · ${s.districtCount} districts`,
          }))}
          onSelect={(code, name) => {
            onChange({
              state: name,
              stateCode: code,
              district: '',
              districtCode: '',
              taluka: '',
              subdistrictCode: '',
              city: '',
            });
          }}
        />

        <SearchableSelect
          label="District"
          value={value.district}
          placeholder={value.state ? 'Select District' : 'Select State first'}
          loading={loadingDistricts}
          disabled={!value.state || (!isOnline && districts.length === 0)}
          options={districts.map((d) => ({
            key: d.code,
            label: d.name,
            sub: `${d.subdistrictCount} talukas · ${d.cityCount} ULBs`,
          }))}
          onSelect={(code, name) => {
            onChange({
              ...value,
              district: name,
              districtCode: code,
              taluka: '',
              subdistrictCode: '',
              city: name,
            });
          }}
        />

        <SearchableSelect
          label="Taluka / Sub-district"
          value={value.taluka ?? ''}
          placeholder={value.district ? 'All / Select Taluka' : 'Select District first'}
          loading={loadingSubdistricts}
          disabled={!value.district || (!isOnline && subdistricts.length === 0)}
          options={subdistricts.map((sd) => ({
            key: sd.code,
            label: sd.name,
            sub: sd.cityCount > 0 ? `${sd.cityCount} ULB(s)` : 'No separate ULB listed',
          }))}
          onSelect={(code, name) => {
            const match = subdistricts.find((s) => s.code === code);
            onChange({
              ...value,
              taluka: name,
              subdistrictCode: code,
              city: match?.cities[0] ?? name,
            });
          }}
        />

        <SearchableSelect
          label="City / Town (ULB)"
          value={value.city}
          placeholder={value.district ? 'Select City / Town' : 'Select District first'}
          loading={loadingCities}
          disabled={!value.district || (!isOnline && cities.length === 0)}
          options={cities.map((c) => ({
            key: c.name,
            label: c.name,
            sub: c.isTalukaHqFallback ? 'Sub-district headquarters fallback' : undefined,
          }))}
          onSelect={(_key, name) => {
            onChange({
              ...value,
              city: name,
            });
          }}
        />
      </div>

      {fetchError && <div className="text-[11px] text-[#B87A1E]">{fetchError}</div>}

      {!compact && (
        <div className="flex flex-wrap items-start gap-1.5 text-[11px] leading-snug text-[#77716C]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8B6F5C]" />
          <span>
            Source: <span className="font-medium text-[#292522]">{meta?.source ?? 'Local Government Directory (LGD)'}</span>
            {meta ? (
              <>
                {' '}
                · <span className="font-mono text-[#8B6F5C] tabular-nums">{meta.summary.stateCount}</span> States,{' '}
                <span className="font-mono text-[#8B6F5C] tabular-nums">{meta.summary.utCount}</span> UTs,{' '}
                <span className="font-mono text-[#8B6F5C] tabular-nums">{meta.summary.districtCount}</span> Districts,{' '}
                <span className="font-mono text-[#8B6F5C] tabular-nums">{meta.summary.subdistrictCount.toLocaleString()}</span>{' '}
                Sub-districts,{' '}
                <span className="font-mono text-[#8B6F5C] tabular-nums">{meta.summary.distinctCitiesCount.toLocaleString()}</span>{' '}
                Cities/ULBs · Snapshot updated <span className="font-mono text-[#292522]">{meta.lastUpdated}</span>.
                {meta.datasetNote ? ` ${meta.datasetNote}` : ''}
              </>
            ) : (
              ' · Authoritative LGD administrative snapshot.'
            )}
          </span>
        </div>
      )}
    </div>
  );
}
