import express from 'express';
import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { desc, eq, asc, and, sql } from 'drizzle-orm';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';

import { db } from './src/db/index.ts';
import {
  users,
  crisisEvents,
  emergencyRequests,
  safeLocations,
  resourceInventory,
  resourceAllocations,
  rescueTeams,
  virtualRobots,
  whatIfSimulations,
  communityAssistance,
  roadSegments,
  auditLogs,
} from './src/db/schema.ts';
import { ensureSeeded } from './src/db/seedData.ts';
import {
  runDeterministicCrisisEngine,
  runResourceOptimization,
  type CrisisAnalysisResult,
} from './src/lib/crisisEngine.ts';
import {
  getLgdMeta,
  listLgdStates,
  listLgdDistricts,
  listLgdSubdistricts,
  listLgdCities,
  searchLgdGlobal,
} from './src/lib/lgdStore.ts';
import {
  getLiveAlerts,
  geocodeLocation,
  fetchRealFacilities,
} from './src/lib/liveIntegrations.ts';
import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const INITIAL_ADMIN_EMAIL = 'shraddhagupta12341234@gmail.com';
const PORT = Number(process.env['PORT'] ?? 3000);

function isGeminiConfigured(): boolean {
  const key = process.env['GEMINI_API_KEY'];
  return Boolean(key && key.trim().length > 10 && key.trim() !== 'MY_GEMINI_API_KEY');
}

function getGeminiClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: process.env['GEMINI_API_KEY'],
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function upsertUser(uid: string, email: string, name?: string) {
  const isAdmin = email.toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase();
  const [existing] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
  if (existing) {
    const [updated] = await db
      .update(users)
      .set({ email, updatedAt: new Date() })
      .where(eq(users.uid, uid))
      .returning();
    return updated;
  }
  const [created] = await db
    .insert(users)
    .values({
      uid,
      email,
      displayName: name?.trim() || email.split('@')[0] || 'Operator',
      role: isAdmin ? 'admin' : 'operator',
      organization: isAdmin ? 'RESQTRIX Command Lead' : 'Emergency Response Network',
    })
    .onConflictDoUpdate({
      target: users.uid,
      set: { email, updatedAt: new Date() },
    })
    .returning();
  return created;
}

async function writeAudit(
  actorUid: string | null,
  actorRole: string,
  action: string,
  entityType: string,
  entityId: string,
  details: Record<string, unknown> = {},
) {
  try {
    await db.insert(auditLogs).values({
      actorUid,
      actorRole,
      action,
      entityType,
      entityId,
      details,
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}

function sectorCoords(sector: string): { x: number; z: number } {
  const map: Record<string, { x: number; z: number }> = {
    'East Harbour': { x: 24, z: 16 },
    'South Industrial': { x: -22, z: 20 },
    'Central Sector': { x: 0, z: -4 },
    'North Medical': { x: 4, z: -22 },
    'West Residential': { x: -26, z: -10 },
  };
  return map[sector] ?? { x: 0, z: 0 };
}

function parseIntId(raw: unknown): number | null {
  const s = String(raw ?? '').trim();
  if (!/^\d+$/.test(s)) return null;
  const n = Number.parseInt(s, 10);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, aiConfigured: isGeminiConfigured(), timestamp: new Date().toISOString() });
});

// --- Authoritative India Location Directory (LGD snapshot) ---
app.get('/api/locations/meta', (_req, res) => {
  try {
    res.json(getLgdMeta());
  } catch (err) {
    console.error('LGD meta error:', err);
    res.status(500).json({ error: 'Unable to load official India LGD dataset metadata.' });
  }
});

app.get('/api/locations/states', (req, res) => {
  try {
    const q = String(req.query['q'] ?? '');
    res.json({ states: listLgdStates(q) });
  } catch (err) {
    console.error('LGD states error:', err);
    res.status(500).json({ error: 'Unable to load Indian states and UTs.' });
  }
});

app.get('/api/locations/districts', (req, res) => {
  try {
    const stateRef = String(req.query['stateCode'] ?? req.query['state'] ?? '').trim();
    const q = String(req.query['q'] ?? '');
    if (!stateRef) {
      res.status(400).json({ error: 'stateCode or state query parameter is required.' });
      return;
    }
    res.json({ districts: listLgdDistricts(stateRef, q) });
  } catch (err) {
    console.error('LGD districts error:', err);
    res.status(500).json({ error: 'Unable to load districts.' });
  }
});

app.get('/api/locations/subdistricts', (req, res) => {
  try {
    const districtRef = String(req.query['districtCode'] ?? req.query['district'] ?? '').trim();
    const state = String(req.query['state'] ?? '');
    const q = String(req.query['q'] ?? '');
    if (!districtRef) {
      res.status(400).json({ error: 'districtCode or district query parameter is required.' });
      return;
    }
    res.json({ subdistricts: listLgdSubdistricts(districtRef, state, q) });
  } catch (err) {
    console.error('LGD subdistricts error:', err);
    res.status(500).json({ error: 'Unable to load sub-districts / talukas.' });
  }
});

app.get('/api/locations/cities', (req, res) => {
  try {
    const districtRef = String(req.query['districtCode'] ?? req.query['district'] ?? '').trim();
    const subdistrictRef = String(req.query['subdistrictCode'] ?? req.query['taluka'] ?? '');
    const state = String(req.query['state'] ?? '');
    const q = String(req.query['q'] ?? '');
    if (!districtRef) {
      res.status(400).json({ error: 'districtCode or district query parameter is required.' });
      return;
    }
    res.json({ cities: listLgdCities(districtRef, subdistrictRef, state, q) });
  } catch (err) {
    console.error('LGD cities error:', err);
    res.status(500).json({ error: 'Unable to load cities / urban local bodies.' });
  }
});

app.get('/api/locations/search', (req, res) => {
  try {
    const q = String(req.query['q'] ?? '');
    res.json({ results: searchLgdGlobal(q, 25) });
  } catch (err) {
    console.error('LGD search error:', err);
    res.status(500).json({ error: 'Unable to search location directory.' });
  }
});

// --- Real Geocoding (OpenStreetMap Nominatim + PostgreSQL cache) ---
app.get('/api/geocode', async (req, res) => {
  const q = String(req.query['q'] ?? '').trim();
  if (q.length < 2 || q.length > 200) {
    res.status(400).json({ error: 'Query parameter q must be between 2 and 200 characters.' });
    return;
  }
  try {
    const result = await geocodeLocation(q);
    if (!result) {
      res.status(404).json({ error: `No geographic match found in India for "${q}".` });
      return;
    }
    res.json({ result });
  } catch (err) {
    console.error('Geocode error:', err);
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Geocoding service temporarily unavailable.',
    });
  }
});

