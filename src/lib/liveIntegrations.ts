import { XMLParser } from 'fast-xml-parser';
import { eq, desc } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { geocodeCache, liveAlertCache } from '../db/schema.ts';

const USER_AGENT = 'RESQTRIX-India-Emergency-Platform/1.0 (https://lgdirectory.gov.in; hackathon-project)';
const SACHET_RSS_URL = 'https://sachet.ndma.gov.in/cap_public_website/rss/rss_india.xml';
const SACHET_XML_BASE = 'https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=';
const SACHET_POLY_BASE = 'https://sachet.ndma.gov.in/cap_public_website/FetchPolygonXMLFile?identifier=';

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  removeNSPrefix: true,
  trimValues: true,
});

export type FeedStatus = 'LIVE' | 'DELAYED' | 'STALE' | 'UNAVAILABLE';

export interface LiveAlertItem {
  identifier: string;
  sender: string;
  event: string;
  category: string;
  severity: string;
  urgency: string;
  certainty: string;
  headline: string;
  description: string;
  instruction: string;
  areaDesc: string;
  lgdDistrictCode: string;
  sentAt: string;
  effectiveAt: string;
  expiresAt: string;
  polygonGeoJson: Record<string, unknown> | null;
  sourceUrl: string;
  sourceName: string;
  fetchedAt: string;
}

export interface RealFacility {
  id: string;
  name: string;
  category: 'hospital' | 'clinic' | 'fire_station' | 'police' | 'shelter';
  categoryLabel: string;
  address: string;
  lat: number;
  lon: number;
  phone: string;
  operator: string;
  source: string;
  sourceDetail: string;
  osmType: string;
  osmId: number;
  lastUpdated: string;
  safetyStatus: 'unverified';
  safetyNote: string;
  directionsUrl: string;
  osmUrl: string;
}

export interface FeedSummary {
  id: 'ndma_sachet' | 'imd' | 'cwc';
  name: string;
  status: FeedStatus;
  lastSuccessfulUpdate: string | null;
  message: string;
  sourceUrl: string;
  authRequired: boolean;
}

interface AlertCacheMemory {
  expiresAtMs: number;
  fetchedAtIso: string;
  alerts: LiveAlertItem[];
  status: FeedStatus;
  message: string;
}

let alertMemCache: AlertCacheMemory | null = null;
const ALERT_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

function parseCapPolygonToGeoJson(polyText: string): Record<string, unknown> | null {
  const cleaned = polyText.trim();
  if (!cleaned) return null;
  const pairs = cleaned.split(/\s+/);
  const ring: Array<[number, number]> = [];
  for (const pair of pairs) {
    const [latStr, lonStr] = pair.split(',');
    const lat = Number(latStr);
    const lon = Number(lonStr);
    if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      ring.push([lon, lat]);
    }
  }
  if (ring.length < 3) return null;
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    ring.push([first[0], first[1]]);
  }
  return {
    type: 'Polygon',
    coordinates: [ring],
  };
}

function asText(val: unknown): string {
  if (val == null) return '';
  if (typeof val === 'string' || typeof val === 'number') return String(val).trim();
  if (typeof val === 'object' && '#text' in (val as Record<string, unknown>)) {
    return String((val as Record<string, unknown>)['#text'] ?? '').trim();
  }
  return '';
}

