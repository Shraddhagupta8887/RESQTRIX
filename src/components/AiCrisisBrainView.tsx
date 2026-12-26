import { useState, type FormEvent } from 'react';
import { BrainCircuit, CheckCircle2, ShieldCheck, AlertCircle, Trash2 } from 'lucide-react';
import type { CrisisEvent } from '../types/resqtrix.ts';
import { apiFetch } from '../lib/firebase.ts';
import { SECTORS, severityTextClass } from '../lib/formatters.ts';
import { saveLocalReport } from '../lib/offlineDb.ts';
import { runDeterministicCrisisEngine, type CrisisAnalysisResult } from '../lib/crisisEngine.ts';

interface Props {
  crisisEvents: CrisisEvent[];
  aiConfigured: boolean;
  isOnline: boolean;
  isSignedIn: boolean;
  onRefresh: () => Promise<void>;
}

const CRISIS_TYPES = [
  'Flood',
  'Earthquake',
  'Fire',
  'Cyclone',
  'Industrial Hazard',
  'Medical Surge',
  'Landslide',
  'Heatwave',
];

export default function AiCrisisBrainView({
  crisisEvents,
  aiConfigured,
  isOnline,
  isSignedIn,
  onRefresh,
}: Props) {
  const [crisisType, setCrisisType] = useState('Flood');
  const [locationName, setLocationName] = useState('Harbour Underpass Sector 3');
  const [sector, setSector] = useState<string>(SECTORS[0]);
  const [severity, setSeverity] = useState<'low' | 'moderate' | 'high' | 'critical'>('high');
  const [affectedPopulation, setAffectedPopulation] = useState(950);
  const [availableResourcesSummary, setAvailableResourcesSummary] = useState(
    '2 water tankers, 1 triage clinic, 150 shelter cots nearby',
  );
  const [additionalDetails, setAdditionalDetails] = useState(
    'Rapidly rising runoff affecting pedestrian crossings and ground-floor housing.',
  );
  const [useSimulatedMode, setUseSimulatedMode] = useState(!aiConfigured);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [result, setResult] = useState<CrisisAnalysisResult | null>(null);

  const handleAnalyze = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (locationName.trim().length < 2) {
      setError('Please enter a valid location name.');
      return;
    }
    if (!Number.isFinite(affectedPopulation) || affectedPopulation < 1) {
      setError('Estimated affected population must be at least 1.');
      return;
    }

    setLoading(true);
    try {
      if (!isOnline) {
        const localResult = runDeterministicCrisisEngine({
          crisisType,
          locationName,
          sector,
          severity,
          affectedPopulation,
          availableResourcesSummary,
          additionalDetails,
        });
        setResult(localResult);
        await saveLocalReport({
          id: `local-ai-${Date.now()}`,
          kind: 'ai_analysis',
          title: localResult.title,
          data: localResult as unknown as Record<string, unknown>,
          savedAt: new Date().toISOString(),
        });
        setNotice('Offline mode active: generated using the local transparent rule engine and saved on this device.');
        return;
      }

      const res = await apiFetch('/api/crisis/analyze', {
        method: 'POST',
        body: JSON.stringify({
          crisisType,
          locationName: locationName.trim(),
          sector,
          severity,
          affectedPopulation: Math.round(affectedPopulation),
          availableResourcesSummary,
          additionalDetails,
          useSimulatedMode,
          saveToDatabase: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Analysis request failed.');
      }
      setResult(data.analysis as CrisisAnalysisResult);
      await saveLocalReport({
        id: `ai-${Date.now()}`,
        kind: 'ai_analysis',
        title: data.analysis.title,
        data: data.analysis,
        savedAt: new Date().toISOString(),
      });
      setNotice(
        data.analysis.analysisSource === 'gemini_ai'
          ? 'Generated via server-side Gemini AI advisory and stored in the database.'
          : 'Generated via transparent Simulated Rule Engine and stored in the database.',
      );
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run crisis analysis.');
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (id: number, status: CrisisEvent['status']) => {
    try {
      const res = await apiFetch(`/api/crisis-events/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const d = await res.json();
        throw new Error(d.error || 'Update failed');
      }
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update event status.');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      const res = await apiFetch(`/api/crisis-events/${id}`, { method: 'DELETE' });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Sign in required to delete events.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete crisis event.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#292522] md:text-3xl">AI Crisis Intelligence</h1>
          <p className="mt-1 text-sm text-[#77716C]">
            Transparent triage recommendations with explicit reasoning. Human operators retain final decision control.
          </p>
        </div>
        <div className="text-xs text-[#77716C]">
          Engine:{' '}
          <span className={aiConfigured && !useSimulatedMode && isOnline ? 'text-[#8B6F5C] font-medium' : 'text-[#B87A1E] font-medium'}>
            {aiConfigured && !useSimulatedMode && isOnline ? 'Server Gemini AI' : 'Simulated Rule Engine (Demo)'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Form */}
        <form onSubmit={handleAnalyze} className="rq-panel space-y-4 rounded-xl p-5 xl:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#292522]">Situation Input</h2>
            <BrainCircuit className="h-5 w-5 text-[#8B6F5C]" />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-[#77716C]">Crisis Type</label>
              <select
                value={crisisType}
                onChange={(e) => setCrisisType(e.target.value)}
                className="w-full rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] px-3 py-2 text-sm text-[#292522] focus:border-[#8B6F5C] focus:outline-none"
              >
                {CRISIS_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#77716C]">Severity</label>
              <select
                value={severity}
                onChange={(e) => setSeverity(e.target.value as typeof severity)}
                className="w-full rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] px-3 py-2 text-sm text-[#292522] focus:border-[#8B6F5C] focus:outline-none"
              >
                <option value="low">Low</option>
                <option value="moderate">Moderate</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#77716C]">Location Name</label>
            <input
              type="text"
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              className="w-full rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] px-3 py-2 text-sm text-[#292522] focus:border-[#8B6F5C] focus:outline-none"
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-[#77716C]">City Sector</label>
              <select
                value={sector}
                onChange={(e) => setSector(e.target.value)}
                className="w-full rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] px-3 py-2 text-sm text-[#292522] focus:border-[#8B6F5C] focus:outline-none"
              >
                {SECTORS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs text-[#77716C]">Estimated Affected Population</label>
              <input
                type="number"
                min={1}
                max={5000000}
                value={affectedPopulation}
                onChange={(e) => setAffectedPopulation(Number(e.target.value))}
                className="w-full rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] px-3 py-2 font-mono text-sm text-[#292522] tabular-nums focus:border-[#8B6F5C] focus:outline-none"
                required
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#77716C]">Available Local Resources</label>
            <input
              type="text"
              value={availableResourcesSummary}
              onChange={(e) => setAvailableResourcesSummary(e.target.value)}
              className="w-full rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] px-3 py-2 text-sm text-[#292522] focus:border-[#8B6F5C] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#77716C]">Additional Situation Details</label>
            <textarea
              rows={3}
              value={additionalDetails}
              onChange={(e) => setAdditionalDetails(e.target.value)}
              className="w-full rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] px-3 py-2 text-sm text-[#292522] focus:border-[#8B6F5C] focus:outline-none"
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-[#77716C]">
            <input
              type="checkbox"
              checked={useSimulatedMode || !aiConfigured}
              disabled={!aiConfigured}
              onChange={(e) => setUseSimulatedMode(e.target.checked)}
              className="rounded border-[#E5E4E2] bg-white accent-[#8B6F5C]"
            />
            <span>
              Use transparent rule-based simulation engine
              {!aiConfigured && ' (live AI key not configured)'}
            </span>
          </label>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-[#D9534F]/40 bg-[#FDF2F2] p-3 text-xs text-[#A1332F]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="flex items-start gap-2 rounded-lg border border-[#B49A86]/55 bg-[#E6E0F0] p-3 text-xs text-[#292522]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="rq-btn-ai w-full rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-60"
          >
            {loading ? 'Analyzing Scenario...' : 'Generate Crisis Assessment'}
          </button>
        </form>

        {/* Output */}
        <div className="rq-panel flex flex-col rounded-xl p-5 xl:col-span-7">
          {!result ? (
            <div className="flex flex-1 flex-col items-center justify-center py-12 text-center">
              <BrainCircuit className="h-10 w-10 text-[#8B6F5C]/55" />
              <h3 className="font-display mt-3 text-lg font-semibold text-[#292522]">
                Ready for Situation Analysis
              </h3>
              <p className="mt-1 max-w-md text-sm text-[#77716C]">
                Submit the crisis parameters on the left to produce priority scoring, recommended actions, resource
                requirements, and step-by-step explanations.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5E4E2] pb-4">
                <div>
                  <div className="text-xs font-medium text-[#8B6F5C]">
                    {result.analysisSource === 'gemini_ai'
                      ? 'Gemini AI Advisory Output'
                      : 'Simulated AI Insights (Rule-Based Demo Engine)'}
                  </div>
                  <h3 className="font-display mt-1 text-xl font-bold text-[#292522]">{result.title}</h3>
                </div>
                <div className="text-right">
                  <div className="font-mono text-2xl font-bold text-[#B87A1E] tabular-nums">
                    {result.priorityScore}/100
                  </div>
                  <div className="text-xs text-[#77716C]">{result.priorityLevel}</div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] p-3.5">
                  <div className="text-xs font-medium text-[#77716C]">Severity Assessment</div>
                  <p className="mt-1 text-sm text-[#292522]">{result.severityAssessment}</p>
                </div>
                <div className="rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] p-3.5">
                  <div className="text-xs font-medium text-[#77716C]">Affected-Area Assessment</div>
                  <p className="mt-1 text-sm text-[#292522]">{result.affectedAreaAssessment}</p>
                </div>
              </div>

              <div>
                <h4 className="mb-2 text-sm font-semibold text-[#292522]">Recommended Response Actions</h4>
                <div className="space-y-2.5">
                  {result.recommendedActions.map((item, i) => (
                    <div key={i} className="rounded-lg border border-[#E5E4E2] bg-white p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#292522]">{item.action}</span>
                        <span className="font-mono text-[#8B6F5C]">{item.urgency}</span>
                      </div>
                      <p className="mt-1 text-xs text-[#77716C]">Why: {item.reason}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="mb-2 text-sm font-semibold text-[#292522]">Estimated Resource Requirements</h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E5E4E2] text-[#77716C]">
                        <th className="py-2 pr-3 font-medium">Resource</th>
                        <th className="py-2 pr-3 text-right font-medium">Quantity</th>
                        <th className="py-2 font-medium">Rationale</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5E4E2]">
                      {result.resourceRequirements.map((req, i) => (
                        <tr key={i}>
                          <td className="py-2 pr-3 font-medium text-[#292522]">{req.resource}</td>
                          <td className="py-2 pr-3 text-right font-mono text-[#292522] tabular-nums">
                            {req.quantity.toLocaleString()} {req.unit}
                          </td>
                          <td className="py-2 text-[#77716C]">{req.rationale}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] p-3.5 text-xs text-[#77716C]">
                <div className="font-medium text-[#292522]">Transparent Reasoning</div>
                <p className="mt-1 leading-relaxed">{result.reasoning}</p>
              </div>

              <div className="flex items-start gap-2 rounded-lg border border-[#36856A]/40 bg-[#EEF7F3] p-3 text-xs text-[#26644E]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{result.humanControlNote}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Stored Crisis Events Table */}
      <div className="rq-panel rounded-xl p-5">
        <h2 className="font-display mb-3 text-lg font-semibold text-[#292522]">Stored Crisis Events (Database)</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5E4E2] text-[#77716C]">
                <th className="py-2.5 pr-4 font-medium">Code</th>
                <th className="py-2.5 pr-4 font-medium">Title &amp; Sector</th>
                <th className="py-2.5 pr-4 font-medium">Severity</th>
                <th className="py-2.5 pr-4 text-right font-medium">Affected</th>
                <th className="py-2.5 pr-4 font-medium">Source</th>
                <th className="py-2.5 pr-4 font-medium">Status</th>
                {isSignedIn && <th className="py-2.5 text-right font-medium">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E4E2]">
              {crisisEvents.map((ev) => (
                <tr key={ev.id} className="hover:bg-white">
                  <td className="py-3 pr-4 font-mono text-[#8B6F5C]">{ev.code}</td>
                  <td className="py-3 pr-4">
                    <div className="font-medium text-[#292522]">{ev.title}</div>
                    <div className="text-[11px] text-[#77716C]">{ev.sector}</div>
                  </td>
                  <td className={`py-3 pr-4 font-medium capitalize ${severityTextClass(ev.severity)}`}>
                    {ev.severity} · {ev.priorityScore}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono text-[#292522] tabular-nums">
                    {ev.affectedPopulation.toLocaleString()}
                  </td>
                  <td className="py-3 pr-4 text-[#77716C]">
                    {ev.analysisSource === 'gemini_ai' ? 'Gemini AI' : 'Rule Engine'}
                  </td>
                  <td className="py-3 pr-4">
                    <select
                      value={ev.status}
                      onChange={(e) => handleStatusChange(ev.id, e.target.value as CrisisEvent['status'])}
                      className="rounded-md border border-[#E5E4E2] bg-[#FAF9F7] px-2 py-1 text-[11px] text-[#292522]"
                    >
                      <option value="active">Active</option>
                      <option value="monitoring">Monitoring</option>
                      <option value="contained">Contained</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </td>
                  {isSignedIn && (
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDelete(ev.id)}
                        className="rounded-md p-1.5 text-[#77716C] hover:bg-[#FDF2F2] hover:text-[#A1332F]"
                        title="Delete event"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