// --- Real Nearby Emergency Facilities (OpenStreetMap Overpass API) ---
app.get('/api/facilities', async (req, res) => {
  const lat = Number(req.query['lat']);
  const lon = Number(req.query['lon']);
  const radiusKm = Number(req.query['radiusKm'] ?? 8);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    res.status(400).json({ error: 'Valid numeric lat and lon query parameters are required.' });
    return;
  }
  try {
    const data = await fetchRealFacilities(lat, lon, Number.isFinite(radiusKm) ? radiusKm : 8);
    res.json(data);
  } catch (err) {
    console.error('Facilities fetch error:', err);
    res.status(502).json({
      status: 'UNAVAILABLE',
      message: 'Unable to fetch real facilities from OpenStreetMap Overpass API.',
      facilities: [],
      fetchedAt: new Date().toISOString(),
      source: 'OpenStreetMap Overpass API',
    });
  }
});

// --- Live Emergency Alerts (NDMA SACHET CAP 1.2 + honest IMD/CWC status) ---
app.get('/api/live-alerts', async (req, res) => {
  try {
    const state = String(req.query['state'] ?? '').trim();
    const district = String(req.query['district'] ?? '').trim();
    const forceRefresh = String(req.query['refresh'] ?? '') === '1';
    const data = await getLiveAlerts({ state, district, forceRefresh });
    res.json(data);
  } catch (err) {
    console.error('Live alerts error:', err);
    res.status(500).json({ error: 'Unable to fetch live emergency alert feeds.' });
  }
});

// --- AI Emergency Intelligence Guide (verified facts separated from AI guidance) ---
const emergencyGuideSchema = z.object({
  whatHappened: z.string().trim().min(5).max(1500),
  emergencyType: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  district: z.string().trim().min(2).max(80),
  taluka: z.string().trim().max(80).optional().default(''),
  city: z.string().trim().min(2).max(80),
  peopleAffected: z.number().int().min(1).max(100000).optional().default(1),
  immediateDanger: z.enum(['yes', 'unsure', 'no']).optional().default('unsure'),
  currentSituation: z.string().trim().max(1500).optional().default(''),
  followUpAnswers: z.string().trim().max(1500).optional().default(''),
});

app.post('/api/emergency-guide', async (req, res) => {
  const parsed = emergencyGuideSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid emergency guide input.' });
    return;
  }

  const input = parsed.data;
  const locationParts = [input.city, input.taluka, input.district, input.state, 'India'].filter(Boolean);
  const queryStr = locationParts.join(', ');

  // 1. Fetch genuinely real alerts and nearby real mapped facilities server-side
  const [alertResult, geoResult] = await Promise.all([
    getLiveAlerts({ state: input.state, district: input.district }).catch(() => null),
    geocodeLocation(queryStr).catch(() => null),
  ]);

  let facilitiesData: Awaited<ReturnType<typeof fetchRealFacilities>> | null = null;
  if (geoResult) {
    facilitiesData = await fetchRealFacilities(geoResult.lat, geoResult.lon, 8).catch(() => null);
  }

  const matchedAlerts = alertResult?.matchingAlerts ?? [];
  const topFacilities = (facilitiesData?.facilities ?? []).slice(0, 10);
  const unavailableInfo: string[] = [
    'Live government emergency dispatch integration is NOT connected in RESQTRIX — call 112 for immediate help.',
    'Real-time hospital bed availability, ambulance locations, road blockages, and exact ETAs are NOT available.',
    'IMD District Warnings API requires developer registration, API key/JWT, and IP whitelisting (currently UNAVAILABLE).',
    'CWC Flood Forecasting portal direct polling is currently UNAVAILABLE (warnings are relayed through NDMA SACHET when issued).',
  ];

  if (!geoResult) {
    unavailableInfo.push(`OpenStreetMap Nominatim could not geocode "${queryStr}" — nearby mapped facilities could not be checked.`);
  } else if (!facilitiesData || facilitiesData.status !== 'LIVE') {
    unavailableInfo.push('OpenStreetMap Overpass facility lookup failed or timed out — no facility availability claims are made.');
  } else if (topFacilities.length === 0) {
    unavailableInfo.push(`No named hospitals, clinics, fire stations, police stations, or OSM-tagged shelters were found within 8 km of ${input.city}.`);
  }

  const sourceCitations: Array<{ name: string; url: string; status: string }> = [
    {
      name: 'NDMA SACHET Official CAP 1.2 Alert Feed',
      url: 'https://sachet.ndma.gov.in/',
      status: alertResult?.feeds.find((f) => f.id === 'ndma_sachet')?.status ?? 'UNAVAILABLE',
    },
    {
      name: 'OpenStreetMap Nominatim Geocoding',
      url: 'https://nominatim.openstreetmap.org/',
      status: geoResult ? 'LIVE' : 'UNAVAILABLE',
    },
    {
      name: 'OpenStreetMap Overpass API (ODbL)',
      url: 'https://overpass-api.de/',
      status: facilitiesData?.status ?? 'UNAVAILABLE',
    },
    {
      name: 'India Emergency Response Support System (ERSS)',
      url: 'https://112.gov.in/',
      status: 'OFFICIAL_CONTACT',
    },
  ];

  const officialContacts = [
    { label: 'National Emergency (All-in-One)', number: '112' },
    { label: 'Ambulance / Medical Emergency', number: '108' },
    { label: 'Fire & Rescue Services', number: '101' },
    { label: 'Police Control Room', number: '100' },
    { label: 'NDMA Disaster Management Helpline', number: '1078' },
  ];

  const verifiedFacts = {
    locationChecked: queryStr,
    coordinates: geoResult ? { lat: geoResult.lat, lon: geoResult.lon } : null,
    ndmaFeedStatus: alertResult?.feeds.find((f) => f.id === 'ndma_sachet')?.status ?? 'UNAVAILABLE',
    ndmaLastUpdated: alertResult?.feeds.find((f) => f.id === 'ndma_sachet')?.lastSuccessfulUpdate ?? null,
    matchingAlerts: matchedAlerts.slice(0, 6),
    facilitiesStatus: facilitiesData?.status ?? 'UNAVAILABLE',
    nearbyFacilities: topFacilities,
  };

  // 2. Generate structured AI guidance if Gemini is configured; otherwise return honest unavailable notice
  let aiStatus: 'GENERATED' | 'UNAVAILABLE' = 'UNAVAILABLE';
  let aiError: string | null = null;
  let aiOutput: {
    situationSummary: string;
    followUpQuestions: string[];
    guidanceSteps: Array<{ step: string; priority: 'Immediate' | 'Next' | 'Prepare'; rationale: string }>;
    whatToAvoid: string[];
    whenToCallEmergency: string;
  } | null = null;

  if (!isGeminiConfigured()) {
    aiError = 'GEMINI_API_KEY is not configured on the server. Verified facts and official contacts are shown without AI-generated text.';
  } else {
    try {
      const ai = getGeminiClient();
      const alertSummaryText =
        matchedAlerts.length > 0
          ? matchedAlerts
              .slice(0, 4)
              .map((a) => `- [${a.severity}] ${a.event}: ${a.headline} (Area: ${a.areaDesc}; Instruction: ${a.instruction || 'None'})`)
              .join('\n')
          : 'No matching active NDMA SACHET alerts found in the current feed for this district/state.';

      const facilitySummaryText =
        topFacilities.length > 0
          ? topFacilities
              .slice(0, 6)
              .map((f) => `- ${f.name} (${f.categoryLabel}, ${f.address})`)
              .join('\n')
          : 'No mapped nearby facilities returned.';

      const response = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are RESQTRIX Emergency Intelligence Guide for India. Strictly separate verified facts from your general safety guidance. NEVER invent safe routes, hospital bed availability, open shelters, rescue dispatch status, or ETAs. Always remind users in immediate danger to call 112. Keep output concise, calm, actionable, and strictly matching the JSON schema.',
        input: `User Emergency Report:
- Type: ${input.emergencyType}
- Location: ${queryStr}
- People Affected: ${input.peopleAffected}
- Immediate Danger: ${input.immediateDanger}
- What Happened: ${input.whatHappened}
- Current Situation: ${input.currentSituation || 'Not specified'}
- Follow-up Details: ${input.followUpAnswers || 'None yet'}

Verified Live Official Alerts (NDMA SACHET):
${alertSummaryText}

Nearby OpenStreetMap Facilities (operational status unverified):
${facilitySummaryText}

Provide calm, clear guidance steps, 2-4 concise follow-up questions that would clarify immediate risk, and things to avoid.`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              situationSummary: { type: 'string' },
              followUpQuestions: { type: 'array', items: { type: 'string' } },
              guidanceSteps: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    step: { type: 'string' },
                    priority: { type: 'string', enum: ['Immediate', 'Next', 'Prepare'] },
                    rationale: { type: 'string' },
                  },
                  required: ['step', 'priority', 'rationale'],
                },
              },
              whatToAvoid: { type: 'array', items: { type: 'string' } },
              whenToCallEmergency: { type: 'string' },
            },
            required: [
              'situationSummary',
              'followUpQuestions',
              'guidanceSteps',
              'whatToAvoid',
              'whenToCallEmergency',
            ],
          },
        },
      });

      const rawText = response.output_text?.trim();
      if (!rawText) throw new Error('Empty response received from Gemini AI.');
      aiOutput = JSON.parse(rawText);
      aiStatus = 'GENERATED';
    } catch (err) {
      console.error('AI Emergency Guide error:', err);
      aiStatus = 'UNAVAILABLE';
      aiError = 'AI guidance generation failed temporarily. Please rely on the verified official alerts, nearby mapped facilities, and official emergency numbers (112) below.';
    }
  }

  res.json({
    verifiedFacts,
    aiStatus,
    aiError,
    aiGuidance: aiOutput,
    officialContacts,
    unavailableInfo,
    sourceCitations,
    generatedAt: new Date().toISOString(),
  });
});

