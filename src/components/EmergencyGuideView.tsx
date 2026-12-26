import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  ExternalLink,
  Info,
  Loader2,
  Navigation,
  Phone,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import type { LiveAlertItem, RealFacility, SelectedLocation } from '../types/resqtrix.ts';
import LgdLocationSelector from './LgdLocationSelector.tsx';

interface Props {
  defaultLocation: SelectedLocation;
  isOnline: boolean;
}

interface GuideResponse {
  verifiedFacts: {
    locationChecked: string;
    coordinates: { lat: number; lon: number } | null;
    ndmaFeedStatus: string;
    ndmaLastUpdated: string | null;
    matchingAlerts: LiveAlertItem[];
    facilitiesStatus: string;
    nearbyFacilities: RealFacility[];
  };
  aiStatus: 'GENERATED' | 'UNAVAILABLE';
  aiError: string | null;
  aiGuidance: {
    situationSummary: string;
    followUpQuestions: string[];
    guidanceSteps: Array<{ step: string; priority: 'Immediate' | 'Next' | 'Prepare'; rationale: string }>;
    whatToAvoid: string[];
    whenToCallEmergency: string;
  } | null;
  officialContacts: Array<{ label: string; number: string }>;
  unavailableInfo: string[];
  sourceCitations: Array<{ name: string; url: string; status: string }>;
  generatedAt: string;
}

const GUIDE_TYPES = [
  'Flood / Waterlogging',
  'Heavy Rain / Cyclone / Storm',
  'Medical Emergency',
  'Fire / Smoke Hazard',
  'Building Damage / Earthquake',
  'Landslide / Road Cut-off',
  'Heatwave / Dehydration',
  'Missing Person / Stranded',
  'Other Emergency',
];

