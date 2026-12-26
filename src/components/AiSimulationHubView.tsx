import { useState } from 'react';
import { BrainCircuit, Sliders, Bot } from 'lucide-react';
import type { DashboardSnapshot } from '../types/resqtrix.ts';
import AiCrisisBrainView from './AiCrisisBrainView.tsx';
import WhatIfSimulatorView from './WhatIfSimulatorView.tsx';
import VirtualRobotFleetView from './VirtualRobotFleetView.tsx';

interface Props {
  snapshot: DashboardSnapshot;
  isOnline: boolean;
  isSignedIn: boolean;
  onRefresh: () => Promise<void>;
}

export default function AiSimulationHubView({
  snapshot,
  isOnline,
  isSignedIn,
  onRefresh,
}: Props) {
  const [tab, setTab] = useState<'analysis' | 'what-if' | 'robots'>('analysis');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E5E4E2] bg-white p-1">
          <button
            type="button"
            onClick={() => setTab('analysis')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === 'analysis'
                ? 'bg-[#E6E0F0] text-[#292522] border border-[#B49A86]/55'
                : 'text-[#77716C] hover:text-[#292522]'
            }`}
          >
            <BrainCircuit className="h-3.5 w-3.5" />
            AI Crisis Analysis
          </button>
          <button
            type="button"
            onClick={() => setTab('what-if')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === 'what-if'
                ? 'bg-[#E6E0F0] text-[#292522] border border-[#B49A86]/55'
                : 'text-[#77716C] hover:text-[#292522]'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            What-If Simulator
          </button>
          <button
            type="button"
            onClick={() => setTab('robots')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === 'robots'
                ? 'bg-[#E6E0F0] text-[#292522] border border-[#B49A86]/55'
                : 'text-[#77716C] hover:text-[#292522]'
            }`}
          >
            <Bot className="h-3.5 w-3.5" />
            Virtual Robots
          </button>
        </div>

        <span className="text-xs text-[#B87A1E]">
          {tab === 'analysis'
            ? 'Advisory only — sources clearly labeled'
            : 'Demonstration / Simulation Only — Not Live Data'}
        </span>
      </div>

      {tab === 'analysis' && (
        <AiCrisisBrainView
          crisisEvents={snapshot.crisisEvents}
          aiConfigured={snapshot.aiConfigured}
          isOnline={isOnline}
          isSignedIn={isSignedIn}
          onRefresh={onRefresh}
        />
      )}

      {tab === 'what-if' && <WhatIfSimulatorView isOnline={isOnline} />}

      {tab === 'robots' && (
        <VirtualRobotFleetView
          robots={snapshot.virtualRobots}
          onRefresh={onRefresh}
        />
      )}
    </div>
  );
}