// Unified initial dashboard snapshot (lazy-seeds demo data on first call)
app.get('/api/dashboard', optionalAuth, async (_req, res) => {
  try {
    await ensureSeeded();

    const [
      eventsRows,
      locationsRows,
      resourcesRows,
      allocationsRows,
      teamsRows,
      robotsRows,
      roadsRows,
      communityRows,
      reqCounts,
    ] = await Promise.all([
      db.select().from(crisisEvents).orderBy(desc(crisisEvents.priorityScore), desc(crisisEvents.createdAt)),
      db.select().from(safeLocations).orderBy(asc(safeLocations.name)),
      db.select().from(resourceInventory).orderBy(asc(resourceInventory.id)),
      db
        .select()
        .from(resourceAllocations)
        .where(sql`${resourceAllocations.simulationId} IS NULL`)
        .orderBy(desc(resourceAllocations.priorityScore)),
      db.select().from(rescueTeams).orderBy(asc(rescueTeams.code)),
      db.select().from(virtualRobots).orderBy(asc(virtualRobots.robotCode)),
      db.select().from(roadSegments).orderBy(asc(roadSegments.roadCode)),
      db.select().from(communityAssistance).orderBy(desc(communityAssistance.createdAt)),
      db
        .select({
          severity: emergencyRequests.severity,
          status: emergencyRequests.status,
          cnt: sql<number>`count(*)::int`,
        })
        .from(emergencyRequests)
        .groupBy(emergencyRequests.severity, emergencyRequests.status),
    ]);

    let total = 0;
    let critical = 0;
    let high = 0;
    let active = 0;
    let completed = 0;
    for (const row of reqCounts) {
      const c = Number(row.cnt) || 0;
      total += c;
      if (row.severity === 'critical') critical += c;
      if (row.severity === 'high') high += c;
      if (row.status === 'completed') completed += c;
      else active += c;
    }

    res.json({
      crisisEvents: eventsRows,
      safeLocations: locationsRows,
      resources: resourcesRows,
      allocations: allocationsRows,
      rescueTeams: teamsRows,
      virtualRobots: robotsRows,
      roadSegments: roadsRows,
      communityAssistance: communityRows,
      requestSummary: { total, critical, high, active, completed },
      aiConfigured: isGeminiConfigured(),
      syncedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Failed to load dashboard snapshot:', error);
    res.status(500).json({ error: 'Unable to load command center data right now.' });
  }
});

// User profile sync & read/update
app.get('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const profile = await upsertUser(uid, email, req.user!.name);
    res.json({ profile });
  } catch (error) {
    console.error('Profile fetch failed:', error);
    res.status(500).json({ error: 'Unable to load user profile.' });
  }
});

const profileUpdateSchema = z.object({
  displayName: z.string().trim().min(2).max(80),
  organization: z.string().trim().min(2).max(120),
});

app.patch('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid profile fields.' });
    return;
  }
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    await upsertUser(uid, email, req.user!.name);
    const [updated] = await db
      .update(users)
      .set({
        displayName: parsed.data.displayName,
        organization: parsed.data.organization,
        updatedAt: new Date(),
      })
      .where(eq(users.uid, uid))
      .returning();
    await writeAudit(uid, updated.role, 'UPDATE_PROFILE', 'user', uid, {
      displayName: updated.displayName,
    });
    res.json({ profile: updated });
  } catch (error) {
    console.error('Profile update failed:', error);
    res.status(500).json({ error: 'Unable to update profile.' });
  }
});

