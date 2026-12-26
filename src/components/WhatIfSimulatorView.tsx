import { useState, useEffect } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from 'recharts';
import { Play, Sliders, ArrowRight, AlertCircle } from 'lucide-react';
import type { WhatIfSimulation } from '../types/resqtrix.ts';
import { apiFetch } from '../lib/firebase.ts';
import { formatRelativeTime } from '../lib/formatters.ts';
import { cacheSimulations, getCachedSimulations, saveLocalReport } from '../lib/offlineDb.ts';

interface Props {
  isOnline: boolean;
}

const PRESETS = [
  {
    key: 'road_blocked' as const,
    label: 'Major Road Blocked',
    title: 'Primary Arterial Bridge Blocked',
    waterReductionPct: 0,
    shelterReductionPct: 0,
    populationIncreasePct: 0,
    unavailableTeams: 0,
    extraBlockedRoads: 2,
  },
  {
    key: 'shelter_reduced' as const,
    label: 'Shelter Capacity Drops',
    title: 'Shelter Capacity Reduced (-40%)',
    waterReductionPct: 0,
    shelterReductionPct: 40,
    populationIncreasePct: 0,
    unavailableTeams: 0,
    extraBlockedRoads: 0,
  },
  {
    key: 'water_limited' as const,
    label: 'Water Supply Limited',
    title: 'Potable Water Supply Drop (-35%)',
    waterReductionPct: 35,
    shelterReductionPct: 0,
    populationIncreasePct: 0,
    unavailableTeams: 0,
    extraBlockedRoads: 0,
  },
  {
    key: 'team_unavailable' as const,
    label: 'Rescue Team Offline',
    title: 'Three Rescue Teams Unavailable',
    waterReductionPct: 0,
    shelterReductionPct: 0,
    populationIncreasePct: 0,
    unavailableTeams: 3,
    extraBlockedRoads: 0,
  },
  {
    key: 'population_surge' as const,
    label: 'Population Surge (+50%)',
    title: 'Affected Population Surge (+50%)',
    waterReductionPct: 0,
    shelterReductionPct: 0,
    populationIncreasePct: 50,
    unavailableTeams: 0,
    extraBlockedRoads: 0,
  },
];

