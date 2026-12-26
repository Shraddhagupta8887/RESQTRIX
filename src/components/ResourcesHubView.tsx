import { useState } from 'react';
import { Radio, MapPin, Users } from 'lucide-react';
import type { DashboardSnapshot } from '../types/resqtrix.ts';
import ResourceOptimizerView from './ResourceOptimizerView.tsx';
import SafeZoneFinderView from './SafeZoneFinderView.tsx';

interface Props {
  snapshot: DashboardSnapshot;
  onRefresh: () => Promise<void>;
}

export default function ResourcesHubView({ snapshot, onRefresh }: Props) {
  const [tab, setTab] = useState<'inventory' | 'shelters' | 'teams'>('inventory');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E5E4E2] bg-white p-1">
          <button
            type="button"
            onClick={() => setTab('inventory')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === 'inventory'
                ? 'bg-[#E6E0F0] text-[#292522] border border-[#B49A86]/55'
                : 'text-[#77716C] hover:text-[#292522]'
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            Supplies &amp; Optimizer
          </button>
          <button
            type="button"
            onClick={() => setTab('shelters')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === 'shelters'
                ? 'bg-[#E6E0F0] text-[#292522] border border-[#B49A86]/55'
                : 'text-[#77716C] hover:text-[#292522]'
            }`}
          >
            <MapPin className="h-3.5 w-3.5" />
            Shelters &amp; Hospitals
          </button>
          <button
            type="button"
            onClick={() => setTab('teams')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === 'teams'
                ? 'bg-[#E6E0F0] text-[#292522] border border-[#B49A86]/55'
                : 'text-[#77716C] hover:text-[#292522]'
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            Rescue Teams
          </button>
        </div>
        <span className="text-xs text-[#B87A1E]">Sample / Simulated Inventory Data</span>
      </div>

      {tab === 'inventory' && (
        <ResourceOptimizerView
          resources={snapshot.resources}
          allocations={snapshot.allocations}
          onRefresh={onRefresh}
        />
      )}

      {tab === 'shelters' && <SafeZoneFinderView locations={snapshot.safeLocations} />}

      {tab === 'teams' && (
        <div className="rq-panel rounded-xl p-5">
          <h2 className="font-display text-xl font-semibold text-[#292522]">Rescue Teams (Demo Roster)</h2>
          <p className="mt-1 text-xs text-[#77716C]">
            Sample teams stored in PostgreSQL for demonstration and SOS workflow assignment.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E4E2] text-[#77716C]">
                  <th className="py-2.5 pr-4 font-medium">Code</th>
                  <th className="py-2.5 pr-4 font-medium">Team Name</th>
                  <th className="py-2.5 pr-4 font-medium">Specialty</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 pr-4 text-right font-medium">Crew</th>
                  <th className="py-2.5 text-right font-medium">Vehicles</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E4E2]">
                {snapshot.rescueTeams.map((team) => (
                  <tr key={team.id} className="hover:bg-white">
                    <td className="py-3 pr-4 font-mono text-[#8B6F5C]">{team.code}</td>
                    <td className="py-3 pr-4 font-medium text-[#292522]">{team.name}</td>
                    <td className="py-3 pr-4 text-[#77716C]">{team.specialty}</td>
                    <td className="py-3 pr-4 capitalize">
                      <span
                        className={
                          team.status === 'available'
                            ? 'text-[#36856A] font-medium'
                            : team.status === 'deployed'
                              ? 'text-[#8B6F5C] font-medium'
                              : 'text-[#B87A1E] font-medium'
                        }
                      >
                        {team.status}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-right font-mono text-[#292522] tabular-nums">
                      {team.memberCount}
                    </td>
                    <td className="py-3 text-right font-mono text-[#292522] tabular-nums">
                      {team.vehicleCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