// Crisis events CRUD + AI Crisis Brain
app.get('/api/crisis-events', async (_req, res) => {
  try {
    await ensureSeeded();
    const rows = await db.select().from(crisisEvents).orderBy(desc(crisisEvents.priorityScore));
    res.json({ crisisEvents: rows });
  } catch (error) {
    console.error('Failed to list crisis events:', error);
    res.status(500).json({ error: 'Unable to load crisis events.' });
  }
});

const analyzeSchema = z.object({
  crisisType: z.string().trim().min(2).max(60),
  locationName: z.string().trim().min(2).max(120),
  sector: z.string().trim().min(2).max(60),
  severity: z.enum(['low', 'moderate', 'high', 'critical']),
  affectedPopulation: z.number().int().min(1).max(5000000),
  availableResourcesSummary: z.string().trim().max(500).optional().default(''),
  additionalDetails: z.string().trim().max(1500).optional().default(''),
  useSimulatedMode: z.boolean().optional().default(false),
  saveToDatabase: z.boolean().optional().default(true),
});

app.post('/api/crisis/analyze', optionalAuth, async (req: AuthRequest, res) => {
  const parsed = analyzeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid crisis analysis input.' });
    return;
  }

  const input = parsed.data;
  let analysis: CrisisAnalysisResult;

  try {
    if (isGeminiConfigured() && !input.useSimulatedMode) {
      const ai = getGeminiClient();
      const response = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'You are RESQTRIX, a transparent emergency response planning assistant. Output strict JSON matching the requested schema. Always keep final dispatch authority under human control. Never fabricate real-time GPS or claim emergency services were dispatched.',
        input: `Analyze this emergency scenario for command triage:
Crisis Type: ${input.crisisType}
Location: ${input.locationName} (${input.sector})
Reported Severity: ${input.severity}
Estimated Affected Population: ${input.affectedPopulation}
Available Resources: ${input.availableResourcesSummary || 'Standard municipal pool'}
Additional Details: ${input.additionalDetails || 'None provided'}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              severityAssessment: { type: 'string' },
              priorityLevel: {
                type: 'string',
                enum: ['P1 - Critical', 'P2 - High', 'P3 - Moderate', 'P4 - Standard'],
              },
              priorityScore: { type: 'integer' },
              affectedAreaAssessment: { type: 'string' },
              recommendedActions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    action: { type: 'string' },
                    urgency: { type: 'string' },
                    reason: { type: 'string' },
                  },
                  required: ['action', 'urgency', 'reason'],
                },
              },
              resourceRequirements: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    resource: { type: 'string' },
                    quantity: { type: 'integer' },
                    unit: { type: 'string' },
                    rationale: { type: 'string' },
                  },
                  required: ['resource', 'quantity', 'unit', 'rationale'],
                },
              },
              reasoning: { type: 'string' },
            },
            required: [
              'title',
              'severityAssessment',
              'priorityLevel',
              'priorityScore',
              'affectedAreaAssessment',
              'recommendedActions',
              'resourceRequirements',
              'reasoning',
            ],
          },
        },
      });

      const rawText = response.output_text?.trim();
      if (!rawText) {
        throw new Error('Empty response received from Gemini AI.');
      }
      const modelJson = JSON.parse(rawText) as Omit<
        CrisisAnalysisResult,
        'analysisSource' | 'humanControlNote'
      >;
      analysis = {
        ...modelJson,
        priorityScore: Math.max(1, Math.min(100, Number(modelJson.priorityScore) || 70)),
        analysisSource: 'gemini_ai',
        humanControlNote:
          'Generated by server-side Gemini AI advisory model. All emergency decisions remain strictly under human operator control.',
      };
    } else {
      analysis = runDeterministicCrisisEngine({
        crisisType: input.crisisType,
        locationName: input.locationName,
        sector: input.sector,
        severity: input.severity,
        affectedPopulation: input.affectedPopulation,
        availableResourcesSummary: input.availableResourcesSummary,
        additionalDetails: input.additionalDetails,
      });
    }
  } catch (aiError) {
    console.error('Gemini crisis analysis failed:', aiError);
    res.status(502).json({
      error:
        'Live AI analysis request failed. You can retry or switch to the Simulated Rule Engine for offline/demo analysis.',
    });
    return;
  }

  try {
    let savedEvent = null;
    if (input.saveToDatabase) {
      await ensureSeeded();
      const coords = sectorCoords(input.sector);
      const jitterX = (Math.random() - 0.5) * 6;
      const jitterZ = (Math.random() - 0.5) * 6;
      const code = `CR-${crypto.randomInt(200, 999)}-${crypto.randomBytes(1).toString('hex').toUpperCase()}`;
      const [inserted] = await db
        .insert(crisisEvents)
        .values({
          code,
          title: analysis.title,
          crisisType: input.crisisType,
          locationName: input.locationName,
          sector: input.sector,
          severity: input.severity,
          priorityScore: analysis.priorityScore,
          status: 'active',
          affectedPopulation: input.affectedPopulation,
          description: input.additionalDetails || analysis.affectedAreaAssessment,
          recommendedActions: analysis.recommendedActions,
          resourceRequirements: analysis.resourceRequirements,
          reasoning: analysis.reasoning,
          analysisSource: analysis.analysisSource,
          xCoord: coords.x + jitterX,
          zCoord: coords.z + jitterZ,
          radius: input.severity === 'critical' ? 15 : input.severity === 'high' ? 12 : 9,
          isSimulated: analysis.analysisSource === 'rule_engine_demo',
          createdByUid: req.user?.uid ?? null,
        })
        .returning();
      savedEvent = inserted;

      await writeAudit(
        req.user?.uid ?? null,
        req.user ? 'operator' : 'guest_demo',
        'CREATE_CRISIS_ANALYSIS',
        'crisis_event',
        inserted.code,
        { source: analysis.analysisSource, priorityScore: analysis.priorityScore },
      );
    }

    res.json({ analysis, savedEvent });
  } catch (dbErr) {
    console.error('Failed to persist crisis analysis:', dbErr);
    res.status(500).json({ error: 'Analysis completed but could not be saved to the database.' });
  }
});

app.patch('/api/crisis-events/:id', optionalAuth, async (req: AuthRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid crisis event ID.' });
    return;
  }
  const schema = z.object({
    status: z.enum(['active', 'monitoring', 'contained', 'resolved']).optional(),
    severity: z.enum(['low', 'moderate', 'high', 'critical']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid update payload.' });
    return;
  }
  try {
    const [updated] = await db
      .update(crisisEvents)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(crisisEvents.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Crisis event not found.' });
      return;
    }
    await writeAudit(
      req.user?.uid ?? null,
      req.user ? 'operator' : 'guest_demo',
      'UPDATE_CRISIS_EVENT',
      'crisis_event',
      updated.code,
      parsed.data,
    );
    res.json({ crisisEvent: updated });
  } catch (error) {
    console.error('Crisis update failed:', error);
    res.status(500).json({ error: 'Unable to update crisis event.' });
  }
});

app.delete('/api/crisis-events/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid crisis event ID.' });
    return;
  }
  try {
    const [deleted] = await db.delete(crisisEvents).where(eq(crisisEvents.id, id)).returning();
    if (!deleted) {
      res.status(404).json({ error: 'Crisis event not found.' });
      return;
    }
    await writeAudit(req.user!.uid, 'operator', 'DELETE_CRISIS_EVENT', 'crisis_event', deleted.code);
    res.json({ deletedId: deleted.id });
  } catch (error) {
    console.error('Crisis delete failed:', error);
    res.status(500).json({ error: 'Unable to delete crisis event.' });
  }
});

// Emergency SOS Requests (with privacy scoping!)
app.get('/api/emergency-requests', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const uid = req.user?.uid ?? null;
    const isAdmin = req.user?.email?.toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase();

    const rows = await db
      .select({
        req: emergencyRequests,
        teamName: rescueTeams.name,
      })
      .from(emergencyRequests)
      .leftJoin(rescueTeams, eq(emergencyRequests.assignedTeamId, rescueTeams.id))
      .orderBy(desc(emergencyRequests.priorityScore), desc(emergencyRequests.createdAt));

    const scoped = rows.map(({ req: r, teamName }) => {
      const isOwner = Boolean(uid && r.ownerUid && r.ownerUid === uid);
      const canSeePrivate = isAdmin || isOwner || r.isSimulated || !r.isPrivate;
      return {
        id: r.id,
        requestCode: r.requestCode,
        emergencyType: r.emergencyType,
        severity: r.severity,
        description: canSeePrivate
          ? r.description
          : 'Private emergency request details restricted to requester and authorized operators.',
        locationText: canSeePrivate ? r.locationText : `${r.city || r.sector} (approximate zone)`,
        sector: r.sector,
        state: r.state ?? '',
        district: r.district ?? '',
        taluka: r.taluka ?? '',
        city: r.city ?? '',
        peopleAffected: r.peopleAffected ?? 1,
        contactInfo: canSeePrivate ? r.contactInfo : '',
        status: r.status,
        assignedTeamId: r.assignedTeamId,
        assignedTeamName: teamName,
        priorityScore: r.priorityScore,
        isPrivate: r.isPrivate,
        isSimulated: r.isSimulated,
        syncedFromOffline: r.syncedFromOffline,
        clientLocalId: isOwner ? r.clientLocalId : null,
        isOwner,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      };
    });

    res.json({ requests: scoped });
  } catch (error) {
    console.error('Failed to list emergency requests:', error);
    res.status(500).json({ error: 'Unable to load emergency requests.' });
  }
});

const createSosSchema = z.object({
  emergencyType: z.string().trim().min(2).max(80),
  severity: z.enum(['low', 'moderate', 'high', 'critical']),
  description: z.string().trim().min(5).max(1000),
  locationText: z.string().trim().min(2).max(200),
  sector: z.string().trim().min(2).max(60).optional().default('Central Sector'),
  state: z.string().trim().min(2).max(80).optional().default(''),
  district: z.string().trim().min(2).max(80).optional().default(''),
  taluka: z.string().trim().max(80).optional().default(''),
  city: z.string().trim().min(2).max(80).optional().default(''),
  peopleAffected: z.number().int().min(1).max(100000).optional().default(1),
  contactInfo: z.string().trim().max(120).optional().default(''),
  syncedFromOffline: z.boolean().optional().default(false),
  clientLocalId: z.string().trim().max(80).optional(),
});

app.post('/api/emergency-requests', optionalAuth, async (req: AuthRequest, res) => {
  const parsed = createSosSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid SOS request details.' });
    return;
  }

  try {
    await ensureSeeded();

    // Idempotent offline sync protection
    if (parsed.data.clientLocalId) {
      const [existing] = await db
        .select()
        .from(emergencyRequests)
        .where(eq(emergencyRequests.clientLocalId, parsed.data.clientLocalId))
        .limit(1);
      if (existing) {
        res.status(200).json({
          request: existing,
          duplicate: true,
          message: 'Offline request was already synced to the database.',
        });
        return;
      }
    }

    const sevScore: Record<string, number> = { low: 32, moderate: 58, high: 80, critical: 96 };
    const code = `SOS-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    const [created] = await db
      .insert(emergencyRequests)
      .values({
        requestCode: code,
        ownerUid: req.user?.uid ?? null,
        emergencyType: parsed.data.emergencyType,
        severity: parsed.data.severity,
        description: parsed.data.description,
        locationText: parsed.data.locationText,
        sector: parsed.data.sector,
        state: parsed.data.state,
        district: parsed.data.district,
        taluka: parsed.data.taluka,
        city: parsed.data.city,
        peopleAffected: parsed.data.peopleAffected,
        contactInfo: parsed.data.contactInfo ?? '',
        status: 'received',
        priorityScore: sevScore[parsed.data.severity] ?? 60,
        isPrivate: true,
        isSimulated: false,
        syncedFromOffline: parsed.data.syncedFromOffline,
        clientLocalId: parsed.data.clientLocalId ?? null,
      })
      .returning();

    await writeAudit(
      req.user?.uid ?? null,
      req.user ? 'authenticated_user' : 'public_sos',
      'CREATE_SOS_REQUEST',
      'emergency_request',
      created.requestCode,
      { severity: created.severity, syncedFromOffline: created.syncedFromOffline },
    );

    res.status(201).json({
      request: created,
      message:
        'RESQTRIX is not currently connected to government emergency dispatch services. Submitting an SOS records a request within this application and does not dispatch rescue assistance. For immediate emergencies in India, call 112.',
    });
  } catch (error) {
    console.error('SOS creation failed:', error);
    res.status(500).json({ error: 'Database could not record your SOS request.' });
  }
});

