import { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BrainCircuit,
  Clock,
  FlaskConical,
  LayoutDashboard,
  LogIn,
  LogOut,
  Map as MapIcon,
  MapPin,
  Menu,
  RefreshCw,
  ShieldAlert,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  DashboardSnapshot,
  EmergencyRequest,
  NavSection,
  SelectedLocation,
} from './types/resqtrix.ts';
import { auth, apiFetch, signInWithGoogle, logOut } from './lib/firebase.ts';
import {
  cacheDashboardSnapshot,
  cacheEmergencyRequests,
  cacheGuidancePacks,
  getCachedDashboardSnapshot,
  getCachedEmergencyRequests,
  getLastSyncAt,
  listPendingSos,
  savePendingSos,
  setLastSyncAt,
  type PendingSosItem,
} from './lib/offlineDb.ts';
import { formatRelativeTime } from './lib/formatters.ts';
import CommandCenterView from './components/CommandCenterView.tsx';
import LgdLocationSelector from './components/LgdLocationSelector.tsx';
import RealMapLibreView from './components/RealMapLibreView.tsx';
import LiveAlertsPanel from './components/LiveAlertsPanel.tsx';
import EmergencyGuideView from './components/EmergencyGuideView.tsx';
import EmergencySosView from './components/EmergencySosView.tsx';
import SimulationModeView from './components/SimulationModeView.tsx';

const LOCATION_STORAGE_KEY = 'resqtrix_lgd_location_v1';
const DEFAULT_LOCATION: SelectedLocation = {
  state: 'Maharashtra',
  stateCode: '27',
  district: 'Palghar',
  districtCode: '665',
  taluka: 'Palghar',
  city: 'Palghar',
};

function loadInitialLocation(): SelectedLocation {
  try {
    const raw = window.localStorage.getItem(LOCATION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as SelectedLocation;
      if (parsed && parsed.state && parsed.district) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_LOCATION;
}

function persistLocation(loc: SelectedLocation) {
  try {
    window.localStorage.setItem(LOCATION_STORAGE_KEY, JSON.stringify(loc));
  } catch {
    // ignore storage errors
  }
}

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'map', label: 'Live Map', icon: MapIcon },
  { id: 'guide', label: 'AI Emergency Guide', icon: BrainCircuit },
  { id: 'sos', label: 'SOS Requests', icon: ShieldAlert },
  { id: 'simulation', label: 'Simulation Mode', icon: FlaskConical },
];

type BackendStatus = 'checking' | 'connected' | 'unavailable';

async function pingBackendHealth(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 4500);
  try {
    const res = await fetch('/api/health', {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) return false;
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return false;
    const data = await res.json();
    return Boolean(data?.ok);
  } catch {
    return false;
  } finally {
    window.clearTimeout(timeout);
  }
}