function extractIdentifiersFromSachetHtml(html: string): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  const re = /FetchXMLFile\?identifier=([0-9A-Za-z_-]+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const id = m[1];
    if (id && !seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }
  return ids;
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 9000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        ...(init.headers || {}),
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchSachetAlertDetail(rawId: string): Promise<LiveAlertItem | null> {
  if (!/^[0-9A-Za-z_-]+$/.test(rawId)) return null;
  const xmlUrl = `${SACHET_XML_BASE}${encodeURIComponent(rawId)}`;
  try {
    const res = await fetchWithTimeout(xmlUrl, {}, 8000);
    if (!res.ok) return null;
    const xml = await res.text();
    const parsed = xmlParser.parse(xml) as { alert?: Record<string, unknown> };
    const alert = parsed?.alert;
    if (!alert) return null;

    const infoRaw = alert['info'];
    const infoList = Array.isArray(infoRaw) ? infoRaw : infoRaw ? [infoRaw] : [];
    // Prefer English info block if available
    const info =
      (infoList.find((i: Record<string, unknown>) =>
        asText(i?.['language']).toLowerCase().startsWith('en'),
      ) as Record<string, unknown> | undefined) ?? (infoList[0] as Record<string, unknown> | undefined);
    if (!info) return null;

    const areaRaw = info['area'];
    const areaList = Array.isArray(areaRaw) ? areaRaw : areaRaw ? [areaRaw] : [];
    const areaDescs: string[] = [];
    let lgdDistrictCode = '';
    for (const a of areaList) {
      const aObj = a as Record<string, unknown>;
      const descTxt = asText(aObj?.['areaDesc']);
      if (descTxt) areaDescs.push(descTxt);
      const gcRaw = aObj?.['geocode'];
      const gcList = Array.isArray(gcRaw) ? gcRaw : gcRaw ? [gcRaw] : [];
      for (const gc of gcList) {
        const gObj = gc as Record<string, unknown>;
        if (asText(gObj?.['valueName']).toLowerCase().includes('lgd') && !lgdDistrictCode) {
          lgdDistrictCode = asText(gObj?.['value']);
        }
      }
    }

    // Try fetching official polygon XML
    let polygonGeoJson: Record<string, unknown> | null = null;
    try {
      const polyRes = await fetchWithTimeout(`${SACHET_POLY_BASE}${encodeURIComponent(rawId)}`, {}, 6000);
      if (polyRes.ok) {
        const polyXml = await polyRes.text();
        const polyParsed = xmlParser.parse(polyXml) as { alert?: { polygon?: unknown } };
        const polyField = polyParsed?.alert?.polygon;
        const firstPoly = Array.isArray(polyField) ? asText(polyField[0]) : asText(polyField);
        if (firstPoly) {
          polygonGeoJson = parseCapPolygonToGeoJson(firstPoly);
        }
      }
    } catch {
      // Polygon optional; keep alert without invented geometry
    }

    return {
      identifier: asText(alert['identifier']) || rawId,
      sender: asText(alert['sender']) || 'NDMA SACHET',
      event: asText(info['event']) || 'Official Alert',
      category: asText(info['category']) || 'Met',
      severity: asText(info['severity']) || 'Unknown',
      urgency: asText(info['urgency']) || 'Unknown',
      certainty: asText(info['certainty']) || 'Unknown',
      headline: asText(info['headline']) || asText(info['event']),
      description: asText(info['description']),
      instruction: asText(info['instruction']),
      areaDesc: areaDescs.join('; '),
      lgdDistrictCode,
      sentAt: asText(alert['sent']),
      effectiveAt: asText(info['effective']),
      expiresAt: asText(info['expires']),
      polygonGeoJson,
      sourceUrl: xmlUrl,
      sourceName: 'NDMA SACHET (CAP 1.2 Official Feed)',
      fetchedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function getLiveAlerts(options: { state?: string; district?: string; forceRefresh?: boolean } = {}) {
  const nowMs = Date.now();
  let sachetAlerts: LiveAlertItem[] = [];
  let sachetStatus: FeedStatus = 'UNAVAILABLE';
  let sachetMessage = '';
  let sachetUpdated: string | null = null;

  if (!options.forceRefresh && alertMemCache && alertMemCache.expiresAtMs > nowMs) {
    sachetAlerts = alertMemCache.alerts;
    sachetStatus = alertMemCache.status;
    sachetMessage = alertMemCache.message;
    sachetUpdated = alertMemCache.fetchedAtIso;
  } else {
    try {
      const rssRes = await fetchWithTimeout(SACHET_RSS_URL, {}, 10000);
      if (!rssRes.ok) {
        throw new Error(`NDMA SACHET returned HTTP ${rssRes.status}`);
      }
      const rssText = await rssRes.text();
      const ids = extractIdentifiersFromSachetHtml(rssText).slice(0, 14);
      const settled = await Promise.all(ids.map((id) => fetchSachetAlertDetail(id)));
      const valid = settled.filter((a): a is LiveAlertItem => a !== null);

      if (valid.length > 0) {
        const fetchedAtIso = new Date().toISOString();
        sachetAlerts = valid;
        sachetStatus = 'LIVE';
        sachetUpdated = fetchedAtIso;
        sachetMessage = `Connected directly to NDMA SACHET CAP 1.2 official feed (${valid.length} latest alerts fetched).`;

        alertMemCache = {
          expiresAtMs: nowMs + ALERT_CACHE_TTL_MS,
          fetchedAtIso,
          alerts: valid,
          status: 'LIVE',
          message: sachetMessage,
        };

        // Persist real alerts to PostgreSQL cache for audit/stale fallback
        for (const a of valid) {
          try {
            await db
              .insert(liveAlertCache)
              .values({
                identifier: a.identifier,
                sender: a.sender,
                event: a.event,
                category: a.category,
                severity: a.severity,
                urgency: a.urgency,
                certainty: a.certainty,
                headline: a.headline,
                description: a.description,
                instruction: a.instruction,
                areaDesc: a.areaDesc,
                lgdDistrictCode: a.lgdDistrictCode,
                sentAt: a.sentAt,
                effectiveAt: a.effectiveAt,
                expiresAt: a.expiresAt,
                polygonGeoJson: a.polygonGeoJson,
                sourceUrl: a.sourceUrl,
                sourceName: a.sourceName,
                fetchedAt: new Date(),
              })
              .onConflictDoUpdate({
                target: liveAlertCache.identifier,
                set: {
                  headline: a.headline,
                  description: a.description,
                  instruction: a.instruction,
                  severity: a.severity,
                  expiresAt: a.expiresAt,
                  polygonGeoJson: a.polygonGeoJson,
                  fetchedAt: new Date(),
                },
              });
          } catch {
            // Do not fail feed response on single row cache error
          }
        }
      } else {
        throw new Error('NDMA SACHET feed responded but no parseable CAP 1.2 alert XML entries were found.');
      }
    } catch (err) {
      // Fallback ONLY to previously fetched REAL cached alerts marked STALE/DELAYED — never fake alerts!
      try {
        const cachedRows = await db
          .select()
          .from(liveAlertCache)
          .orderBy(desc(liveAlertCache.fetchedAt))
          .limit(20);
        if (cachedRows.length > 0) {
          const newestMs = cachedRows[0].fetchedAt.getTime();
          const ageMinutes = Math.round((nowMs - newestMs) / 60000);
          sachetStatus = ageMinutes <= 60 ? 'DELAYED' : 'STALE';
          sachetUpdated = cachedRows[0].fetchedAt.toISOString();
          sachetMessage = `Live SACHET fetch failed (${err instanceof Error ? err.message : 'timeout'}). Showing previously fetched official alerts from ${ageMinutes} min ago.`;
          sachetAlerts = cachedRows.map((r) => ({
            identifier: r.identifier,
            sender: r.sender,
            event: r.event,
            category: r.category,
            severity: r.severity,
            urgency: r.urgency,
            certainty: r.certainty,
            headline: r.headline,
            description: r.description,
            instruction: r.instruction,
            areaDesc: r.areaDesc,
            lgdDistrictCode: r.lgdDistrictCode ?? '',
            sentAt: r.sentAt ?? '',
            effectiveAt: r.effectiveAt ?? '',
            expiresAt: r.expiresAt ?? '',
            polygonGeoJson: r.polygonGeoJson,
            sourceUrl: r.sourceUrl,
            sourceName: r.sourceName,
            fetchedAt: r.fetchedAt.toISOString(),
          }));
        } else {
          sachetStatus = 'UNAVAILABLE';
          sachetMessage = `NDMA SACHET feed unavailable (${err instanceof Error ? err.message : 'network error'}). No cached alerts available.`;
        }
      } catch {
        sachetStatus = 'UNAVAILABLE';
        sachetMessage = 'NDMA SACHET feed and database cache are currently unavailable.';
      }
    }
  }

  // Filter matched alerts when state or district provided
  const stLower = (options.state || '').trim().toLowerCase();
  const distLower = (options.district || '').trim().toLowerCase();
  const matchingAlerts = sachetAlerts.filter((a) => {
    const haystack = `${a.areaDesc} ${a.headline} ${a.description} ${a.sender}`.toLowerCase();
    if (distLower && haystack.includes(distLower)) return true;
    if (stLower && haystack.includes(stLower)) return true;
    return !stLower && !distLower;
  });

  const imdConfigured = Boolean(process.env['IMD_API_KEY']);
  const feeds: FeedSummary[] = [
    {
      id: 'ndma_sachet',
      name: 'NDMA SACHET (CAP 1.2 Official Alerts)',
      status: sachetStatus,
      lastSuccessfulUpdate: sachetUpdated,
      message: sachetMessage,
      sourceUrl: 'https://sachet.ndma.gov.in/',
      authRequired: false,
    },
    {
      id: 'imd',
      name: 'IMD District Warnings & Nowcast API',
      status: 'UNAVAILABLE',
      lastSuccessfulUpdate: null,
      message: imdConfigured
        ? 'IMD API key is configured, but live polling requires static IP whitelisting and endpoint binding at api.imd.gov.in.'
        : 'Not connected: requires IMD developer registration, API key/JWT, and static public IP whitelisting at api.imd.gov.in (direct HTTP endpoints also timed out from this host).',
      sourceUrl: 'https://api.imd.gov.in/',
      authRequired: true,
    },
    {
      id: 'cwc',
      name: 'CWC Flood Forecasting Feed',
      status: 'UNAVAILABLE',
      lastSuccessfulUpdate: null,
      message:
        'Not connected: ffs.india-water.gov.in timed out from this host and NWIC APIs require portal registration (nwdp.nwic.gov.in). Active CWC flood warnings are relayed via NDMA SACHET when issued.',
      sourceUrl: 'https://ffs.india-water.gov.in/',
      authRequired: true,
    },
  ];

  return {
    feeds,
    allAlerts: sachetAlerts,
    matchingAlerts,
    totalAlerts: sachetAlerts.length,
    checkedAt: new Date().toISOString(),
  };
}

// Nominatim rate-limit guard (max ~1 request/second)
let lastNominatimCallMs = 0;

export async function geocodeLocation(query: string) {
  const normalized = query.trim();
  if (normalized.length < 2) {
    throw new Error('Search query must be at least 2 characters.');
  }
  const cacheKey = normalized.toLowerCase();

  // Check PostgreSQL 7-day cache first
  try {
    const [cached] = await db
      .select()
      .from(geocodeCache)
      .where(eq(geocodeCache.queryKey, cacheKey))
      .limit(1);
    if (cached && Date.now() - cached.fetchedAt.getTime() < 7 * 24 * 60 * 60 * 1000) {
      return {
        displayName: cached.displayName,
        lat: cached.lat,
        lon: cached.lon,
        bbox: cached.bbox,
        boundaryGeoJson: cached.boundaryGeoJson,
        source: cached.source,
        fetchedAt: cached.fetchedAt.toISOString(),
        cached: true,
      };
    }
  } catch {
    // Continue to live Nominatim
  }

  // Respect Nominatim rate limit
  const waitMs = Math.max(0, 1050 - (Date.now() - lastNominatimCallMs));
  if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
  lastNominatimCallMs = Date.now();

  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=in&polygon_geojson=1&polygon_threshold=0.002&q=${encodeURIComponent(normalized)}`;
  const res = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } }, 10000);
  if (!res.ok) {
    throw new Error(`Geocoding service returned HTTP ${res.status}`);
  }
  const items = (await res.json()) as Array<{
    display_name: string;
    lat: string;
    lon: string;
    boundingbox?: string[];
    geojson?: Record<string, unknown>;
  }>;

  if (!items || items.length === 0) {
    return null;
  }

  const first = items[0];
  const lat = Number(first.lat);
  const lon = Number(first.lon);
  // Nominatim boundingbox is [southLat, northLat, westLon, eastLon]
  const bbox =
    Array.isArray(first.boundingbox) && first.boundingbox.length === 4
      ? [
          Number(first.boundingbox[2]), // westLon
          Number(first.boundingbox[0]), // southLat
          Number(first.boundingbox[3]), // eastLon
          Number(first.boundingbox[1]), // northLat
        ]
      : [];
  const boundaryGeoJson =
    first.geojson && (first.geojson['type'] === 'Polygon' || first.geojson['type'] === 'MultiPolygon')
      ? first.geojson
      : null;

  const fetchedAt = new Date();
  try {
    await db
      .insert(geocodeCache)
      .values({
        queryKey: cacheKey,
        displayName: first.display_name,
        lat,
        lon,
        bbox,
        boundaryGeoJson,
        source: 'OpenStreetMap Nominatim',
        fetchedAt,
      })
      .onConflictDoUpdate({
        target: geocodeCache.queryKey,
        set: {
          displayName: first.display_name,
          lat,
          lon,
          bbox,
          boundaryGeoJson,
          fetchedAt,
        },
      });
  } catch {
    // Non-fatal cache write error
  }

  return {
    displayName: first.display_name,
    lat,
    lon,
    bbox,
    boundaryGeoJson,
    source: 'OpenStreetMap Nominatim',
    fetchedAt: fetchedAt.toISOString(),
    cached: false,
  };
}

// Overpass real facilities cache (15-min TTL)
const facilitiesMemCache = new Map<string, { expiresAtMs: number; data: { status: FeedStatus; message: string; facilities: RealFacility[]; fetchedAt: string; source: string } }>();

function buildAddress(tags: Record<string, string>): string {
  if (tags['addr:full']) return tags['addr:full'];
  const parts = [
    tags['addr:housenumber'],
    tags['addr:street'],
    tags['addr:suburb'] || tags['addr:neighbourhood'],
    tags['addr:city'] || tags['addr:town'] || tags['addr:village'],
    tags['addr:district'],
    tags['addr:state'],
    tags['addr:postcode'],
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : 'Address not listed in OpenStreetMap';
}

export async function fetchRealFacilities(lat: number, lon: number, radiusKm = 8) {
  const clampedRadiusKm = Math.max(1, Math.min(20, radiusKm));
  const latDelta = clampedRadiusKm / 111;
  const lonDelta = clampedRadiusKm / (111 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));

  const s = +(lat - latDelta).toFixed(3);
  const w = +(lon - lonDelta).toFixed(3);
  const n = +(lat + latDelta).toFixed(3);
  const e = +(lon + lonDelta).toFixed(3);
  const cacheKey = `${s},${w},${n},${e}`;

  const hit = facilitiesMemCache.get(cacheKey);
  if (hit && hit.expiresAtMs > Date.now()) {
    return { ...hit.data, cached: true };
  }

  const query = `[out:json][timeout:14];
(
  node["amenity"~"^(hospital|clinic|fire_station|police)$"](${s},${w},${n},${e});
  way["amenity"~"^(hospital|clinic|fire_station|police)$"](${s},${w},${n},${e});
  node["social_facility"="shelter"](${s},${w},${n},${e});
  way["social_facility"="shelter"](${s},${w},${n},${e});
);
out center tags 120;`;

  try {
    const res = await fetchWithTimeout(
      'https://overpass-api.de/api/interpreter',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ data: query }).toString(),
      },
      16000,
    );

    if (!res.ok) {
      throw new Error(`Overpass API returned HTTP ${res.status}`);
    }

    const json = (await res.json()) as {
      osm3s?: { timestamp_osm_base?: string };
      elements?: Array<{
        type: string;
        id: number;
        lat?: number;
        lon?: number;
        center?: { lat: number; lon: number };
        tags?: Record<string, string>;
      }>;
    };

    const osmTimestamp = json.osm3s?.timestamp_osm_base || new Date().toISOString();
    const seen = new Set<string>();
    const facilities: RealFacility[] = [];

    for (const el of json.elements ?? []) {
      const tags = el.tags ?? {};
      const elLat = el.lat ?? el.center?.lat;
      const elLon = el.lon ?? el.center?.lon;
      if (typeof elLat !== 'number' || typeof elLon !== 'number') continue;

      const rawName = (tags['name'] || tags['name:en'] || '').trim();
      if (!rawName) continue; // Never invent placeholder facility names!

      const dedupeKey = `${rawName.toLowerCase()}-${elLat.toFixed(4)}-${elLon.toFixed(4)}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      let category: RealFacility['category'] = 'hospital';
      let categoryLabel = 'Hospital';
      if (tags['amenity'] === 'clinic') {
        category = 'clinic';
        categoryLabel = 'Clinic / Health Centre';
      } else if (tags['amenity'] === 'fire_station') {
        category = 'fire_station';
        categoryLabel = 'Fire Station';
      } else if (tags['amenity'] === 'police') {
        category = 'police';
        categoryLabel = 'Police Station';
      } else if (tags['social_facility'] === 'shelter') {
        category = 'shelter';
        categoryLabel = 'Shelter (OSM-tagged, unverified)';
      }

      const sourceDetail = tags['source']
        ? `OpenStreetMap (origin tag: ${tags['source']})`
        : 'OpenStreetMap contributors (ODbL)';

      facilities.push({
        id: `${el.type}-${el.id}`,
        name: rawName,
        category,
        categoryLabel,
        address: buildAddress(tags),
        lat: elLat,
        lon: elLon,
        phone: tags['phone'] || tags['contact:phone'] || '',
        operator: tags['operator'] || tags['operator:type'] || '',
        source: 'OpenStreetMap (Overpass API)',
        sourceDetail,
        osmType: el.type,
        osmId: el.id,
        lastUpdated: osmTimestamp,
        safetyStatus: 'unverified',
        safetyNote:
          'Mapped location only — operational status, bed availability, and disaster safety are NOT live-verified.',
        directionsUrl: `https://www.openstreetmap.org/directions?to=${elLat}%2C${elLon}`,
        osmUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
      });
    }

    // Sort by distance from center
    facilities.sort((a, b) => {
      const da = Math.hypot(a.lat - lat, a.lon - lon);
      const db = Math.hypot(b.lat - lat, b.lon - lon);
      return da - db;
    });

    const result = {
      status: 'LIVE' as FeedStatus,
      message: `Loaded ${facilities.length} real mapped facilities within ~${clampedRadiusKm} km from OpenStreetMap (Overpass API).`,
      facilities,
      fetchedAt: osmTimestamp,
      source: 'OpenStreetMap Overpass API',
    };

    facilitiesMemCache.set(cacheKey, { expiresAtMs: Date.now() + 15 * 60 * 1000, data: result });
    return { ...result, cached: false };
  } catch (err) {
    return {
      status: 'UNAVAILABLE' as FeedStatus,
      message: `Real facility lookup unavailable (${err instanceof Error ? err.message : 'timeout or rate limit'}). No fabricated facilities are shown.`,
      facilities: [] as RealFacility[],
      fetchedAt: new Date().toISOString(),
      source: 'OpenStreetMap Overpass API',
      cached: false,
    };
  }
}