const updateSosSchema = z.object({
  status: z.enum(['received', 'under_review', 'team_assigned', 'team_dispatched', 'completed']).optional(),
  assignedTeamId: z.number().int().positive().nullable().optional(),
});

app.patch('/api/emergency-requests/:id', optionalAuth, async (req: AuthRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid request ID.' });
    return;
  }
  const parsed = updateSosSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid status update payload.' });
    return;
  }
  try {
    const [existing] = await db.select().from(emergencyRequests).where(eq(emergencyRequests.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Emergency request not found.' });
      return;
    }

    const isAdmin = req.user?.email?.toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase();
    const isOwner = Boolean(req.user?.uid && existing.ownerUid === req.user.uid);
    if (!existing.isSimulated && !isAdmin && !isOwner) {
      res.status(403).json({ error: 'Sign in as the requester or command admin to modify this request.' });
      return;
    }

    const [updated] = await db
      .update(emergencyRequests)
      .set({
        ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
        ...(parsed.data.assignedTeamId !== undefined ? { assignedTeamId: parsed.data.assignedTeamId } : {}),
        updatedAt: new Date(),
      })
      .where(eq(emergencyRequests.id, id))
      .returning();

    await writeAudit(
      req.user?.uid ?? null,
      isAdmin ? 'admin' : 'operator',
      'UPDATE_SOS_STATUS',
      'emergency_request',
      updated.requestCode,
      parsed.data,
    );

    res.json({ request: updated });
  } catch (error) {
    console.error('SOS update failed:', error);
    res.status(500).json({ error: 'Unable to update request status.' });
  }
});