export default function WhatIfSimulatorView({ isOnline }: Props) {
  const [history, setHistory] = useState<WhatIfSimulation[]>([]);
  const [activeSim, setActiveSim] = useState<WhatIfSimulation | null>(null);
  const [title, setTitle] = useState('Custom Multi-Hazard Stress Test');
  const [scenarioType, setScenarioType] = useState<
    'road_blocked' | 'shelter_reduced' | 'water_limited' | 'team_unavailable' | 'population_surge' | 'custom'
  >('water_limited');
  const [waterReductionPct, setWaterReductionPct] = useState(30);
  const [shelterReductionPct, setShelterReductionPct] = useState(15);
  const [populationIncreasePct, setPopulationIncreasePct] = useState(20);
  const [unavailableTeams, setUnavailableTeams] = useState(1);
  const [extraBlockedRoads, setExtraBlockedRoads] = useState(1);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      if (isOnline) {
        try {
          const res = await apiFetch('/api/simulations');
          if (res.ok) {
            const data = await res.json();
            const list = (data.simulations as WhatIfSimulation[]) ?? [];
            setHistory(list);
            setActiveSim((prev) => prev ?? list[0] ?? null);
            await cacheSimulations(list);
            return;
          }
        } catch {
          // fall through to offline cache
        }
      }
      const cached = await getCachedSimulations();
      setHistory(cached);
      setActiveSim((prev) => prev ?? cached[0] ?? null);
    };
    load();
  }, [isOnline]);

  const applyPreset = (p: (typeof PRESETS)[number]) => {
    setScenarioType(p.key);
    setTitle(p.title);
    setWaterReductionPct(p.waterReductionPct);
    setShelterReductionPct(p.shelterReductionPct);
    setPopulationIncreasePct(p.populationIncreasePct);
    setUnavailableTeams(p.unavailableTeams);
    setExtraBlockedRoads(p.extraBlockedRoads);
  };

  const runScenario = async () => {
    setError(null);
    if (!isOnline) {
      setError('Running and storing new What-If scenarios requires backend connectivity. Previously cached runs are visible below.');
      return;
    }
    setRunning(true);
    try {
      const res = await apiFetch('/api/simulations/run', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim() || 'What-If Simulation',
          scenarioType,
          waterReductionPct,
          shelterReductionPct,
          populationIncreasePct,
          unavailableTeams,
          extraBlockedRoads,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Simulation failed.');
      const created = data.simulation as WhatIfSimulation;
      setActiveSim(created);
      const nextHist = [created, ...history];
      setHistory(nextHist);
      await cacheSimulations(nextHist);
      await saveLocalReport({
        id: `sim-${created.id}`,
        kind: 'what_if',
        title: created.title,
        data: created as unknown as Record<string, unknown>,
        savedAt: new Date().toISOString(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to execute simulation.');
    } finally {
      setRunning(false);
    }
  };

  const compareChartData = activeSim
    ? activeSim.beforeSnapshot.resourceBreakdown.map((b) => {
        const a = activeSim.afterSnapshot.resourceBreakdown.find((x) => x.resourceKey === b.resourceKey);
        return {
          name: b.name.split(' ')[0],
          BeforeUnmet: b.unmet,
          AfterUnmet: a?.unmet ?? 0,
          BeforeAlloc: b.allocated,
          AfterAlloc: a?.allocated ?? 0,
        };
      })
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#292522] md:text-3xl">What-If Crisis Simulator</h1>
        <p className="mt-1 text-sm text-[#77716C]">
          Stress-test changing conditions and compare BEFORE vs. AFTER allocation coverage and revised response strategy (simulated).
        </p>
      </div>

      {/* Quick Scenario Presets */}
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.key}
            type="button"
            onClick={() => applyPreset(p)}
            className={`whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              scenarioType === p.key
                ? 'border-[#8B6F5C] bg-[#E6E0F0] text-[#292522]'
                : 'border-[#E5E4E2] bg-white text-[#77716C] hover:border-[#E5E4E2]'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Controls */}
        <div className="rq-panel space-y-4 rounded-xl p-5 xl:col-span-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#292522]">Scenario Controls</h2>
            <Sliders className="h-4 w-4 text-[#8B6F5C]" />
          </div>

          <div>
            <label className="mb-1 block text-xs text-[#77716C]">Scenario Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] px-3 py-2 text-sm text-[#292522] focus:border-[#8B6F5C] focus:outline-none"
            />
          </div>

          {[
            { label: 'Water Supply Reduction', val: waterReductionPct, set: setWaterReductionPct, max: 80, suffix: '%' },
            { label: 'Shelter Capacity Reduction', val: shelterReductionPct, set: setShelterReductionPct, max: 80, suffix: '%' },
            { label: 'Affected Population Surge', val: populationIncreasePct, set: setPopulationIncreasePct, max: 150, suffix: '%' },
            { label: 'Unavailable Rescue Teams', val: unavailableTeams, set: setUnavailableTeams, max: 6, suffix: ' teams' },
            { label: 'Extra Blocked Roads', val: extraBlockedRoads, set: setExtraBlockedRoads, max: 4, suffix: ' roads' },
          ].map((ctrl) => (
            <div key={ctrl.label}>
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-[#77716C]">{ctrl.label}</span>
                <span className="font-mono text-[#8B6F5C] tabular-nums">
                  {ctrl.val}
                  {ctrl.suffix}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={ctrl.max}
                value={ctrl.val}
                onChange={(e) => {
                  setScenarioType('custom');
                  ctrl.set(Number(e.target.value));
                }}
                className="w-full accent-[#8B6F5C]"
              />
            </div>
          ))}

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-[#D9534F]/40 bg-[#FDF2F2] p-3 text-xs text-[#A1332F]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            disabled={running}
            onClick={runScenario}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#8B6F5C] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#765D4C] disabled:opacity-60"
          >
            <Play className="h-4 w-4" />
            {running ? 'Simulating...' : 'Run & Save Simulation'}
          </button>
        </div>

        {/* Before vs After Comparison */}
        <div className="rq-panel space-y-5 rounded-xl p-5 xl:col-span-8">
          {!activeSim ? (
            <div className="py-16 text-center text-sm text-[#77716C]">
              Select a preset or adjust sliders, then run a simulation to compare BEFORE and AFTER strategy metrics.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5E4E2] pb-3">
                <div>
                  <div className="text-xs text-[#8B6F5C]">Active Comparison · Simulated Output</div>
                  <h2 className="font-display text-xl font-bold text-[#292522]">{activeSim.title}</h2>
                </div>
                <span className="font-mono text-xs text-[#77716C]">
                  {formatRelativeTime(activeSim.createdAt)}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  {
                    label: 'Coverage Rate',
                    before: `${activeSim.beforeSnapshot.coveragePercent}%`,
                    after: `${activeSim.afterSnapshot.coveragePercent}%`,
                    worse: activeSim.afterSnapshot.coveragePercent < activeSim.beforeSnapshot.coveragePercent,
                  },
                  {
                    label: 'Total Unmet Units',
                    before: activeSim.beforeSnapshot.totalUnmet.toLocaleString(),
                    after: activeSim.afterSnapshot.totalUnmet.toLocaleString(),
                    worse: activeSim.afterSnapshot.totalUnmet > activeSim.beforeSnapshot.totalUnmet,
                  },
                  {
                    label: 'Affected Population',
                    before: activeSim.beforeSnapshot.affectedPopulation.toLocaleString(),
                    after: activeSim.afterSnapshot.affectedPopulation.toLocaleString(),
                    worse: activeSim.afterSnapshot.affectedPopulation > activeSim.beforeSnapshot.affectedPopulation,
                  },
                  {
                    label: 'Blocked Roads',
                    before: String(activeSim.beforeSnapshot.blockedRoads),
                    after: String(activeSim.afterSnapshot.blockedRoads),
                    worse: activeSim.afterSnapshot.blockedRoads > activeSim.beforeSnapshot.blockedRoads,
                  },
                ].map((m) => (
                  <div key={m.label} className="rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] p-3">
                    <div className="text-[11px] text-[#77716C]">{m.label}</div>
                    <div className="mt-2 flex items-center gap-2 font-mono text-sm tabular-nums">
                      <span className="text-[#77716C]">{m.before}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-[#77716C]" />
                      <span className={`font-semibold ${m.worse ? 'text-[#D69A42]' : 'text-[#36856A]'}`}>
                        {m.after}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={compareChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E4E2" />
                    <XAxis dataKey="name" stroke="#77716C" fontSize={12} />
                    <YAxis stroke="#77716C" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#E5E4E2',
                        borderRadius: '8px',
                        fontSize: '12px',
                        color: '#292522',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', color: '#292522' }} />
                    <Bar dataKey="BeforeUnmet" name="Unmet (Before)" fill="#8B6F5C" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="AfterUnmet" name="Unmet (After)" fill="#D9534F" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="rounded-lg border border-[#B49A86]/55 bg-[#E6E0F0] p-4">
                <h3 className="text-sm font-semibold text-[#292522]">Revised Response Strategy</h3>
                <ul className="mt-2 space-y-1.5 text-xs text-[#292522]">
                  {activeSim.revisedStrategy.map((line, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="font-mono text-[#8B6F5C]">0{i + 1}.</span>
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>
      </div>

      {/* History */}
      <div className="rq-panel rounded-xl p-5">
        <h2 className="font-display mb-3 text-lg font-semibold text-[#292522]">Saved Simulation History</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {history.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveSim(item)}
              className={`rounded-lg border p-3.5 text-left transition-colors ${
                activeSim?.id === item.id
                  ? 'border-[#8B6F5C] bg-[#E6E0F0]'
                  : 'border-[#E5E4E2] bg-[#FAF9F7] hover:border-[#E5E4E2]'
              }`}
            >
              <div className="text-sm font-semibold text-[#292522]">{item.title}</div>
              <div className="mt-1 font-mono text-[11px] text-[#77716C] tabular-nums">
                Coverage: {item.beforeSnapshot.coveragePercent}% → {item.afterSnapshot.coveragePercent}%
                <span aria-hidden="true"> · </span>
                {formatRelativeTime(item.createdAt)}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
