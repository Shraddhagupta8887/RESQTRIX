import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface LgdSubdistrict {
  code: string;
  name: string;
  cities: string[];
}

export interface LgdDistrict {
  code: string;
  name: string;
  subdistricts: LgdSubdistrict[];
  cities: string[];
}

export interface LgdState {
  code: string;
  name: string;
  kind: 'State' | 'UT';
  districts: LgdDistrict[];
}

export interface LgdDataset {
  source: string;
  sourceUrl: string;
  mirrorUrl: string;
  lastUpdated: string;
  datasetNote: string;
  summary: {
    stateCount: number;
    utCount: number;
    districtCount: number;
    subdistrictCount: number;
    ulbMappingRows: number;
    distinctCitiesCount: number;
  };
  states: LgdState[];
}

let cachedDataset: LgdDataset | null = null;

function loadDataset(): LgdDataset {
  if (cachedDataset) return cachedDataset;
  const candidates = [
    path.resolve(process.cwd(), 'data/india-lgd.json'),
    path.resolve(__dirname, '../../data/india-lgd.json'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      const raw = fs.readFileSync(p, 'utf8');
      cachedDataset = JSON.parse(raw) as LgdDataset;
      return cachedDataset;
    }
  }
  throw new Error('Official LGD dataset file (data/india-lgd.json) is missing.');
}

export function getLgdMeta() {
  const ds = loadDataset();
  return {
    source: ds.source,
    sourceUrl: ds.sourceUrl,
    mirrorUrl: ds.mirrorUrl,
    lastUpdated: ds.lastUpdated,
    datasetNote: ds.datasetNote,
    summary: ds.summary,
  };
}

export function listLgdStates(query = '') {
  const ds = loadDataset();
  const q = query.trim().toLowerCase();
  return ds.states
    .filter((s) => !q || s.name.toLowerCase().includes(q))
    .map((s) => ({
      code: s.code,
      name: s.name,
      kind: s.kind,
      districtCount: s.districts.length,
    }));
}

export function listLgdDistricts(stateCodeOrName: string, query = '') {
  const ds = loadDataset();
  const key = stateCodeOrName.trim().toLowerCase();
  const state = ds.states.find(
    (s) => s.code === stateCodeOrName.trim() || s.name.toLowerCase() === key,
  );
  if (!state) return [];
  const q = query.trim().toLowerCase();
  return state.districts
    .filter((d) => !q || d.name.toLowerCase().includes(q))
    .map((d) => ({
      code: d.code,
      name: d.name,
      stateCode: state.code,
      stateName: state.name,
      subdistrictCount: d.subdistricts.length,
      cityCount: d.cities.length,
    }));
}

export function listLgdSubdistricts(districtCodeOrName: string, stateName = '', query = '') {
  const ds = loadDataset();
  const distKey = districtCodeOrName.trim().toLowerCase();
  const stKey = stateName.trim().toLowerCase();

  let found: LgdDistrict | undefined;
  for (const s of ds.states) {
    if (stKey && s.name.toLowerCase() !== stKey && s.code !== stateName.trim()) continue;
    const hit = s.districts.find(
      (d) => d.code === districtCodeOrName.trim() || d.name.toLowerCase() === distKey,
    );
    if (hit) {
      found = hit;
      break;
    }
  }
  if (!found) return [];
  const q = query.trim().toLowerCase();
  return found.subdistricts
    .filter((sd) => !q || sd.name.toLowerCase().includes(q))
    .map((sd) => ({
      code: sd.code,
      name: sd.name,
      cityCount: sd.cities.length,
      cities: sd.cities,
    }));
}

export function listLgdCities(
  districtCodeOrName: string,
  subdistrictCodeOrName = '',
  stateName = '',
  query = '',
) {
  const ds = loadDataset();
  const distKey = districtCodeOrName.trim().toLowerCase();
  const sdKey = subdistrictCodeOrName.trim().toLowerCase();
  const stKey = stateName.trim().toLowerCase();

  let foundDist: LgdDistrict | undefined;
  for (const s of ds.states) {
    if (stKey && s.name.toLowerCase() !== stKey && s.code !== stateName.trim()) continue;
    const hit = s.districts.find(
      (d) => d.code === districtCodeOrName.trim() || d.name.toLowerCase() === distKey,
    );
    if (hit) {
      foundDist = hit;
      break;
    }
  }
  if (!foundDist) return [];

  let cities: string[] = foundDist.cities;
  if (sdKey) {
    const sd = foundDist.subdistricts.find(
      (x) => x.code === subdistrictCodeOrName.trim() || x.name.toLowerCase() === sdKey,
    );
    if (sd && sd.cities.length > 0) {
      cities = sd.cities;
    } else if (sd) {
      // Subdistrict exists in LGD without a separate Urban Local Body; return taluka name honestly marked
      return [
        {
          name: sd.name,
          isTalukaHqFallback: true,
          note: 'No separate Urban Local Body listed in LGD snapshot for this sub-district; using sub-district name for map focus.',
        },
      ];
    }
  }

  const q = query.trim().toLowerCase();
  return cities
    .filter((c) => !q || c.toLowerCase().includes(q))
    .map((name) => ({ name, isTalukaHqFallback: false }));
}

export function searchLgdGlobal(query: string, limit = 25) {
  const ds = loadDataset();
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];

  const results: Array<{
    level: 'state' | 'district' | 'subdistrict' | 'city';
    label: string;
    stateCode: string;
    stateName: string;
    districtCode?: string;
    districtName?: string;
    subdistrictCode?: string;
    subdistrictName?: string;
    cityName?: string;
  }> = [];

  for (const s of ds.states) {
    if (s.name.toLowerCase().includes(q)) {
      results.push({
        level: 'state',
        label: `${s.name} (${s.kind})`,
        stateCode: s.code,
        stateName: s.name,
      });
    }
    for (const d of s.districts) {
      if (d.name.toLowerCase().includes(q)) {
        results.push({
          level: 'district',
          label: `${d.name} District, ${s.name}`,
          stateCode: s.code,
          stateName: s.name,
          districtCode: d.code,
          districtName: d.name,
        });
      }
      for (const sd of d.subdistricts) {
        if (sd.name.toLowerCase().includes(q)) {
          results.push({
            level: 'subdistrict',
            label: `${sd.name} Taluka, ${d.name}, ${s.name}`,
            stateCode: s.code,
            stateName: s.name,
            districtCode: d.code,
            districtName: d.name,
            subdistrictCode: sd.code,
            subdistrictName: sd.name,
          });
        }
        for (const c of sd.cities) {
          if (c.toLowerCase().includes(q)) {
            results.push({
              level: 'city',
              label: `${c}, ${d.name}, ${s.name}`,
              stateCode: s.code,
              stateName: s.name,
              districtCode: d.code,
              districtName: d.name,
              subdistrictCode: sd.code,
              subdistrictName: sd.name,
              cityName: c,
            });
          }
        }
      }
      if (results.length >= limit * 2) break;
    }
    if (results.length >= limit * 2) break;
  }

  return results
    .sort((a, b) => {
      const aStarts = a.label.toLowerCase().startsWith(q) ? 0 : 1;
      const bStarts = b.label.toLowerCase().startsWith(q) ? 0 : 1;
      if (aStarts !== bStarts) return aStarts - bStarts;
      return a.label.localeCompare(b.label);
    })
    .slice(0, limit);
}