app.delete('/api/emergency-requests/:id', requireAuth, async (req: AuthRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid request ID.' });
    return;
  }
  try {
    const [existing] = await db.select().from(emergencyRequests).where(eq(emergencyRequests.id, id)).limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Emergency request not found.' });
      return;
    }
    const isAdmin = req.user?.email?.toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase();
    const isOwner = existing.ownerUid === req.user?.uid;
    if (!isAdmin && !isOwner && !existing.isSimulated) {
      res.status(403).json({ error: 'You do not have permission to delete this request.' });
      return;
    }
    await db.delete(emergencyRequests).where(eq(emergencyRequests.id, id));
    await writeAudit(req.user!.uid, isAdmin ? 'admin' : 'user', 'DELETE_SOS_REQUEST', 'emergency_request', existing.requestCode);
    res.json({ deletedId: id });
  } catch (error) {
    console.error('SOS delete failed:', error);
    res.status(500).json({ error: 'Unable to delete emergency request.' });
  }
});

// Resources & Smart Optimizer
app.get('/api/resources', async (_req, res) => {
  try {
    await ensureSeeded();
    const [resources, allocations] = await Promise.all([
      db.select().from(resourceInventory).orderBy(asc(resourceInventory.id)),
      db
        .select()
        .from(resourceAllocations)
        .where(sql`${resourceAllocations.simulationId} IS NULL`)
        .orderBy(desc(resourceAllocations.priorityScore)),
    ]);
    res.json({ resources, allocations });
  } catch (error) {
    console.error('Resources fetch failed:', error);
    res.status(500).json({ error: 'Unable to load resources.' });
  }
});

const resourcePatchSchema = z.object({
  availableQuantity: z.number().int().min(0).max(500000),
  estimatedDemand: z.number().int().min(0).max(500000).optional(),
});

app.patch('/api/resources/:id', optionalAuth, async (req: AuthRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid resource ID.' });
    return;
  }
  const parsed = resourcePatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid resource quantities.' });
    return;
  }
  try {
    const [updated] = await db
      .update(resourceInventory)
      .set({
        availableQuantity: parsed.data.availableQuantity,
        ...(parsed.data.estimatedDemand !== undefined ? { estimatedDemand: parsed.data.estimatedDemand } : {}),
        updatedAt: new Date(),
      })
      .where(eq(resourceInventory.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Resource not found.' });
      return;
    }
    await writeAudit(
      req.user?.uid ?? null,
      req.user ? 'operator' : 'guest_demo',
      'UPDATE_RESOURCE_INVENTORY',
      'resource',
      updated.resourceKey,
      parsed.data,
    );
    res.json({ resource: updated });
  } catch (error) {
    console.error('Resource update failed:', error);
    res.status(500).json({ error: 'Unable to update resource inventory.' });
  }
});

app.post('/api/resources/optimize', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const [events, resources, roads, teams, locs] = await Promise.all([
      db.select().from(crisisEvents),
      db.select().from(resourceInventory),
      db.select().from(roadSegments),
      db.select().from(rescueTeams),
      db.select().from(safeLocations),
    ]);

    const blockedRoads = roads.filter((r) => r.status === 'blocked').length;
    const availableTeams = teams.filter((t) => t.status === 'available').length;
    const availableShelter = locs
      .filter((l) => l.locationType === 'shelter' && l.status !== 'unverified')
      .reduce((sum, l) => sum + l.availableCapacity, 0);

    const result = runResourceOptimization({
      events,
      resources,
      scenarioModifiers: {
        blockedRoadCountBase: blockedRoads,
        availableTeamsBase: availableTeams,
        availableShelterBase: availableShelter,
      },
    });

    await db.transaction(async (tx) => {
      await tx.delete(resourceAllocations).where(sql`${resourceAllocations.simulationId} IS NULL`);
      if (result.allocations.length > 0) {
        await tx.insert(resourceAllocations).values(
          result.allocations.map((a) => ({
            ...a,
            isSimulated: true,
          })),
        );
      }
    });

    const refreshed = await db
      .select()
      .from(resourceAllocations)
      .where(sql`${resourceAllocations.simulationId} IS NULL`)
      .orderBy(desc(resourceAllocations.priorityScore));

    await writeAudit(
      req.user?.uid ?? null,
      req.user ? 'operator' : 'guest_demo',
      'RUN_RESOURCE_OPTIMIZER',
      'allocation',
      'baseline',
      { coveragePercent: result.snapshot.coveragePercent, totalUnmet: result.snapshot.totalUnmet },
    );

    res.json({ snapshot: result.snapshot, allocations: refreshed });
  } catch (error) {
    console.error('Optimization failed:', error);
    res.status(500).json({ error: 'Unable to run resource optimizer.' });
  }
});

// What-If Crisis Simulator
app.get('/api/simulations', async (_req, res) => {
  try {
    await ensureSeeded();
    const rows = await db.select().from(whatIfSimulations).orderBy(desc(whatIfSimulations.createdAt)).limit(25);
    res.json({ simulations: rows });
  } catch (error) {
    console.error('Simulations list failed:', error);
    res.status(500).json({ error: 'Unable to load simulation history.' });
  }
});

const whatIfSchema = z.object({
  title: z.string().trim().min(3).max(120),
  scenarioType: z.enum([
    'road_blocked',
    'shelter_reduced',
    'water_limited',
    'team_unavailable',
    'population_surge',
    'custom',
  ]),
  waterReductionPct: z.number().min(0).max(90).optional().default(0),
  shelterReductionPct: z.number().min(0).max(90).optional().default(0),
  populationIncreasePct: z.number().min(0).max(200).optional().default(0),
  unavailableTeams: z.number().int().min(0).max(10).optional().default(0),
  extraBlockedRoads: z.number().int().min(0).max(6).optional().default(0),
});

