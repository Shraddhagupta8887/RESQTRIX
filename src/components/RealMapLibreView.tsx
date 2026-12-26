import { useCallback, useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  AlertTriangle,
  Compass,
  ExternalLink,
  Layers,
  Loader2,
  MapPin,
  Mountain,
  Navigation,
  Phone,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import type {
  FeedStatus,
  LiveAlertItem,
  RealFacility,
  SelectedLocation,
} from '../types/resqtrix.ts';

// Vite pre-bundles maplibre-gl under .vite/deps in dev and assets/ in prod,
// which breaks MapLibre v6's relative import.meta.url worker lookup.
maplibregl.setWorkerUrl(maplibreWorkerUrl);

interface Props {
  selectedLocation: SelectedLocation;
  compact?: boolean;
  isOnline?: boolean;
}

const STYLE_URLS = {
  liberty: 'https://tiles.openfreemap.org/styles/liberty',
  positron: 'https://tiles.openfreemap.org/styles/positron',
};

const CATEGORY_META: Record<
  RealFacility['category'],
  { label: string; color: string; textColor: string; short: string }
> = {
  hospital: { label: 'Hospitals', color: '#8B6F5C', textColor: '#FFFFFF', short: 'H' },
  clinic: { label: 'Clinics / Health Centres', color: '#B49A86', textColor: '#292522', short: 'C' },
  fire_station: { label: 'Fire Stations', color: '#D9534F', textColor: '#FFFFFF', short: 'F' },
  police: { label: 'Police Stations', color: '#6E5C93', textColor: '#FFFFFF', short: 'P' },
  shelter: { label: 'OSM-Tagged Shelters', color: '#36856A', textColor: '#FFFFFF', short: 'S' },
};

function add3DBuildingsAndTerrain(
  map: maplibregl.Map,
  styleKey: 'liberty' | 'positron',
  terrainEnabled: boolean,
) {
  try {
    // 1. Add real 3D building extrusions styled to match warm Platinum Silver / Mocha theme
    if (!map.getLayer('resqtrix-3d-buildings') && !map.getLayer('building-3d') && map.getSource('openmaptiles')) {
      const styleLayers = map.getStyle()?.layers ?? [];
      const firstSymbolId = styleLayers.find((l: { type: string; id: string }) => l.type === 'symbol')?.id;
      map.addLayer(
        {
          id: 'resqtrix-3d-buildings',
          source: 'openmaptiles',
          'source-layer': 'building',
          type: 'fill-extrusion',
          minzoom: 13.5,
          paint: {
            'fill-extrusion-color': styleKey === 'liberty' ? '#D6D1CA' : '#D9D5CE',
            'fill-extrusion-height': [
              'coalesce',
              ['get', 'render_height'],
              ['get', 'height'],
              8,
            ],
            'fill-extrusion-base': [
              'coalesce',
              ['get', 'render_min_height'],
              ['get', 'min_height'],
              0,
            ],
            'fill-extrusion-opacity': 0.82,
          },
        },
        firstSymbolId,
      );
    }

    // Softly harmonize built-in 3D building layer if Liberty provides it
    if (map.getLayer('building-3d')) {
      try {
        map.setPaintProperty('building-3d', 'fill-extrusion-color', '#D6D1CA');
        map.setPaintProperty('building-3d', 'fill-extrusion-opacity', 0.8);
      } catch {
        // Ignore if style schema differs
      }
    }

    // Harmonize light map water/background softly with warm neutral palette
    if (styleKey === 'positron') {
      try {
        if (map.getLayer('background')) {
          map.setPaintProperty('background', 'background-color', '#F5F3F0');
        }
        if (map.getLayer('water')) {
          map.setPaintProperty('water', 'fill-color', '#DCE2EA');
        }
      } catch {
        // Style layer names vary across minor updates
      }
    }

    // 2. Toggleable real AWS Terrarium 3D terrain DEM
    if (terrainEnabled) {
      if (!map.getSource('resqtrix-terrain')) {
        map.addSource('resqtrix-terrain', {
          type: 'raster-dem',
          tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
          tileSize: 256,
          encoding: 'terrarium',
          maxzoom: 15,
          attribution: 'Terrain: AWS Elevation Tiles / Mapzen',
        });
      }
      map.setTerrain({ source: 'resqtrix-terrain', exaggeration: 1.35 });
    } else {
      map.setTerrain(null);
    }
  } catch (err) {
    console.warn('Could not attach 3D buildings/terrain layer:', err);
  }
}

export default function RealMapLibreView({
  selectedLocation,
  compact = false,
  isOnline = true,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);

  const [webglError, setWebglError] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [styleKey, setStyleKey] = useState<'liberty' | 'positron'>('liberty');
  const [terrainEnabled, setTerrainEnabled] = useState(true);

  const [searchText, setSearchText] = useState('');
  const [geocoding, setGeocoding] = useState(false);
  const [focusLabel, setFocusLabel] = useState<string>('');
  const [focusCoords, setFocusCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [boundaryGeoJson, setBoundaryGeoJson] = useState<Record<string, unknown> | null>(null);

  const [facilities, setFacilities] = useState<RealFacility[]>([]);
  const [facilitiesStatus, setFacilitiesStatus] = useState<FeedStatus | 'IDLE'>('IDLE');
  const [facilitiesMsg, setFacilitiesMsg] = useState<string>('');
  const [loadingFacilities, setLoadingFacilities] = useState(false);
  const [radiusKm, setRadiusKm] = useState(6);

  const [alerts, setAlerts] = useState<LiveAlertItem[]>([]);
  const [showAlertsLayer, setShowAlertsLayer] = useState(true);

  const [enabledCats, setEnabledCats] = useState<Record<RealFacility['category'], boolean>>({
    hospital: true,
    clinic: true,
    fire_station: true,
    police: true,
    shelter: true,
  });

  const [selectedFacility, setSelectedFacility] = useState<RealFacility | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    try {
      const map = new maplibregl.Map({
        container: containerRef.current,
        style: STYLE_URLS.liberty,
        center: [72.7699, 19.6967],
        zoom: 11,
        pitch: 45,
        bearing: -10,
        attributionControl: false,
      });

      map.addControl(
        new maplibregl.AttributionControl({
          compact: true,
          customAttribution: 'OpenFreeMap · OpenStreetMap contributors · AWS Terrain · NDMA SACHET',
        }),
        'bottom-right',
      );
      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
      map.addControl(new maplibregl.ScaleControl({ unit: 'metric' }), 'bottom-left');

      map.on('style.load', () => {
        add3DBuildingsAndTerrain(map, styleKey, terrainEnabled);
        setMapReady(true);
      });

      map.on('error', (e: { error?: unknown }) => {
        if (e.error && String(e.error).toLowerCase().includes('webgl')) {
          setWebglError('WebGL is unavailable in this browser/environment. Please enable hardware acceleration.');
        }
      });

      mapRef.current = map;
      return () => {
        markersRef.current.forEach((m) => m.remove());
        markersRef.current = [];
        map.remove();
        mapRef.current = null;
      };
    } catch (err) {
      setWebglError(
        err instanceof Error
          ? `Unable to initialize real 3D map: ${err.message}`
          : 'Unable to initialize WebGL map renderer.',
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleToggleStyle = () => {
    const next = styleKey === 'liberty' ? 'positron' : 'liberty';
    setStyleKey(next);
    if (mapRef.current) {
      setMapReady(false);
      mapRef.current.setStyle(STYLE_URLS[next]);
    }
  };

  useEffect(() => {
    if (!mapRef.current || !mapReady) return;
    add3DBuildingsAndTerrain(mapRef.current, styleKey, terrainEnabled);
  }, [terrainEnabled, styleKey, mapReady]);

  // Draw Nominatim real boundary polygon in Mocha Brown & Pale Lavender
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const srcId = 'resqtrix-boundary';
    const data = (boundaryGeoJson
      ? {
          type: 'Feature',
          geometry: boundaryGeoJson,
          properties: {},
        }
      : {
          type: 'FeatureCollection',
          features: [],
        }) as unknown as Parameters<maplibregl.GeoJSONSource['setData']>[0];

    if (map.getSource(srcId)) {
      (map.getSource(srcId) as maplibregl.GeoJSONSource).setData(data);
    } else {
      map.addSource(srcId, { type: 'geojson', data });
      map.addLayer({
        id: 'resqtrix-boundary-fill',
        type: 'fill',
        source: srcId,
        paint: { 'fill-color': '#E6E0F0', 'fill-opacity': 0.28 },
      });
      map.addLayer({
        id: 'resqtrix-boundary-line',
        type: 'line',
        source: srcId,
        paint: {
          'line-color': '#8B6F5C',
          'line-width': 2.2,
          'line-dasharray': [3, 1.5],
          'line-opacity': 0.92,
        },
      });
    }
  }, [boundaryGeoJson, mapReady]);

  // Draw real NDMA SACHET alert polygons
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const srcId = 'resqtrix-ndma-alerts';
    const features = showAlertsLayer
      ? alerts
          .filter((a) => a.polygonGeoJson)
          .map((a) => ({
            type: 'Feature' as const,
            geometry: a.polygonGeoJson,
            properties: {
              identifier: a.identifier,
              event: a.event,
              severity: a.severity,
              headline: a.headline,
              areaDesc: a.areaDesc,
            },
          }))
      : [];

    const fc = {
      type: 'FeatureCollection',
      features,
    } as unknown as Parameters<maplibregl.GeoJSONSource['setData']>[0];

    if (map.getSource(srcId)) {
      (map.getSource(srcId) as maplibregl.GeoJSONSource).setData(fc);
    } else {
      map.addSource(srcId, { type: 'geojson', data: fc });
      map.addLayer({
        id: 'resqtrix-ndma-fill',
        type: 'fill',
        source: srcId,
        paint: {
          'fill-color': [
            'match',
            ['downcase', ['coalesce', ['get', 'severity'], '']],
            'extreme',
            '#D9534F',
            'severe',
            '#D69A42',
            '#D69A42',
          ],
          'fill-opacity': 0.2,
        },
      });
      map.addLayer({
        id: 'resqtrix-ndma-outline',
        type: 'line',
        source: srcId,
        paint: {
          'line-color': [
            'match',
            ['downcase', ['coalesce', ['get', 'severity'], '']],
            'extreme',
            '#D9534F',
            'severe',
            '#C28228',
            '#D69A42',
          ],
          'line-width': 2.2,
        },
      });
    }
  }, [alerts, showAlertsLayer, mapReady]);

  useEffect(() => {
    if (!isOnline) return;
    let active = true;
    const params = new URLSearchParams();
    if (selectedLocation.state) params.set('state', selectedLocation.state);
    if (selectedLocation.district) params.set('district', selectedLocation.district);
    fetch(`/api/live-alerts?${params.toString()}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!active || !d) return;
        setAlerts((d.allAlerts as LiveAlertItem[]) ?? []);
      })
      .catch(() => {
        if (active) setAlerts([]);
      });
    return () => {
      active = false;
    };
  }, [isOnline, selectedLocation.state, selectedLocation.district]);

  const loadFacilities = useCallback(
    async (lat: number, lon: number, rad: number) => {
      if (!isOnline) {
        setFacilitiesStatus('UNAVAILABLE');
        setFacilitiesMsg('Offline — cannot fetch live OpenStreetMap facilities.');
        return;
      }
      setLoadingFacilities(true);
      try {
        const res = await fetch(
          `/api/facilities?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}&radiusKm=${rad}`,
        );
        const data = await res.json();
        setFacilitiesStatus((data.status as FeedStatus) ?? 'UNAVAILABLE');
        setFacilitiesMsg(data.message ?? '');
        setFacilities((data.facilities as RealFacility[]) ?? []);
      } catch {
        setFacilitiesStatus('UNAVAILABLE');
        setFacilitiesMsg('Failed to contact Overpass facility endpoint.');
        setFacilities([]);
      } finally {
        setLoadingFacilities(false);
      }
    },
    [isOnline],
  );

  const focusByQuery = useCallback(
    async (rawQuery: string, fallbackQuery?: string) => {
      if (!isOnline) {
        setGeoError('Offline — live geocoding requires internet connectivity.');
        return;
      }
      setGeocoding(true);
      setGeoError(null);
      setSelectedFacility(null);
      try {
        let res = await fetch(`/api/geocode?q=${encodeURIComponent(rawQuery)}`);
        let data = await res.json();
        if (!res.ok && fallbackQuery) {
          res = await fetch(`/api/geocode?q=${encodeURIComponent(fallbackQuery)}`);
          data = await res.json();
        }
        if (!res.ok || !data.result) {
          setGeoError(data.error || `Location "${rawQuery}" could not be geocoded.`);
          return;
        }
        const hit = data.result as {
          displayName: string;
          lat: number;
          lon: number;
          bbox?: number[];
          boundaryGeoJson?: Record<string, unknown> | null;
        };

        setFocusLabel(hit.displayName);
        setFocusCoords({ lat: hit.lat, lon: hit.lon });
        setBoundaryGeoJson(hit.boundaryGeoJson ?? null);

        const map = mapRef.current;
        if (map) {
          if (Array.isArray(hit.bbox) && hit.bbox.length === 4) {
            const [w, s, e, n] = hit.bbox;
            const span = Math.max(Math.abs(e - w), Math.abs(n - s));
            if (span > 0.01 && span < 6) {
              map.fitBounds(
                [
                  [w, s],
                  [e, n],
                ],
                { padding: 36, pitch: 42, duration: 1200, maxZoom: 14 },
              );
            } else {
              map.flyTo({ center: [hit.lon, hit.lat], zoom: 13.5, pitch: 48, duration: 1200 });
            }
          } else {
            map.flyTo({ center: [hit.lon, hit.lat], zoom: 13.5, pitch: 48, duration: 1200 });
          }
        }

        await loadFacilities(hit.lat, hit.lon, radiusKm);
      } catch {
        setGeoError('Unable to reach geocoding backend.');
      } finally {
        setGeocoding(false);
      }
    },
    [isOnline, loadFacilities, radiusKm],
  );

  useEffect(() => {
    if (!selectedLocation.state && !selectedLocation.district && !selectedLocation.city) return;
    const primary = [
      selectedLocation.city,
      selectedLocation.district,
      selectedLocation.state,
      'India',
    ]
      .filter(Boolean)
      .join(', ');
    const fallback = [selectedLocation.district, selectedLocation.state, 'India']
      .filter(Boolean)
      .join(', ');
    focusByQuery(primary, fallback);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLocation.state, selectedLocation.district, selectedLocation.city]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    const visible = facilities.filter((f) => enabledCats[f.category]);
    for (const f of visible) {
      const meta = CATEGORY_META[f.category];
      const isSelected = selectedFacility?.id === f.id;
      const el = document.createElement('button');
      el.type = 'button';
      el.title = `${f.name} (${meta.label})`;
      el.className =
        'flex h-6 w-6 items-center justify-center rounded-full border-2 text-[10px] font-bold shadow-sm transition-transform hover:scale-125 focus:outline-none';
      el.style.backgroundColor = isSelected ? '#5A4638' : meta.color;
      el.style.borderColor = isSelected ? '#E6E0F0' : '#FFFFFF';
      el.style.color = isSelected ? '#FFFFFF' : meta.textColor;
      if (isSelected) {
        el.style.transform = 'scale(1.28)';
        el.style.boxShadow = '0 0 0 3px rgba(139,111,92,0.35)';
      }
      el.textContent = meta.short;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        setSelectedFacility(f);
        map.flyTo({ center: [f.lon, f.lat], zoom: Math.max(map.getZoom(), 14.5), duration: 700 });
      });

      const marker = new maplibregl.Marker({ element: el }).setLngLat([f.lon, f.lat]).addTo(map);
      markersRef.current.push(marker);
    }
  }, [facilities, enabledCats, selectedFacility]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchText.trim();
    if (q.length < 2) return;
    focusByQuery(q.toLowerCase().includes('india') ? q : `${q}, India`);
  };

  const countByCat = (cat: RealFacility['category']) =>
    facilities.filter((f) => f.category === cat).length;

  const polygonAlertCount = alerts.filter((a) => a.polygonGeoJson).length;

  return (
    <div className="space-y-3">
      {/* Top Map Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <form onSubmit={handleSearchSubmit} className="flex min-w-[220px] flex-1 items-center gap-2">
          <div className="rq-input flex flex-1 items-center gap-2 rounded-lg px-3 py-1.5">
            <Search className="h-3.5 w-3.5 shrink-0 text-[#8B6F5C]" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search any real street, town, hospital, or locality in India..."
              className="w-full bg-transparent text-xs text-[#292522] placeholder-[#77716C]/75 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={geocoding || !isOnline}
            className="rq-btn-primary inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold"
          >
            {geocoding ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Compass className="h-3.5 w-3.5" />}
            Go
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTerrainEnabled((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              terrainEnabled
                ? 'border-[#8B6F5C]/55 bg-[#E6E0F0] text-[#292522]'
                : 'border-[#E5E4E2] bg-white text-[#77716C] hover:border-[#B49A86] hover:text-[#292522]'
            }`}
          >
            <Mountain className={`h-3.5 w-3.5 ${terrainEnabled ? 'text-[#8B6F5C]' : ''}`} />
            3D Terrain
          </button>
          <button
            type="button"
            onClick={handleToggleStyle}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E4E2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#292522] transition-colors hover:border-[#B49A86] hover:bg-[#F2EFF7]"
          >
            <Layers className="h-3.5 w-3.5 text-[#8B6F5C]" />
            {styleKey === 'liberty' ? 'Liberty 3D' : 'Positron Light'}
          </button>
          {polygonAlertCount > 0 && (
            <button
              type="button"
              onClick={() => setShowAlertsLayer((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                showAlertsLayer
                  ? 'border-[#D69A42]/60 bg-[#FDF7EC] text-[#7D5311]'
                  : 'border-[#E5E4E2] bg-white text-[#77716C]'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              SACHET ({polygonAlertCount})
            </button>
          )}
          {focusCoords && (
            <button
              type="button"
              onClick={() => loadFacilities(focusCoords.lat, focusCoords.lon, radiusKm)}
              disabled={loadingFacilities}
              className="inline-flex items-center gap-1 rounded-lg border border-[#E5E4E2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#292522] transition-colors hover:border-[#B49A86] hover:bg-[#F2EFF7]"
              title="Refresh real OpenStreetMap facilities"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[#8B6F5C] ${loadingFacilities ? 'animate-spin' : ''}`} />
              {radiusKm} km
            </button>
          )}
        </div>
      </div>

      {geoError && (
        <div className="rounded-lg border border-[#D69A42]/45 bg-[#FDF7EC] px-3 py-2 text-xs text-[#7D5311]">
          {geoError}
        </div>
      )}

      {/* Map Container */}
      <div
        className={`relative overflow-hidden rounded-xl border border-[#E5E4E2] bg-[#F2F0EC] shadow-[0_4px_20px_rgba(41,37,34,0.06)] ${
          compact ? 'h-[360px]' : 'h-[560px]'
        }`}
      >
        {webglError ? (
          <div className="flex h-full flex-col items-center justify-center p-6 text-center">
            <AlertTriangle className="h-8 w-8 text-[#D69A42]" />
            <div className="mt-2 text-sm font-semibold text-[#292522]">Real Map Renderer Unavailable</div>
            <p className="mt-1 max-w-md text-xs text-[#77716C]">{webglError}</p>
          </div>
        ) : (
          <div ref={containerRef} className="h-full w-full" />
        )}

        {/* Active Focus Badge */}
        <div className="pointer-events-none absolute left-3 top-3 max-w-[72%] rounded-lg border border-[#E5E4E2] bg-white/92 px-3 py-1.5 text-[11px] shadow-sm backdrop-blur-md">
          <div className="flex items-center gap-1.5 font-semibold text-[#292522]">
            <MapPin className="h-3 w-3 shrink-0 text-[#8B6F5C]" />
            <span className="truncate">
              {selectedLocation.city || selectedLocation.district || selectedLocation.state || 'India'}
            </span>
            {geocoding && <Loader2 className="h-3 w-3 animate-spin text-[#8B6F5C]" />}
          </div>
          {focusLabel && <div className="truncate text-[10px] text-[#77716C]">{focusLabel}</div>}
        </div>

        {/* Facility Inspector Drawer */}
        {selectedFacility && (
          <div className="absolute bottom-3 left-3 right-3 z-20 max-w-md rounded-xl border border-[#8B6F5C]/45 bg-white/96 p-4 shadow-[0_12px_32px_rgba(41,37,34,0.14)] backdrop-blur-md">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="inline-block rounded bg-[#F2EFF7] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#8B6F5C]">
                  Selected · {selectedFacility.categoryLabel}
                </div>
                <h3 className="font-display mt-1 text-base font-semibold text-[#292522]">
                  {selectedFacility.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedFacility(null)}
                className="rounded p-1 text-[#77716C] transition-colors hover:bg-[#F2EFF7] hover:text-[#292522]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-2 space-y-1 text-xs text-[#292522]">
              <div>{selectedFacility.address}</div>
              <div className="font-mono text-[11px] text-[#77716C] tabular-nums">
                {selectedFacility.lat.toFixed(5)}, {selectedFacility.lon.toFixed(5)}
              </div>
              {selectedFacility.phone && (
                <div className="flex items-center gap-1.5 font-medium text-[#8B6F5C]">
                  <Phone className="h-3 w-3" />
                  <span>{selectedFacility.phone}</span>
                </div>
              )}
              <div className="text-[11px] text-[#77716C]">
                Source: {selectedFacility.sourceDetail} · OSM timestamp:{' '}
                <span className="font-mono">{selectedFacility.lastUpdated.slice(0, 10)}</span>
              </div>
            </div>

            <div className="mt-2.5 rounded-md border border-[#D69A42]/35 bg-[#FDF7EC] px-2.5 py-1.5 text-[11px] text-[#7D5311]">
              {selectedFacility.safetyNote}
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <a
                href={selectedFacility.directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="rq-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
              >
                <Navigation className="h-3.5 w-3.5" />
                Directions (OSM)
              </a>
              <a
                href={selectedFacility.osmUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] px-3 py-1.5 text-xs font-medium text-[#292522] transition-colors hover:border-[#B49A86] hover:bg-[#F2EFF7]"
              >
                <ExternalLink className="h-3.5 w-3.5 text-[#8B6F5C]" />
                Inspect Record
              </a>
            </div>
          </div>
        )}
      </div>

      {/* Category Layer Toggles & Honest Status */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E5E4E2] bg-white px-3 py-2.5 text-xs shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          {(Object.keys(CATEGORY_META) as RealFacility['category'][]).map((cat) => {
            const meta = CATEGORY_META[cat];
            const active = enabledCats[cat];
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setEnabledCats((prev) => ({ ...prev, [cat]: !prev[cat] }))}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? 'border-[#8B6F5C]/40 bg-[#FAF9F7] text-[#292522]'
                    : 'border-[#E5E4E2] bg-white text-[#77716C]'
                }`}
              >
                <span
                  className="inline-block h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: active ? meta.color : '#D0CDC8' }}
                />
                {meta.label} ({countByCat(cat)})
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-[11px]">
          <select
            value={radiusKm}
            onChange={(e) => {
              const r = Number(e.target.value);
              setRadiusKm(r);
              if (focusCoords) loadFacilities(focusCoords.lat, focusCoords.lon, r);
            }}
            className="rq-input rounded-md px-2 py-1 text-[11px]"
            aria-label="Search radius"
          >
            <option value={3}>Radius: 3 km</option>
            <option value={6}>Radius: 6 km</option>
            <option value={10}>Radius: 10 km</option>
            <option value={15}>Radius: 15 km</option>
          </select>
          <span
            className={`font-mono font-semibold ${
              facilitiesStatus === 'LIVE'
                ? 'text-[#36856A]'
                : facilitiesStatus === 'UNAVAILABLE'
                  ? 'text-[#B87A1E]'
                  : 'text-[#77716C]'
            }`}
          >
            {loadingFacilities ? 'LOADING...' : facilitiesStatus}
          </span>
        </div>
      </div>

      {facilitiesMsg && (
        <div className="text-[11px] text-[#77716C]">
          {facilitiesMsg} Mapped locations are real OpenStreetMap entries — operational status and bed capacity are NOT live-verified.
        </div>
      )}

      {/* Facility Table (Full View only) */}
      {!compact && facilities.length > 0 && (
        <div className="rq-panel rounded-xl p-4">
          <h3 className="font-display text-base font-semibold text-[#292522]">
            Real Mapped Emergency Facilities ({facilities.filter((f) => enabledCats[f.category]).length})
          </h3>
          <p className="mt-0.5 text-xs text-[#77716C]">
            Click any facility to focus on the map. All records come from OpenStreetMap (ODbL); no fabricated locations.
          </p>
          <div className="mt-3 max-h-72 overflow-x-auto overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-white">
                <tr className="border-b border-[#E5E4E2] text-[#77716C]">
                  <th className="py-2 pr-3 font-medium">Facility Name</th>
                  <th className="py-2 pr-3 font-medium">Category</th>
                  <th className="py-2 pr-3 font-medium">Address</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 text-right font-medium">Route</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E4E2]/70">
                {facilities
                  .filter((f) => enabledCats[f.category])
                  .slice(0, 60)
                  .map((f) => {
                    const isSel = selectedFacility?.id === f.id;
                    return (
                      <tr
                        key={f.id}
                        onClick={() => {
                          setSelectedFacility(f);
                          mapRef.current?.flyTo({
                            center: [f.lon, f.lat],
                            zoom: 15,
                            pitch: 50,
                            duration: 900,
                          });
                        }}
                        className={`cursor-pointer transition-colors ${
                          isSel ? 'bg-[#E6E0F0]/75' : 'hover:bg-[#F2EFF7]/65'
                        }`}
                      >
                        <td className="py-2.5 pr-3 font-medium text-[#292522]">{f.name}</td>
                        <td className="py-2.5 pr-3 text-[#77716C]">{CATEGORY_META[f.category].label}</td>
                        <td className="py-2.5 pr-3 text-[#77716C]">{f.address}</td>
                        <td className="py-2.5 pr-3 font-mono text-[10px] font-semibold text-[#B87A1E]">UNVERIFIED</td>
                        <td className="py-2.5 text-right">
                          <a
                            href={f.directionsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 font-medium text-[#8B6F5C] hover:text-[#6E5544]"
                          >
                            Directions
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
