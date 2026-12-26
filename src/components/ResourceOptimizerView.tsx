import { useState } from 'react';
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
import { RefreshCw, AlertTriangle, CheckCircle2 } from 'lucide-react';
import type { ResourceInventoryItem, ResourceAllocationItem } from '../types/resqtrix.ts';
import { apiFetch } from '../lib/firebase.ts';

interface Props {
  resources: ResourceInventoryItem[];
  allocations: ResourceAllocationItem[];
  onRefresh: () => Promise<void>;
}

export default function ResourceOptimizerView({ resources, allocations, onRefresh }: Props) {
  const [optimizing, setOptimizing] = useState(false);
  const [savingId, setSavingId] = useState<number | null>(null);
  const [edits, setEdits] = useState<Record<number, number>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSaveResource = async (item: ResourceInventoryItem) => {
    const newAvail = edits[item.id] ?? item.availableQuantity;
    setSavingId(item.id);
    setError(null);
    setMessage(null);
    try {
      const res = await apiFetch(`/api/resources/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ availableQuantity: Math.max(0, Math.round(newAvail)) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update inventory.');
      setMessage(`Updated ${item.name} available pool to ${newAvail.toLocaleString()} ${item.unit}.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Inventory update failed.');
    } finally {
      setSavingId(null);
    }
  };

  const handleRunOptimizer = async () => {
    setOptimizing(true);
    setError(null);
    setMessage(null);
    try {
      const res = await apiFetch('/api/resources/optimize', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Optimizer execution failed.');
      setMessage(
        `Optimization complete: ${data.snapshot.coveragePercent}% demand covered (${data.snapshot.totalUnmet.toLocaleString()} unmet units highlighted).`,
      );
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to run optimizer.');
    } finally {
      setOptimizing(false);
    }
  };

  const chartData = resources.map((r) => {
    const allocRows = allocations.filter((a) => a.resourceKey === r.resourceKey);
    const allocated = allocRows.reduce((s, a) => s + a.allocatedQuantity, 0);
    const unmet = allocRows.reduce((s, a) => s + a.unmetQuantity, 0);
    return {
      name: r.name.replace(' ', '\n').split('\n')[0],
      Available: r.availableQuantity,
      Allocated: allocated,
      Unmet: unmet,
    };
  });

  const unmetRows = allocations.filter((a) => a.unmetQuantity > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#292522] md:text-3xl">Smart Resource Optimizer</h1>
          <p className="mt-1 text-sm text-[#77716C]">
            Priority-weighted allocation across crisis sectors using live database inventory (demo data).
          </p>
        </div>
        <button
          type="button"
          onClick={handleRunOptimizer}
          disabled={optimizing}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#8B6F5C] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#765D4C] disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${optimizing ? 'animate-spin' : ''}`} />
          {optimizing ? 'Optimizing...' : 'Recalculate Allocation'}
        </button>
      </div>

      {message && (
        <div className="flex items-center gap-2 rounded-lg border border-[#36856A]/40 bg-[#EEF7F3] px-4 py-3 text-xs text-[#26644E]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-[#D9534F]/40 bg-[#FDF2F2] px-4 py-3 text-xs text-[#A1332F]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Interactive Inventory Adjustment + Chart */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rq-panel rounded-xl p-5 xl:col-span-5">
          <h2 className="font-display mb-3 text-lg font-semibold text-[#292522]">Inventory Controls</h2>
          <p className="mb-4 text-xs text-[#77716C]">
            Adjust available quantities, save to PostgreSQL, then recalculate sector priority allocations.
          </p>
          <div className="space-y-3">
            {resources.map((item) => {
              const val = edits[item.id] ?? item.availableQuantity;
              const isShort = val < item.estimatedDemand;
              return (
                <div key={item.id} className="rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-[#292522]">{item.name}</span>
                    <span className={`font-mono text-[11px] tabular-nums ${isShort ? 'text-[#D69A42]' : 'text-[#36856A]'}`}>
                      Demand: {item.estimatedDemand.toLocaleString()} {item.unit}
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      type="number"
                      min={0}
                      max={item.totalQuantity * 3}
                      value={val}
                      onChange={(e) => setEdits((p) => ({ ...p, [item.id]: Number(e.target.value) }))}
                      className="w-full rounded-md border border-[#E5E4E2] bg-[#FAF9F7] px-2.5 py-1.5 font-mono text-xs text-[#292522] tabular-nums focus:border-[#8B6F5C] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={savingId === item.id}
                      onClick={() => handleSaveResource(item)}
                      className="whitespace-nowrap rounded-md border border-[#B49A86]/55 bg-[#E6E0F0] px-3 py-1.5 text-xs font-medium text-[#292522] hover:bg-[#E6E0F0] disabled:opacity-50"
                    >
                      {savingId === item.id ? 'Saving...' : 'Save'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rq-panel flex flex-col rounded-xl p-5 xl:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#292522]">Pool vs. Allocation Overview</h2>
              <p className="text-xs text-[#77716C]">Simulated resource units across all active crises</p>
            </div>
            <div className="text-xs text-[#B87A1E] tabular-nums">
              {unmetRows.length} unmet sector line(s)
            </div>
          </div>

          <div className="h-[340px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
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
                <Bar dataKey="Available" fill="#8B6F5C" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Allocated" fill="#36856A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Unmet" fill="#D69A42" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Detailed Priority Allocation Table */}
      <div className="rq-panel rounded-xl p-5">
        <h2 className="font-display mb-3 text-lg font-semibold text-[#292522]">Sector Priority Allocation &amp; Reasoning</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5E4E2] text-[#77716C]">
                <th className="py-2.5 pr-4 font-medium">Sector</th>
                <th className="py-2.5 pr-4 font-medium">Resource</th>
                <th className="py-2.5 pr-4 text-right font-medium">Priority</th>
                <th className="py-2.5 pr-4 text-right font-medium">Allocated</th>
                <th className="py-2.5 pr-4 text-right font-medium">Demand</th>
                <th className="py-2.5 pr-4 text-right font-medium">Unmet</th>
                <th className="py-2.5 font-medium">Why Prioritized</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E4E2]">
              {allocations.map((row) => (
                <tr key={row.id} className="hover:bg-white">
                  <td className="py-2.5 pr-4 font-medium text-[#292522]">{row.sector}</td>
                  <td className="py-2.5 pr-4 capitalize text-[#77716C]">{row.resourceKey.replace('_', ' ')}</td>
                  <td className="py-2.5 pr-4 text-right font-mono text-[#8B6F5C] tabular-nums">{row.priorityScore}</td>
                  <td className="py-2.5 pr-4 text-right font-mono text-[#26644E] tabular-nums">
                    {row.allocatedQuantity.toLocaleString()}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono text-[#77716C] tabular-nums">
                    {row.demandQuantity.toLocaleString()}
                  </td>
                  <td className={`py-2.5 pr-4 text-right font-mono tabular-nums ${row.unmetQuantity > 0 ? 'text-[#D69A42] font-semibold' : 'text-[#77716C]'}`}>
                    {row.unmetQuantity.toLocaleString()}
                  </td>
                  <td className="py-2.5 text-[#77716C]">{row.rationale}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