app.post('/api/simulations/run', optionalAuth, async (req: AuthRequest, res) => {
  const parsed = whatIfSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid simulation parameters.' });
    return;
  }

  try {
    await ensureSeeded();
    const [events, resources, roads, teams, locs] = await Promise.all([
      db.select().from(crisisEvents),
      db.select().from(resourceInventory),
      db.select().from(roadSegments),
      db.select().from(rescueTeams),
      db.select().from(safeLocations),
    ]);

    const blockedBase = roads.filter((r) => r.status === 'blocked').length;
    const teamsBase = teams.filter((t) => t.status === 'available').length;
    const shelterBase = locs
      .filter((l) => l.locationType === 'shelter' && l.status !== 'unverified')
      .reduce((sum, l) => sum + l.availableCapacity, 0);

    const before = runResourceOptimization({
      events,
      resources,
      scenarioModifiers: {
        blockedRoadCountBase: blockedBase,
        availableTeamsBase: teamsBase,
        availableShelterBase: shelterBase,
      },
    });

    const p = parsed.data;
    const after = runResourceOptimization({
      events,
      resources,
      scenarioModifiers: {
        waterMultiplier: 1 - p.waterReductionPct / 100,
        shelterMultiplier: 1 - p.shelterReductionPct / 100,
        populationMultiplier: 1 + p.populationIncreasePct / 100,
        unavailableTeams: p.unavailableTeams,
        blockedRoadExtra: p.extraBlockedRoads,
        blockedRoadCountBase: blockedBase,
        availableTeamsBase: teamsBase,
        availableShelterBase: shelterBase,
      },
    });

    const revisedStrategy: string[] = [];
    if (p.extraBlockedRoads > 0) {
      revisedStrategy.push(
        `Reroute primary logistics via North Arterial Ring to absorb ${p.extraBlockedRoads} additional blocked corridor(s).`,
      );
    }
    if (p.waterReductionPct > 0) {
      revisedStrategy.push(
        `Ration potable water to P1/P2 sectors first and mobilize community water offers to offset -${p.waterReductionPct}% supply.`,
      );
    }
    if (p.shelterReductionPct > 0) {
      revisedStrategy.push(
        `Open overflow staging at Central Horizon Assembly Plaza to mitigate -${p.shelterReductionPct}% indoor shelter capacity.`,
      );
    }
    if (p.unavailableTeams > 0) {
      revisedStrategy.push(
        `Promote standby team FOXTROT-6 and deploy virtual recon drones to offset ${p.unavailableTeams} unavailable team(s).`,
      );
    }
    if (p.populationIncreasePct > 0) {
      revisedStrategy.push(
        `Scale food/medical distribution by +${p.populationIncreasePct}% and trigger emergency volunteer callout.`,
      );
    }
    if (revisedStrategy.length === 0) {
      revisedStrategy.push('Maintain current baseline allocation; monitor active sector thresholds.');
    }

    const [saved] = await db
      .insert(whatIfSimulations)
      .values({
        title: p.title,
        scenarioType: p.scenarioType,
        parameters: {
          waterReductionPct: p.waterReductionPct,
          shelterReductionPct: p.shelterReductionPct,
          populationIncreasePct: p.populationIncreasePct,
          unavailableTeams: p.unavailableTeams,
          extraBlockedRoads: p.extraBlockedRoads,
        },
        beforeSnapshot: before.snapshot as unknown as Record<string, unknown>,
        afterSnapshot: after.snapshot as unknown as Record<string, unknown>,
        revisedStrategy,
        createdByUid: req.user?.uid ?? null,
        isSimulated: true,
      })
      .returning();

    if (after.allocations.length > 0) {
      await db.insert(resourceAllocations).values(
        after.allocations.map((a) => ({
          ...a,
          simulationId: saved.id,
          isSimulated: true,
        })),
      );
    }

    await writeAudit(
      req.user?.uid ?? null,
      req.user ? 'operator' : 'guest_demo',
      'RUN_WHAT_IF_SIMULATION',
      'what_if_simulation',
      String(saved.id),
      { scenarioType: p.scenarioType, coverageAfter: after.snapshot.coveragePercent },
    );

    res.status(201).json({ simulation: saved });
  } catch (error) {
    console.error('What-if simulation failed:', error);
    res.status(500).json({ error: 'Unable to run What-If simulation.' });
  }
});

// Safe Locations (Shelters, Hospitals, Assembly Points)
app.get('/api/safe-locations', async (_req, res) => {
  try {
    await ensureSeeded();
    const rows = await db.select().from(safeLocations).orderBy(asc(safeLocations.name));
    res.json({ safeLocations: rows });
  } catch (error) {
    console.error('Safe locations fetch failed:', error);
    res.status(500).json({ error: 'Unable to load safe locations.' });
  }
});

const safeLocationPatchSchema = z.object({
  availableCapacity: z.number().int().min(0).max(50000).optional(),
  status: z.enum(['open', 'limited', 'full', 'unverified']).optional(),
});

app.patch('/api/safe-locations/:id', optionalAuth, async (req: AuthRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid location ID.' });
    return;
  }
  const parsed = safeLocationPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid location update payload.' });
    return;
  }
  try {
    const [updated] = await db
      .update(safeLocations)
      .set({ ...parsed.data, lastVerifiedAt: new Date() })
      .where(eq(safeLocations.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Location not found.' });
      return;
    }
    res.json({ safeLocation: updated });
  } catch (error) {
    console.error('Safe location update failed:', error);
    res.status(500).json({ error: 'Unable to update location.' });
  }
});

// Virtual Rescue Robots
app.get('/api/robots', async (_req, res) => {
  try {
    await ensureSeeded();
    const rows = await db.select().from(virtualRobots).orderBy(asc(virtualRobots.robotCode));
    res.json({ virtualRobots: rows });
  } catch (error) {
    console.error('Robots list failed:', error);
    res.status(500).json({ error: 'Unable to load virtual robots.' });
  }
});

const robotPatchSchema = z.object({
  assignedTask: z.string().trim().min(2).max(100).optional(),
  targetSector: z.string().trim().min(2).max(60).optional(),
  status: z.enum(['idle', 'en_route', 'working', 'returning', 'charging']).optional(),
  batteryLevel: z.number().int().min(0).max(100).optional(),
  taskProgress: z.number().int().min(0).max(100).optional(),
});

