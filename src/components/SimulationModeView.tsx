import { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Box,
  BrainCircuit,
  MapPin,
  Radio,
  Sliders,
} from 'lucide-react';
import type { DashboardSnapshot, SelectedLocation } from '../types/resqtrix.ts';
import ResourceOptimizerView from './ResourceOptimizerView.tsx';
import SafeZoneFinderView from './SafeZoneFinderView.tsx';
import WhatIfSimulatorView from './WhatIfSimulatorView.tsx';
import VirtualRobotFleetView from './VirtualRobotFleetView.tsx';
import AiCrisisBrainView from './AiCrisisBrainView.tsx';
import CityDigitalTwin from './CityDigitalTwin.tsx';

interface Props {
  snapshot: DashboardSnapshot;
  isOnline: boolean;
  isSignedIn: boolean;
  selectedLocation: SelectedLocation;
  onRefresh: () => Promise<void>;
  onToggleRoad: (id: number, status: 'open' | 'congested' | 'blocked') => Promise<void>;
}

export default function SimulationModeView({
  snapshot,
  isOnline,
  isSignedIn,
  selectedLocation,
  onRefresh,
  onToggleRoad,
}: Props) {
  const [tab, setTab] = useState<'what-if' | 'optimizer' | 'robots' | 'shelters' | 'brain' | 'twin'>('what-if');

  return (
    <div className="space-y-5">
      {/* Permanent Unmistakable SIMULATED Banner */}
      <div className="flex items-start gap-3 rounded-xl border border-[#D69A42]/50 bg-[#FDF7EC] p-4 text-xs text-[#7D5311] shadow-xs">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#D69A42]" />
        <div>
          <div className="font-mono text-sm font-bold uppercase tracking-wide text-[#9A6515]">
            SIMULATED — NOT LIVE DATA
          </div>
          <p className="mt-0.5 leading-relaxed text-[#7D5311]">
            Everything inside Simulation Mode uses hypothetical disaster scenarios, virtual rescue robots, and sample database inventory for training and hackathon planning. Switch to <span className="font-semibold text-[#292522]">Live Map</span> or <span className="font-semibold text-[#292522]">AI Emergency Guide</span> for real geographic maps, official NDMA SACHET alerts, and OpenStreetMap facilities.
          </p>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E5E4E2] bg-white p-1.5 shadow-xs">
        {[
          { id: 'what-if' as const, label: 'What-If Simulator', icon: Sliders },
          { id: 'optimizer' as const, label: 'Resource Optimizer', icon: Radio },
          { id: 'robots' as const, label: 'Virtual Robots', icon: Bot },
          { id: 'brain' as const, label: 'Scenario Analyzer', icon: BrainCircuit },
          { id: 'shelters' as const, label: 'Sample Shelters', icon: MapPin },
          { id: 'twin' as const, label: 'Legacy 3D Sandbox', icon: Box },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all duration-150 ${
                active
                  ? 'border border-[#8B6F5C]/40 bg-[#E6E0F0] text-[#292522]'
                  : 'border border-transparent text-[#77716C] hover:bg-[#F2EFF7]/65 hover:text-[#292522]'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#8B6F5C]' : ''}`} />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === 'what-if' && <WhatIfSimulatorView isOnline={isOnline} />}

      {tab === 'optimizer' && (
        <ResourceOptimizerView
          resources={snapshot.resources}
          allocations={snapshot.allocations}
          onRefresh={onRefresh}
        />
      )}

      {tab === 'robots' && (
        <VirtualRobotFleetView
          robots={snapshot.virtualRobots}
          onRefresh={onRefresh}
        />
      )}

      {tab === 'brain' && (
        <AiCrisisBrainView
          crisisEvents={snapshot.crisisEvents}
          aiConfigured={snapshot.aiConfigured}
          isOnline={isOnline}
          isSignedIn={isSignedIn}
          onRefresh={onRefresh}
        />
      )}

      {tab === 'shelters' && <SafeZoneFinderView locations={snapshot.safeLocations} />}

      {tab === 'twin' && (
        <CityDigitalTwin
          crisisEvents={snapshot.crisisEvents}
          safeLocations={snapshot.safeLocations}
          rescueTeams={snapshot.rescueTeams}
          virtualRobots={snapshot.virtualRobots}
          roadSegments={snapshot.roadSegments}
          onToggleRoad={onToggleRoad}
          selectedLocation={selectedLocation}
        />
      )}
    </div>
  );
}