export default function EmergencyGuideView({ defaultLocation, isOnline }: Props) {
  const [location, setLocation] = useState<SelectedLocation>(defaultLocation);
  const [emergencyType, setEmergencyType] = useState(GUIDE_TYPES[0]);
  const [peopleAffected, setPeopleAffected] = useState('1');
  const [immediateDanger, setImmediateDanger] = useState<'yes' | 'unsure' | 'no'>('unsure');
  const [whatHappened, setWhatHappened] = useState('');
  const [currentSituation, setCurrentSituation] = useState('');
  const [followUpAnswers, setFollowUpAnswers] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GuideResponse | null>(null);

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
    if (!location.state || !location.district || !location.city) {
      setError('Please select State, District, and City/Town so live alerts and facilities can be checked.');
      return;
    }
    if (whatHappened.trim().length < 5) {
      setError('Please briefly describe what happened (at least 5 characters).');
      return;
    }
    if (!isOnline) {
      setError('Offline — AI Emergency Guide requires connectivity to check live NDMA alerts, real facilities, and Gemini AI. For immediate emergencies in India, call 112.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/emergency-guide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          whatHappened: whatHappened.trim(),
          emergencyType,
          state: location.state,
          district: location.district,
          taluka: location.taluka ?? '',
          city: location.city,
          peopleAffected: Math.max(1, Number.parseInt(peopleAffected, 10) || 1),
          immediateDanger,
          currentSituation: currentSituation.trim(),
          followUpAnswers: followUpAnswers.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate emergency guidance.');
      setResult(data as GuideResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Emergency guide request failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2 text-xs font-semibold text-[#8B6F5C]">
          <BrainCircuit className="h-4 w-4" />
          <span>AI Intelligence · Verified Live Context + Safety Guidance</span>
        </div>
        <h1 className="font-display mt-1 text-2xl font-bold text-[#8B6F5C] md:text-3xl">
          AI Emergency Intelligence Guide
        </h1>
        <p className="mt-1 text-sm text-[#77716C]">
          Checks real NDMA SACHET official alerts and real mapped OpenStreetMap facilities for your area, and clearly separates verified facts from AI-generated guidance.
        </p>
      </div>

      {/* Prominent Official Emergency Numbers Strip */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
        {[
          { label: 'National Emergency', num: '112' },
          { label: 'Ambulance', num: '108' },
          { label: 'Fire & Rescue', num: '101' },
          { label: 'Police', num: '100' },
          { label: 'NDMA Helpline', num: '1078' },
        ].map((c) => (
          <a
            key={c.num}
            href={`tel:${c.num}`}
            className="flex items-center justify-between rounded-xl border border-[#D9534F]/35 bg-[#FDF2F2] px-3 py-2.5 shadow-xs transition-colors hover:border-[#D9534F]/60 hover:bg-[#FCE8E8]"
          >
            <div className="min-w-0">
              <div className="truncate text-[10px] font-medium text-[#A1332F]">{c.label}</div>
              <div className="font-mono text-lg font-bold text-[#292522] tabular-nums">{c.num}</div>
            </div>
            <Phone className="h-4 w-4 shrink-0 text-[#D9534F]" />
          </a>
        ))}
      </div>

      {/* Intake Form */}
      <form onSubmit={handleSubmit} className="rq-panel-ai space-y-4 rounded-xl p-5" noValidate>
        <div className="rounded-lg border border-[#E5E4E2] bg-white p-3.5">
          <div className="mb-2 text-xs font-semibold text-[#8B6F5C]">Where is the situation happening? *</div>
          <LgdLocationSelector value={location} onChange={setLocation} isOnline={isOnline} compact />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#77716C]">Emergency Type *</label>
            <select
              value={emergencyType}
              onChange={(e) => setEmergencyType(e.target.value)}
              className="rq-input w-full rounded-lg px-3 py-2 text-xs"
            >
              {GUIDE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#77716C]">People Affected</label>
            <input
              type="number"
              min={1}
              max={100000}
              value={peopleAffected}
              onChange={(e) => setPeopleAffected(e.target.value)}
              className="rq-input w-full rounded-lg px-3 py-2 font-mono text-xs tabular-nums"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#77716C]">Are you in immediate physical danger?</label>
            <select
              value={immediateDanger}
              onChange={(e) => setImmediateDanger(e.target.value as 'yes' | 'unsure' | 'no')}
              className="rq-input w-full rounded-lg px-3 py-2 text-xs"
            >
              <option value="yes">Yes — immediate danger</option>
              <option value="unsure">Unsure / escalating</option>
              <option value="no">No — safe for now</option>
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[#77716C]">What happened? *</label>
          <textarea
            rows={3}
            value={whatHappened}
            onChange={(e) => setWhatHappened(e.target.value)}
            placeholder="Describe what happened clearly (e.g., water entered ground floor near main road, elderly person needs assistance)..."
            className="rq-input w-full rounded-lg px-3 py-2 text-xs"
            required
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[#77716C]">Current situation (optional)</label>
          <input
            type="text"
            value={currentSituation}
            onChange={(e) => setCurrentSituation(e.target.value)}
            placeholder="Power status, water level, injuries, phone battery, safe floor access..."
            className="rq-input w-full rounded-lg px-3 py-2 text-xs"
          />
        </div>

        {result?.aiGuidance?.followUpQuestions?.length ? (
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#8B6F5C]">
              Follow-up Details (to refine AI guidance)
            </label>
            <textarea
              rows={2}
              value={followUpAnswers}
              onChange={(e) => setFollowUpAnswers(e.target.value)}
              placeholder="Answer the follow-up questions shown below and re-run for updated guidance..."
              className="rq-input w-full rounded-lg border-[#B49A86] px-3 py-2 text-xs focus:border-[#8B6F5C]"
            />
          </div>
        ) : null}

        {error && (
          <div className="rounded-lg border border-[#D9534F]/40 bg-[#FDF2F2] px-3 py-2 text-xs text-[#A1332F]">
            {error}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] text-[#77716C]">
            Never invents safe routes, hospital bed availability, or rescue ETAs.
          </span>
          <button
            type="submit"
            disabled={loading || !isOnline}
            className="rq-btn-primary inline-flex items-center gap-2 rounded-lg px-5 py-2.5 text-xs font-semibold"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {loading ? 'Checking live data & generating guide...' : 'Check Verified Data & Get Guidance'}
          </button>
        </div>
      </form>

      {/* Output: Strictly Separated Verified Facts vs AI Guidance */}
      {result && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* LEFT: Verified Real-World Facts */}
          <div className="space-y-4 xl:col-span-6">
            <div className="rq-panel-glow rounded-xl p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-[#36856A]" />
                  <h2 className="font-display text-lg font-semibold text-[#292522]">Verified Facts</h2>
                </div>
                <span className="rounded bg-[#EEF7F3] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#36856A]">
                  OFFICIAL / OSM DATA
                </span>
              </div>

              <div className="text-xs text-[#77716C]">
                Checked location: <span className="font-medium text-[#292522]">{result.verifiedFacts.locationChecked}</span>
                {result.verifiedFacts.coordinates && (
                  <span className="ml-2 font-mono text-[11px] tabular-nums">
                    ({result.verifiedFacts.coordinates.lat.toFixed(4)}, {result.verifiedFacts.coordinates.lon.toFixed(4)})
                  </span>
                )}
              </div>

              {/* Matching Official Alerts */}
              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#292522]">
                  <span>Active NDMA SACHET Alerts ({result.verifiedFacts.matchingAlerts.length})</span>
                  <span className="font-mono text-[10px] text-[#36856A]">
                    {result.verifiedFacts.ndmaFeedStatus}
                  </span>
                </div>
                {result.verifiedFacts.matchingAlerts.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#E5E4E2] bg-[#FAF9F7] p-3 text-xs text-[#77716C]">
                    No matching active NDMA SACHET alerts found for this district/state in the latest official feed.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {result.verifiedFacts.matchingAlerts.map((a) => (
                      <div key={a.identifier} className="rounded-lg border border-[#D69A42]/45 bg-[#FDF7EC] p-3 text-xs">
                        <div className="font-semibold text-[#B87A1E]">
                          {a.severity} · {a.event}
                        </div>
                        <div className="mt-0.5 font-medium text-[#292522]">{a.headline}</div>
                        <div className="mt-0.5 text-[11px] text-[#77716C]">{a.areaDesc}</div>
                        {a.instruction && (
                          <div className="mt-1 text-[11px] text-[#7D5311]">
                            <span className="font-semibold">Official instruction:</span> {a.instruction}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Real Mapped Facilities */}
              <div className="mt-4">
                <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#292522]">
                  <span>Nearby Mapped Facilities (OpenStreetMap)</span>
                  <span className="font-mono text-[10px] text-[#8B6F5C]">
                    {result.verifiedFacts.facilitiesStatus}
                  </span>
                </div>
                {result.verifiedFacts.nearbyFacilities.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#E5E4E2] bg-[#FAF9F7] p-3 text-xs text-[#77716C]">
                    No named emergency facilities returned within 8 km from OpenStreetMap.
                  </div>
                ) : (
                  <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                    {result.verifiedFacts.nearbyFacilities.map((f) => (
                      <div key={f.id} className="rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] p-3 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-semibold text-[#292522]">{f.name}</div>
                            <div className="text-[11px] font-medium text-[#8B6F5C]">{f.categoryLabel}</div>
                            <div className="mt-0.5 text-[11px] text-[#77716C]">{f.address}</div>
                            <div className="mt-0.5 text-[10px] font-medium text-[#B87A1E]">
                              Operational status &amp; capacity UNVERIFIED
                            </div>
                          </div>
                          <a
                            href={f.directionsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#8B6F5C]/35 bg-white px-2 py-1 text-[10px] font-semibold text-[#8B6F5C] transition-colors hover:bg-[#F2EFF7]"
                          >
                            <Navigation className="h-3 w-3" />
                            Route
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Unavailable Info & Citations */}
            <div className="rq-panel rounded-xl p-4 text-xs">
              <div className="mb-2 flex items-center gap-1.5 font-semibold text-[#B87A1E]">
                <Info className="h-4 w-4" />
                <span>What Information Is NOT Available</span>
              </div>
              <ul className="list-disc space-y-1 pl-4 text-[#77716C]">
                {result.unavailableInfo.map((u, i) => (
                  <li key={i}>{u}</li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap gap-2 border-t border-[#E5E4E2] pt-3">
                {result.sourceCitations.map((s) => (
                  <a
                    key={s.name}
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-[#E5E4E2] bg-[#FAF9F7] px-2 py-1 text-[10px] text-[#77716C] transition-colors hover:border-[#B49A86] hover:text-[#292522]"
                  >
                    {s.name} ({s.status})
                    <ExternalLink className="h-2.5 w-2.5" />
                  </a>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT: AI-Generated Guidance (Pale Lavender) */}
          <div className="space-y-4 xl:col-span-6">
            <div className="rq-panel-ai rounded-xl p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#8B6F5C]" />
                  <h2 className="font-display text-lg font-semibold text-[#292522]">AI-Generated Guidance</h2>
                </div>
                <span className="rounded bg-[#E6E0F0] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#5A4638]">
                  {result.aiStatus === 'GENERATED' ? 'ADVISORY ONLY' : 'AI UNAVAILABLE'}
                </span>
              </div>

              {result.aiStatus !== 'GENERATED' || !result.aiGuidance ? (
                <div className="rounded-lg border border-[#D69A42]/45 bg-[#FDF7EC] p-4 text-xs text-[#7D5311]">
                  <div className="flex items-center gap-2 font-semibold">
                    <AlertTriangle className="h-4 w-4 text-[#D69A42]" />
                    AI guidance could not be generated right now
                  </div>
                  <p className="mt-1">{result.aiError}</p>
                </div>
              ) : (
                <div className="space-y-4 text-xs">
                  <p className="leading-relaxed text-[#292522]">{result.aiGuidance.situationSummary}</p>

                  <div className="rounded-lg border border-[#D9534F]/40 bg-[#FDF2F2] p-3 text-[#7C2320]">
                    <div className="flex items-center gap-1.5 font-semibold text-[#D9534F]">
                      <ShieldAlert className="h-4 w-4" />
                      When to Call 112 Immediately
                    </div>
                    <p className="mt-1 leading-snug">{result.aiGuidance.whenToCallEmergency}</p>
                  </div>

                  <div>
                    <h3 className="mb-2 text-xs font-semibold text-[#8B6F5C]">
                      Recommended Safety Steps
                    </h3>
                    <div className="space-y-2">
                      {result.aiGuidance.guidanceSteps.map((s, idx) => (
                        <div key={idx} className="rounded-lg border border-[#E5E4E2] bg-white p-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#292522]">{idx + 1}. {s.step}</span>
                            <span className="rounded bg-[#E6E0F0] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#5A4638]">
                              {s.priority}
                            </span>
                          </div>
                          <p className="mt-1 text-[#77716C]">{s.rationale}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {result.aiGuidance.whatToAvoid.length > 0 && (
                    <div>
                      <h3 className="mb-1.5 text-xs font-semibold text-[#B87A1E]">
                        What to Avoid
                      </h3>
                      <ul className="list-disc space-y-1 pl-4 text-[#77716C]">
                        {result.aiGuidance.whatToAvoid.map((w, i) => (
                          <li key={i}>{w}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {result.aiGuidance.followUpQuestions.length > 0 && (
                    <div className="rounded-lg border border-[#C9BDDC] bg-[#E6E0F0]/65 p-3">
                      <h3 className="mb-1.5 text-xs font-semibold text-[#5A4638]">
                        Follow-Up Questions
                      </h3>
                      <ul className="list-disc space-y-1 pl-4 text-[#292522]">
                        {result.aiGuidance.followUpQuestions.map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
