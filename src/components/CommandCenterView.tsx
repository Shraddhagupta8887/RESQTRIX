import {
  BrainCircuit,
  FlaskConical,
  Map as MapIcon,
  MapPin,
  ShieldAlert,
} from 'lucide-react';
import type { DashboardSnapshot, NavSection, SelectedLocation } from '../types/resqtrix.ts';
import { formatRelativeTime } from '../lib/formatters.ts';
import LgdLocationSelector from './LgdLocationSelector.tsx';
import RealMapLibreView from './RealMapLibreView.tsx';
import LiveAlertsPanel from './LiveAlertsPanel.tsx';

interface Props {
  snapshot: DashboardSnapshot | null;
  isOnline: boolean;
  backendStatus?: 'checking' | 'connected' | 'unavailable';
  pendingCount: number;
  failedCount: number;
  lastSyncAt: string | null;
  selectedLocation: SelectedLocation;
  onLocationChange: (loc: SelectedLocation) => void;
  onNavigate: (section: NavSection) => void;
}

export default function CommandCenterView({
  snapshot,
  isOnline,
  backendStatus = 'checking',
  pendingCount,
  failedCount,
  lastSyncAt,
  selectedLocation,
  onLocationChange,
  onNavigate,
}: Props) {
  const locText = [
    selectedLocation.city,
    selectedLocation.taluka && selectedLocation.taluka !== selectedLocation.city
      ? `${selectedLocation.taluka} Taluka`
      : '',
    selectedLocation.district ? `${selectedLocation.district} District` : '',
    selectedLocation.state,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="space-y-6">
      {/* Brand Header + Selected Location */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-[#8B6F5C]">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span>{locText || 'Select a location in India below'}</span>
          </div>
          <h1 className="font-display mt-1 text-3xl font-bold tracking-tight text-[#8B6F5C] md:text-4xl">
            RESQTRIX
          </h1>
          <p className="mt-0.5 text-sm font-medium text-[#292522]">
            AI Crisis Intelligence &amp; Rescue Command Center
          </p>
          <p className="mt-0.5 text-xs text-[#77716C]">When Every Second Matters.</p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('guide')}
            className="rq-btn-ai inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-4 py-2.5 text-xs font-semibold"
          >
            <BrainCircuit className="h-4 w-4 text-[#8B6F5C]" />
            AI Emergency Guide
          </button>
          <button
            type="button"
            onClick={() => onNavigate('sos')}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#D9534F] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#C6433F]"
          >
            <ShieldAlert className="h-4 w-4" />
            Record SOS Request
          </button>
        </div>
      </div>

      {/* Authoritative LGD Cascading India Location Selector */}
      <div className="rq-panel-glow rounded-xl p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#292522]">
            <MapPin className="h-3.5 w-3.5 text-[#8B6F5C]" />
            <span>Select India Location (State / UT → District → Taluka → City / Town)</span>
          </div>
          <span className="text-[11px] text-[#77716C]">
            Real map, alerts &amp; facilities automatically follow your selection
          </span>
        </div>
        <LgdLocationSelector value={selectedLocation} onChange={onLocationChange} isOnline={isOnline} />
      </div>

      {/* Honest KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigate('sos')}
          className="rq-panel rounded-xl p-4 text-left transition-colors hover:border-[#8B6F5C]/50"
        >
          <div className="text-xs text-[#77716C]">SOS Records (In-App DB)</div>
          <div className="font-display mt-1.5 text-3xl font-bold text-[#292522] tabular-nums">
            {snapshot?.requestSummary.active ?? 0}
          </div>
          <div className="mt-1 text-[11px] text-[#77716C]">
            Not dispatched to govt services
            {pendingCount > 0 && <span className="text-[#B87A1E]"> · {pendingCount} pending</span>}
            {failedCount > 0 && <span className="text-[#D9534F]"> · {failedCount} failed</span>}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('map')}
          className="rq-panel rounded-xl p-4 text-left transition-colors hover:border-[#8B6F5C]/50"
        >
          <div className="text-xs text-[#77716C]">Live 3D Geographic Map</div>
          <div className="font-display mt-1.5 truncate text-xl font-bold text-[#8B6F5C]">
            {selectedLocation.city || 'India'}
          </div>
          <div className="mt-1 text-[11px] text-[#77716C]">
            MapLibre GL · OpenFreeMap · OSM Facilities
          </div>
        </button>

        <div className="rq-panel rounded-xl p-4">
          <div className="text-xs text-[#77716C]">Official Disaster Feed</div>
          <div className="font-display mt-1.5 text-xl font-bold text-[#292522]">
            NDMA SACHET
          </div>
          <div className="mt-1 text-[11px] text-[#77716C]">
            IMD &amp; CWC direct APIs: <span className="text-[#B87A1E]">UNAVAILABLE</span>
          </div>
        </div>

        <div className="rq-panel rounded-xl p-4">
          <div className="text-xs text-[#77716C]">Connectivity &amp; API</div>
          <div
            className={`font-display mt-1.5 text-xl font-bold ${
              isOnline ? 'text-[#36856A]' : 'text-[#D69A42]'
            }`}
          >
            {isOnline ? 'ONLINE' : 'OFFLINE'}
          </div>
          <div className="mt-1 text-[11px] text-[#77716C]">
            API:{' '}
            <span
              className={
                backendStatus === 'connected'
                  ? 'font-medium text-[#36856A]'
                  : backendStatus === 'checking'
                    ? 'font-medium text-[#77716C]'
                    : 'font-medium text-[#B87A1E]'
              }
            >
              {backendStatus === 'connected'
                ? 'Connected'
                : backendStatus === 'checking'
                  ? 'Checking…'
                  : 'Unavailable'}
            </span>
            {lastSyncAt ? ` · Sync ${formatRelativeTime(lastSyncAt)}` : ' · Not synced'}
          </div>
        </div>
      </div>

      {/* Main Split: Real 3D Map Preview + Real Official Live Alerts */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-2.5 xl:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-[#292522]">
              Real Geographic Map — {selectedLocation.city || selectedLocation.district}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="whitespace-nowrap text-xs font-medium text-[#8B6F5C] transition-colors hover:text-[#292522]"
            >
              Expand Full Map →
            </button>
          </div>
          <RealMapLibreView
            selectedLocation={selectedLocation}
            compact
            isOnline={isOnline}
          />
        </div>

        <div className="xl:col-span-5">
          <LiveAlertsPanel selectedLocation={selectedLocation} isOnline={isOnline} maxAlerts={5} />
        </div>
      </div>

      {/* Quick Navigation to Other Main Sections */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            id: 'map' as NavSection,
            title: 'Live Map',
            desc: 'Real 3D terrain, buildings, boundaries & OSM facilities',
            icon: MapIcon,
            isAi: false,
          },
          {
            id: 'guide' as NavSection,
            title: 'AI Emergency Guide',
            desc: 'Verified alerts + real facilities + Gemini safety guidance',
            icon: BrainCircuit,
            isAi: true,
          },
          {
            id: 'sos' as NavSection,
            title: 'SOS Requests',
            desc: 'Offline-safe IndexedDB queue & PostgreSQL record tracker',
            icon: ShieldAlert,
            isAi: false,
          },
          {
            id: 'simulation' as NavSection,
            title: 'Simulation Mode',
            desc: 'Clearly isolated What-If, optimizer & virtual robots',
            icon: FlaskConical,
            isAi: false,
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex items-start gap-3 rounded-xl p-4 text-left transition-colors ${
                item.isAi
                  ? 'border border-[#CFC4E0] bg-[#F2EFF7] hover:border-[#8B6F5C]/50'
                  : 'rq-panel hover:border-[#8B6F5C]/50'
              }`}
            >
              <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#8B6F5C]" />
              <div>
                <div className="text-sm font-semibold text-[#292522]">{item.title}</div>
                <div className="mt-0.5 text-xs text-[#77716C]">{item.desc}</div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