app.patch('/api/robots/:id', optionalAuth, async (req: AuthRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid robot ID.' });
    return;
  }
  const parsed = robotPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid robot update payload.' });
    return;
  }
  try {
    const coords = parsed.data.targetSector ? sectorCoords(parsed.data.targetSector) : null;
    const [updated] = await db
      .update(virtualRobots)
      .set({
        ...parsed.data,
        ...(coords ? { targetX: coords.x + (Math.random() - 0.5) * 4, targetZ: coords.z + (Math.random() - 0.5) * 4 } : {}),
        updatedAt: new Date(),
      })
      .where(eq(virtualRobots.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Virtual robot not found.' });
      return;
    }
    await writeAudit(
      req.user?.uid ?? null,
      req.user ? 'operator' : 'guest_demo',
      'ASSIGN_VIRTUAL_ROBOT',
      'virtual_robot',
      updated.robotCode,
      parsed.data,
    );
    res.json({ robot: updated });
  } catch (error) {
    console.error('Robot update failed:', error);
    res.status(500).json({ error: 'Unable to update virtual robot.' });
  }
});

app.post('/api/robots/tick', optionalAuth, async (_req, res) => {
  try {
    await ensureSeeded();
    const rows = await db.select().from(virtualRobots);
    const updatedRows = [];
    for (const bot of rows) {
      let { status, batteryLevel, taskProgress, xCoord, zCoord } = bot;
      if (status === 'charging') {
        batteryLevel = Math.min(100, batteryLevel + 12);
        if (batteryLevel >= 95) status = 'idle';
      } else if (status === 'en_route') {
        xCoord = xCoord + (bot.targetX - xCoord) * 0.35;
        zCoord = zCoord + (bot.targetZ - zCoord) * 0.35;
        taskProgress = Math.min(100, taskProgress + 12);
        batteryLevel = Math.max(10, batteryLevel - 3);
        const dist = Math.hypot(bot.targetX - xCoord, bot.targetZ - zCoord);
        if (dist < 2.2) status = 'working';
      } else if (status === 'working') {
        taskProgress = Math.min(100, taskProgress + 16);
        batteryLevel = Math.max(10, batteryLevel - 4);
        if (taskProgress >= 100) status = 'returning';
      } else if (status === 'returning') {
        xCoord = xCoord * 0.65;
        zCoord = zCoord * 0.65;
        batteryLevel = Math.max(10, batteryLevel - 2);
        if (Math.hypot(xCoord, zCoord) < 3) {
          status = batteryLevel < 40 ? 'charging' : 'idle';
        }
      }

      const [u] = await db
        .update(virtualRobots)
        .set({ status, batteryLevel, taskProgress, xCoord, zCoord, updatedAt: new Date() })
        .where(eq(virtualRobots.id, bot.id))
        .returning();
      updatedRows.push(u);
    }
    res.json({ virtualRobots: updatedRows });
  } catch (error) {
    console.error('Robot simulation tick failed:', error);
    res.status(500).json({ error: 'Unable to advance robot simulation.' });
  }
});

// Road Segments toggle (for interactive digital twin)
app.patch('/api/roads/:id', optionalAuth, async (req: AuthRequest, res) => {
  const id = parseIntId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid road ID.' });
    return;
  }
  const parsed = z
    .object({
      status: z.enum(['open', 'congested', 'blocked']),
      reason: z.string().trim().max(240).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid road status payload.' });
    return;
  }
  try {
    const [updated] = await db
      .update(roadSegments)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(roadSegments.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Road segment not found.' });
      return;
    }
    res.json({ road: updated });
  } catch (error) {
    console.error('Road update failed:', error);
    res.status(500).json({ error: 'Unable to update road segment.' });
  }
});

// Rescue teams
app.get('/api/rescue-teams', async (_req, res) => {
  try {
    await ensureSeeded();
    const rows = await db.select().from(rescueTeams).orderBy(asc(rescueTeams.code));
    res.json({ rescueTeams: rows });
  } catch (error) {
    console.error('Rescue teams list failed:', error);
    res.status(500).json({ error: 'Unable to load rescue teams.' });
  }
});

// Community Help Network (privacy-conscious: no personal contact info!)
app.get('/api/community', async (_req, res) => {
  try {
    await ensureSeeded();
    const rows = await db
      .select({
        id: communityAssistance.id,
        entryType: communityAssistance.entryType,
        title: communityAssistance.title,
        sector: communityAssistance.sector,
        category: communityAssistance.category,
        description: communityAssistance.description,
        quantityOrCount: communityAssistance.quantityOrCount,
        status: communityAssistance.status,
        generalArea: communityAssistance.generalArea,
        isSimulated: communityAssistance.isSimulated,
        createdAt: communityAssistance.createdAt,
      })
      .from(communityAssistance)
      .orderBy(desc(communityAssistance.createdAt));
    res.json({ communityAssistance: rows });
  } catch (error) {
    console.error('Community list failed:', error);
    res.status(500).json({ error: 'Unable to load community network entries.' });
  }
});

const createCommunitySchema = z.object({
  entryType: z.enum(['relief_centre', 'volunteer_group', 'supply_offer', 'community_need']),
  title: z.string().trim().min(3).max(120),
  sector: z.string().trim().min(2).max(60),
  category: z.string().trim().min(2).max(60),
  description: z.string().trim().min(5).max(600),
  quantityOrCount: z.string().trim().min(1).max(80),
  generalArea: z.string().trim().min(3).max(120),
});

app.post('/api/community', optionalAuth, async (req: AuthRequest, res) => {
  const parsed = createCommunitySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid community entry.' });
    return;
  }
  try {
    await ensureSeeded();
    const [created] = await db
      .insert(communityAssistance)
      .values({
        ...parsed.data,
        status: 'pending',
        ownerUid: req.user?.uid ?? null,
        isSimulated: false,
      })
      .returning();
    await writeAudit(
      req.user?.uid ?? null,
      req.user ? 'authenticated_user' : 'community_guest',
      'CREATE_COMMUNITY_ENTRY',
      'community_assistance',
      String(created.id),
      { entryType: created.entryType, sector: created.sector },
    );
    res.status(201).json({ entry: created });
  } catch (error) {
    console.error('Community entry insert failed:', error);
    res.status(500).json({ error: 'Unable to save community assistance entry.' });
  }
});

// Audit Logs (auth-protected for accountability)
app.get('/api/audit-logs', requireAuth, async (req: AuthRequest, res) => {
  try {
    const isAdmin = req.user?.email?.toLowerCase() === INITIAL_ADMIN_EMAIL.toLowerCase();
    const rows = isAdmin
      ? await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(50)
      : await db
          .select()
          .from(auditLogs)
          .where(and(eq(auditLogs.actorUid, req.user!.uid)))
          .orderBy(desc(auditLogs.createdAt))
          .limit(30);
    res.json({ auditLogs: rows });
  } catch (error) {
    console.error('Audit logs list failed:', error);
    res.status(500).json({ error: 'Unable to load audit logs.' });
  }
});

// Mount Vite in dev or static dist in production
async function startServer() {
  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`RESQTRIX server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start RESQTRIX server:', err);
  process.exit(1);
});