export default function App() {
  const [active, setActive] = useState<NavSection>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());

  const [selectedLocation, setSelectedLocation] = useState<SelectedLocation>(() => loadInitialLocation());

  const [browserOnline, setBrowserOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [backendStatus, setBackendStatus] = useState<BackendStatus>('checking');
  const [checkingConn, setCheckingConn] = useState(false);
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const isOnline = browserOnline && !simulatedOffline;
  const isBackendConnected = isOnline && backendStatus === 'connected';

  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [snapshot, setSnapshot] = useState<DashboardSnapshot | null>(null);
  const [requests, setRequests] = useState<EmergencyRequest[]>([]);
  const [pendingSos, setPendingSos] = useState<PendingSosItem[]>([]);
  const [syncingIds, setSyncingIds] = useState<string[]>([]);
  const [lastSyncAt, setLastSyncState] = useState<string | null>(null);
  const [syncBanner, setSyncBanner] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const syncInProgressRef = useRef(false);

  const handleLocationChange = useCallback((loc: SelectedLocation) => {
    setSelectedLocation(loc);
    persistLocation(loc);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    cacheGuidancePacks();
  }, []);

  const verifyConnectivity = useCallback(async () => {
    const onlineNow = typeof navigator !== 'undefined' ? navigator.onLine : true;
    setBrowserOnline(onlineNow);
    if (!onlineNow) {
      setBackendStatus('unavailable');
      return false;
    }
    setCheckingConn(true);
    setBackendStatus('checking');
    const ok = await pingBackendHealth();
    setBackendStatus(ok ? 'connected' : 'unavailable');
    setCheckingConn(false);
    return ok;
  }, []);

  useEffect(() => {
    verifyConnectivity();
    const onOnline = () => {
      setBrowserOnline(true);
      void verifyConnectivity();
    };
    const onOffline = () => {
      setBrowserOnline(false);
      setBackendStatus('unavailable');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    const intervalId = window.setInterval(() => {
      const onlineNow = typeof navigator !== 'undefined' ? navigator.onLine : true;
      setBrowserOnline(onlineNow);
      if (onlineNow) {
        void verifyConnectivity();
      } else {
        setBackendStatus('unavailable');
      }
    }, 30000);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.clearInterval(intervalId);
    };
  }, [verifyConnectivity]);

  useEffect(() => {
    return onAuthStateChanged(auth, (u) => {
      setUser(u);
    });
  }, []);

  const refreshPending = useCallback(async () => {
    setPendingSos(await listPendingSos());
  }, []);

  const fetchRequests = useCallback(async () => {
    if (!isOnline) {
      setRequests(await getCachedEmergencyRequests());
      return;
    }
    try {
      const res = await apiFetch('/api/emergency-requests');
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        const list = (data.requests as EmergencyRequest[]) ?? [];
        setRequests(list);
        await cacheEmergencyRequests(list);
        setBackendStatus('connected');
      } else {
        setBackendStatus('unavailable');
        setRequests(await getCachedEmergencyRequests());
      }
    } catch {
      setBackendStatus('unavailable');
      setRequests(await getCachedEmergencyRequests());
    }
  }, [isOnline]);

  const fetchDashboard = useCallback(async () => {
    setLoadError(null);
    if (!isOnline) {
      const cached = await getCachedDashboardSnapshot();
      if (cached) setSnapshot(cached);
      setRequests(await getCachedEmergencyRequests());
      setLastSyncState(await getLastSyncAt());
      setLoading(false);
      return;
    }

    try {
      const res = await apiFetch('/api/dashboard');
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error('Backend API is not responding with JSON on this deployment.');
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not reach command server.');
      const snap = data as DashboardSnapshot;
      setBackendStatus('connected');
      setSnapshot(snap);
      await cacheDashboardSnapshot(snap);
      await setLastSyncAt(snap.syncedAt);
      setLastSyncState(snap.syncedAt);
      await fetchRequests();
    } catch (err) {
      setBackendStatus('unavailable');
      const cached = await getCachedDashboardSnapshot();
      if (cached) {
        setSnapshot(cached);
        setLoadError('Backend API unavailable — showing last cached offline data.');
      } else {
        setLoadError(err instanceof Error ? err.message : 'Backend API unavailable — unable to load RESQTRIX database records.');
      }
    } finally {
      setLoading(false);
    }
  }, [isOnline, fetchRequests]);

  const syncSingleItem = useCallback(
    async (item: PendingSosItem): Promise<boolean> => {
      setSyncingIds((prev) => (prev.includes(item.localId) ? prev : [...prev, item.localId]));
      await savePendingSos({
        ...item,
        syncStatus: 'syncing',
        updatedAt: new Date().toISOString(),
        lastError: undefined,
      });
      await refreshPending();

      try {
        const res = await apiFetch('/api/emergency-requests', {
          method: 'POST',
          body: JSON.stringify({
            ...item.payload,
            syncedFromOffline: true,
            clientLocalId: item.localId,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.request?.requestCode) {
          throw new Error(data.error || 'Server rejected sync request.');
        }

        await savePendingSos({
          ...item,
          syncStatus: 'synced',
          serverRequestCode: data.request.requestCode,
          updatedAt: new Date().toISOString(),
          lastError: undefined,
        });
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Network or server error';
        await savePendingSos({
          ...item,
          syncStatus: 'failed',
          updatedAt: new Date().toISOString(),
          lastError: msg,
        });
        return false;
      } finally {
        setSyncingIds((prev) => prev.filter((id) => id !== item.localId));
        await refreshPending();
      }
    },
    [refreshPending],
  );

  const syncPendingQueue = useCallback(async () => {
    if (!isOnline || syncInProgressRef.current) return;
    syncInProgressRef.current = true;
    try {
      const queue = await listPendingSos();
      const targets = queue.filter(
        (i) => i.syncStatus === 'pending' || i.syncStatus === 'pending_local' || i.syncStatus === 'failed',
      );
      if (targets.length === 0) return;

      let syncedCount = 0;
      let failedCount = 0;
      for (const item of targets) {
        const ok = await syncSingleItem(item);
        if (ok) syncedCount += 1;
        else failedCount += 1;
      }

      if (syncedCount > 0) {
        const nowIso = new Date().toISOString();
        await setLastSyncAt(nowIso);
        setLastSyncState(nowIso);
        await fetchDashboard();
      }
      if (syncedCount > 0 || failedCount > 0) {
        setSyncBanner(
          failedCount > 0
            ? `Synced ${syncedCount} SOS request(s); ${failedCount} failed — check SOS Requests to retry.`
            : `Synced ${syncedCount} pending offline SOS request(s) to the RESQTRIX database.`,
        );
        window.setTimeout(() => setSyncBanner(null), 6000);
      }
    } finally {
      syncInProgressRef.current = false;
    }
  }, [isOnline, syncSingleItem, fetchDashboard]);

  const handleRetryItem = useCallback(
    async (item: PendingSosItem) => {
      if (!isOnline) return;
      const ok = await syncSingleItem(item);
      if (ok) {
        const nowIso = new Date().toISOString();
        await setLastSyncAt(nowIso);
        setLastSyncState(nowIso);
        await fetchDashboard();
      }
    },
    [isOnline, syncSingleItem, fetchDashboard],
  );

  useEffect(() => {
    refreshPending();
    fetchDashboard();
  }, [fetchDashboard, refreshPending]);

  useEffect(() => {
    if (isBackendConnected) {
      syncPendingQueue();
    }
  }, [isBackendConnected, syncPendingQueue]);

  const handleToggleRoad = async (id: number, status: 'open' | 'congested' | 'blocked') => {
    if (!isOnline) {
      setLoadError('Road status updates require backend connectivity.');
      return;
    }
    try {
      const res = await apiFetch(`/api/roads/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || 'Could not update road status.');
      }
      await fetchDashboard();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to update road status.');
    }
  };

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in was cancelled or failed.');
    }
  };

  const navigate = (sec: NavSection) => {
    setActive(sec);
    setSidebarOpen(false);
  };

  const pendingCount = pendingSos.filter(
    (p) => p.syncStatus === 'pending' || p.syncStatus === 'pending_local',
  ).length;
  const failedCount = pendingSos.filter((p) => p.syncStatus === 'failed').length;

  const timeString = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const activeLocationLabel = [
    selectedLocation.city,
    selectedLocation.district,
    selectedLocation.state,
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="rq-grid-bg flex h-screen w-full overflow-hidden bg-[#FAF9F7] text-[#292522]">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#292522]/30 backdrop-blur-[2px] lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar — Clean White Surface with Platinum Silver Border */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-[#E5E4E2] bg-white transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[#E5E4E2] px-5">
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="min-w-0 text-left focus-visible:outline-none"
          >
            <div className="font-display text-xl font-bold tracking-tight text-[#8B6F5C]">
              RESQTRIX
            </div>
            <div className="truncate text-[10px] tracking-wide text-[#77716C]">
              When Every Second Matters.
            </div>
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-md p-1.5 text-[#77716C] transition-colors hover:bg-[#FAF9F7] hover:text-[#292522] lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isAct = active === item.id;
            const isSos = item.id === 'sos';
            const isAi = item.id === 'guide';
            const isSim = item.id === 'simulation';

            const activeCls = isSos
              ? 'border border-[#D9534F]/35 bg-[#FDF2F2] text-[#B53632]'
              : isAi
                ? 'border border-[#CFC4E0] bg-[#E6E0F0] text-[#292522]'
                : isSim
                  ? 'border border-[#D69A42]/45 bg-[#FDF7EC] text-[#7D5311]'
                  : 'border border-[#8B6F5C]/30 bg-[#E6E0F0] text-[#292522]';

            const inactiveCls = isSos
              ? 'border border-transparent text-[#B53632] hover:bg-[#FDF2F2]'
              : 'border border-transparent text-[#77716C] hover:bg-[#F2EFF7] hover:text-[#292522]';

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                  isAct ? activeCls : inactiveCls
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isSos
                        ? 'text-[#D9534F]'
                        : isAct
                          ? isSim
                            ? 'text-[#D69A42]'
                            : 'text-[#8B6F5C]'
                          : isAi
                            ? 'text-[#8B6F5C]'
                            : ''
                    }`}
                  />
                  <span className="truncate whitespace-nowrap">{item.label}</span>
                </span>
                {isSos && pendingCount + failedCount > 0 && (
                  <span className="font-mono text-[11px] font-semibold text-[#B87A1E] tabular-nums">
                    {pendingCount + failedCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Auth & Honest Notice Footer */}
        <div className="space-y-2.5 border-t border-[#E5E4E2] bg-[#FAF9F7] p-3.5 text-xs">
          {user ? (
            <div className="rounded-lg border border-[#E5E4E2] bg-white p-2.5">
              <div className="truncate font-medium text-[#292522]">{user.email}</div>
              <button
                type="button"
                onClick={() => logOut()}
                className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-[#E5E4E2] bg-[#FAF9F7] py-1.5 text-[11px] text-[#77716C] transition-colors hover:border-[#8B6F5C]/45 hover:text-[#292522]"
              >
                <LogOut className="h-3 w-3" />
                Sign Out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSignIn}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#8B6F5C]/35 bg-white py-2 text-xs font-medium text-[#292522] transition-colors hover:border-[#8B6F5C] hover:bg-[#F2EFF7]"
            >
              <LogIn className="h-3.5 w-3.5 text-[#8B6F5C]" />
              Operator Sign In
            </button>
          )}
          {authError && <div className="text-[11px] text-[#D9534F]">{authError}</div>}
          <div className="px-1 text-[10px] leading-snug text-[#77716C]">
            Not connected to govt dispatch. For emergencies in India, call 112.
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Command Header */}
        <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[#E5E4E2] bg-white/95 px-4 backdrop-blur-sm md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] p-2 text-[#77716C] transition-colors hover:border-[#8B6F5C]/45 hover:text-[#292522] lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="hidden items-center gap-2 text-xs text-[#77716C] md:flex">
              <Clock className="h-3.5 w-3.5 text-[#8B6F5C]" />
              <span className="font-mono font-medium tabular-nums text-[#292522]">{timeString}</span>
              <span>Local</span>
            </div>
            <span className="hidden text-[#E5E4E2] md:inline" aria-hidden="true">·</span>
            <div className="hidden items-center gap-1.5 truncate text-xs text-[#77716C] sm:flex">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-[#8B6F5C]" />
              <span className="truncate font-medium text-[#292522]">
                {activeLocationLabel || 'Select Location'}
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                isOnline
                  ? 'border-[#36856A]/35 bg-[#EEF7F3] text-[#26644E]'
                  : 'border-[#D69A42]/45 bg-[#FDF7EC] text-[#7D5311]'
              }`}
              title={
                isOnline
                  ? 'Device internet connection is active (navigator.onLine)'
                  : simulatedOffline
                    ? 'Simulated offline test mode is enabled'
                    : 'No internet connection detected on this device'
              }
            >
              {isOnline ? (
                <Wifi className="h-3.5 w-3.5 text-[#36856A]" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 text-[#D69A42]" />
              )}
              <span>
                {isOnline
                  ? 'ONLINE'
                  : simulatedOffline
                    ? 'OFFLINE (TEST)'
                    : 'OFFLINE'}
              </span>
            </div>

            {isOnline && (
              <div
                className={`hidden items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold lg:inline-flex ${
                  backendStatus === 'connected'
                    ? 'border-[#36856A]/30 bg-[#EEF7F3] text-[#26644E]'
                    : backendStatus === 'checking'
                      ? 'border-[#E5E4E2] bg-[#FAF9F7] text-[#77716C]'
                      : 'border-[#B49A86]/50 bg-[#FDF7EC] text-[#7D5311]'
                }`}
                title="Live status of the /api/health backend endpoint"
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    backendStatus === 'connected'
                      ? 'bg-[#36856A]'
                      : backendStatus === 'checking'
                        ? 'animate-pulse bg-[#B49A86]'
                        : 'bg-[#D69A42]'
                  }`}
                />
                <span>
                  {backendStatus === 'connected'
                    ? 'API LIVE'
                    : backendStatus === 'checking'
                      ? 'API CHECKING'
                      : 'API UNAVAILABLE'}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={verifyConnectivity}
              disabled={checkingConn}
              title="Re-check real backend connectivity"
              className="hidden items-center gap-1 rounded-lg border border-[#E5E4E2] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#77716C] transition-colors hover:border-[#8B6F5C]/45 hover:text-[#292522] disabled:opacity-50 sm:inline-flex"
            >
              <RefreshCw className={`h-3 w-3 text-[#8B6F5C] ${checkingConn ? 'animate-spin' : ''}`} />
              Check
            </button>

            <button
              type="button"
              onClick={() => setSimulatedOffline((v) => !v)}
              title="Toggle offline test mode to queue SOS locally"
              className={`hidden whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors md:inline-flex ${
                simulatedOffline
                  ? 'border-[#D69A42] bg-[#FDF7EC] text-[#7D5311]'
                  : 'border-[#E5E4E2] bg-white text-[#77716C] hover:border-[#8B6F5C]/45 hover:text-[#292522]'
              }`}
            >
              {simulatedOffline ? 'Exit Offline Test' : 'Test Offline'}
            </button>

            <span className="hidden text-[11px] text-[#77716C] xl:inline">
              {lastSyncAt ? `Synced ${formatRelativeTime(lastSyncAt)}` : 'Not synced'}
            </span>

            <button
              type="button"
              onClick={() => navigate('sos')}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#D9534F] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#C6433F] focus-visible:outline-[#D9534F]"
            >
              <ShieldAlert className="h-3.5 w-3.5" />
              SOS
            </button>
          </div>
        </header>

        {syncBanner && (
          <div className="border-b border-[#36856A]/25 bg-[#EEF7F3] px-6 py-2 text-xs text-[#26644E]">
            {syncBanner}
          </div>
        )}
        {!isOnline && (
          <div className="border-b border-[#D69A42]/35 bg-[#FDF7EC] px-6 py-2 text-xs text-[#7D5311]">
            <span className="font-semibold">
              {simulatedOffline ? 'Simulated Offline Test Mode:' : 'Offline — No Internet Connection:'}
            </span>{' '}
            SOS requests submitted now are saved locally on this device and are{' '}
            <span className="font-semibold underline">NOT sent to rescue services</span>. For immediate emergencies in India, call 112.
          </div>
        )}
        {isOnline && backendStatus === 'unavailable' && (
          <div className="border-b border-[#B49A86]/35 bg-[#FDF7EC] px-6 py-2 text-xs text-[#7D5311]">
            <span className="font-semibold">Internet connected · Backend API unavailable:</span>{' '}
            Database sync is currently unreachable. SOS requests submitted now are saved locally on this device and are{' '}
            <span className="font-semibold underline">NOT sent to rescue services</span>. For immediate emergencies in India, call 112.
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          <div className="mx-auto max-w-[1440px]">
            {loadError && (
              <div className="mb-4 rounded-lg border border-[#D69A42]/40 bg-[#FDF7EC] px-4 py-2.5 text-xs text-[#7D5311]">
                {loadError}
              </div>
            )}

            {active === 'dashboard' && (
              <CommandCenterView
                snapshot={snapshot}
                isOnline={isOnline}
                backendStatus={backendStatus}
                pendingCount={pendingCount}
                failedCount={failedCount}
                lastSyncAt={lastSyncAt}
                selectedLocation={selectedLocation}
                onLocationChange={handleLocationChange}
                onNavigate={navigate}
              />
            )}

            {active === 'map' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-medium text-[#8B6F5C]">
                      <MapPin className="h-3.5 w-3.5" />
                      <span>
                        {[
                          selectedLocation.city,
                          selectedLocation.taluka && selectedLocation.taluka !== selectedLocation.city
                            ? `${selectedLocation.taluka} Taluka`
                            : '',
                          selectedLocation.district,
                          selectedLocation.state,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                    </div>
                    <h1 className="font-display mt-0.5 text-2xl font-bold text-[#292522]">
                      Real Geographic Map
                    </h1>
                    <p className="text-xs text-[#77716C]">
                      MapLibre GL JS 3D terrain &amp; buildings · Real OpenStreetMap facilities · Live NDMA SACHET alert polygons
                    </p>
                  </div>
                </div>

                <div className="rq-panel rounded-xl p-4">
                  <LgdLocationSelector
                    value={selectedLocation}
                    onChange={handleLocationChange}
                    isOnline={isOnline}
                  />
                </div>

                <RealMapLibreView
                  selectedLocation={selectedLocation}
                  isOnline={isOnline}
                />

                <LiveAlertsPanel
                  selectedLocation={selectedLocation}
                  isOnline={isOnline}
                  maxAlerts={10}
                />
              </div>
            )}

            {active === 'guide' && (
              <EmergencyGuideView
                defaultLocation={selectedLocation}
                isOnline={isOnline}
              />
            )}

            {active === 'sos' && (
              <EmergencySosView
                isOnline={isOnline}
                defaultLocation={selectedLocation}
                requests={requests}
                teams={snapshot?.rescueTeams ?? []}
                pendingSos={pendingSos}
                syncingIds={syncingIds}
                onPendingChange={refreshPending}
                onRequestsRefresh={fetchRequests}
                onSyncNow={syncPendingQueue}
                onRetryItem={handleRetryItem}
              />
            )}

            {active === 'simulation' && (
              loading && !snapshot ? (
                <div className="space-y-4">
                  <div className="h-24 animate-pulse rounded-xl bg-[#E5E4E2]" />
                  <div className="h-80 animate-pulse rounded-xl bg-[#E5E4E2]" />
                </div>
              ) : !snapshot ? (
                <div className="rq-panel rounded-xl p-10 text-center">
                  <h2 className="font-display text-xl font-semibold text-[#292522]">Simulation Data Unavailable</h2>
                  <p className="mt-2 text-sm text-[#77716C]">
                    Connect to the backend to load simulation scenarios, sample inventory, and virtual robots.
                  </p>
                </div>
              ) : (
                <SimulationModeView
                  snapshot={snapshot}
                  isOnline={isOnline}
                  isSignedIn={Boolean(user)}
                  selectedLocation={selectedLocation}
                  onRefresh={fetchDashboard}
                  onToggleRoad={handleToggleRoad}
                />
              )
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
