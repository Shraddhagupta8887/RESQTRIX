import { useState } from 'react';
import { Bot, BatteryCharging, Play, Send, CheckCircle2 } from 'lucide-react';
import type { VirtualRobot } from '../types/resqtrix.ts';
import { apiFetch } from '../lib/firebase.ts';
import { SECTORS, robotStatusLabel } from '../lib/formatters.ts';

interface Props {
  robots: VirtualRobot[];
  onRefresh: () => Promise<void>;
}

const TASKS = [
  'Area assessment',
  'Supply delivery',
  'Location survey',
  'Emergency site inspection',
];

export default function VirtualRobotFleetView({ robots, onRefresh }: Props) {
  const [selectedId, setSelectedId] = useState<number>(robots[0]?.id ?? 0);
  const [task, setTask] = useState(TASKS[0]);
  const [sector, setSector] = useState<string>(SECTORS[0]);
  const [stepping, setStepping] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const selectedRobot = robots.find((r) => r.id === selectedId) ?? robots[0];

  const handleAssign = async () => {
    if (!selectedRobot) return;
    setAssigning(true);
    setNotice(null);
    setError(null);
    try {
      const res = await apiFetch(`/api/robots/${selectedRobot.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          assignedTask: task,
          targetSector: sector,
          status: 'en_route',
          taskProgress: 10,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not assign virtual robot task.');
      setNotice(`${selectedRobot.robotCode} assigned simulated task "${task}" in ${sector}.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach backend for robot task assignment.');
    } finally {
      setAssigning(false);
    }
  };

  const handleTick = async () => {
    setStepping(true);
    setNotice(null);
    setError(null);
    try {
      const res = await apiFetch('/api/robots/tick', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Simulation step failed.');
      setNotice('Simulated fleet positions, battery levels, and task progress advanced.');
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to advance virtual robot simulation.');
    } finally {
      setStepping(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#292522] md:text-3xl">Virtual Rescue Robot Fleet</h1>
          <p className="mt-1 text-sm text-[#77716C]">
            Software-only virtual autonomous simulation. No physical hardware or real drones are connected.
          </p>
        </div>
        <button
          type="button"
          onClick={handleTick}
          disabled={stepping}
          className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#8B6F5C] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#765D4C] disabled:opacity-60"
        >
          <Play className="h-4 w-4" />
          {stepping ? 'Advancing...' : 'Advance Simulation Step'}
        </button>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-lg border border-[#B49A86]/55 bg-[#E6E0F0] px-4 py-2.5 text-xs text-[#292522]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-[#D9534F]/40 bg-[#FDF2F2] px-4 py-2.5 text-xs text-[#A1332F]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Animated Tactical Grid */}
        <div className="rq-panel relative overflow-hidden rounded-xl p-4 xl:col-span-7">
          <div className="mb-2 flex items-center justify-between text-xs text-[#77716C]">
            <span>Simulated Sector Movement Plane</span>
            <span>All telemetry simulated</span>
          </div>
          <svg viewBox="0 0 640 380" className="h-[340px] w-full rounded-lg border border-[#E5E4E2] bg-[#FAF9F7]">
            <defs>
              <pattern id="botGrid" width="32" height="32" patternUnits="userSpaceOnUse">
                <path d="M 32 0 L 0 0 0 32" fill="none" stroke="rgba(139,111,92,0.12)" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="640" height="380" fill="url(#botGrid)" />
            {robots.map((bot) => {
              const cx = 320 + bot.xCoord * 6.8;
              const cy = 190 + bot.zCoord * 5.2;
              const tx = 320 + bot.targetX * 6.8;
              const ty = 190 + bot.targetZ * 5.2;
              const isSel = selectedRobot?.id === bot.id;
              return (
                <g key={bot.id} className="cursor-pointer" onClick={() => setSelectedId(bot.id)}>
                  <line
                    x1={cx}
                    y1={cy}
                    x2={tx}
                    y2={ty}
                    stroke="rgba(139,111,92,0.42)"
                    strokeDasharray="4 4"
                    strokeWidth="1.5"
                  />
                  <circle cx={tx} cy={ty} r="4" fill="none" stroke="#8B6F5C" strokeWidth="1.2" />
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isSel ? 13 : 9}
                    fill={bot.status === 'charging' ? '#D69A42' : '#8B6F5C'}
                    stroke={isSel ? '#292522' : '#E6E0F0'}
                    strokeWidth={isSel ? 2.5 : 1.5}
                  />
                  <text
                    x={cx}
                    y={cy - 16}
                    textAnchor="middle"
                    fill="#292522"
                    fontSize="10"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {bot.robotCode}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Task Assignment Control */}
        <div className="rq-panel space-y-4 rounded-xl p-5 xl:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-[#292522]">Task Assignment</h2>
            <Bot className="h-5 w-5 text-[#8B6F5C]" />
          </div>

          {selectedRobot && (
            <>
              <div className="rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[#8B6F5C]">{selectedRobot.robotCode}</span>
                  <span className="text-[#77716C]">{robotStatusLabel(selectedRobot.status)}</span>
                </div>
                <div className="mt-1 text-base font-semibold text-[#292522]">{selectedRobot.name}</div>
                <div className="mt-0.5 text-[#77716C]">{selectedRobot.modelType}</div>
                <div className="mt-2 flex items-center gap-4 font-mono tabular-nums text-[#77716C]">
                  <span className="inline-flex items-center gap-1">
                    <BatteryCharging className="h-3.5 w-3.5 text-[#36856A]" />
                    {selectedRobot.batteryLevel}%
                  </span>
                  <span>Progress: {selectedRobot.taskProgress}%</span>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#77716C]">Assign Virtual Task</label>
                <select
                  value={task}
                  onChange={(e) => setTask(e.target.value)}
                  className="w-full rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] px-3 py-2 text-sm text-[#292522] focus:border-[#8B6F5C] focus:outline-none"
                >
                  {TASKS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs text-[#77716C]">Target Sector</label>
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

              <button
                type="button"
                disabled={assigning}
                onClick={handleAssign}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#B49A86]/55 bg-[#E6E0F0] px-4 py-2.5 text-sm font-semibold text-[#292522] transition-colors hover:bg-[#E6E0F0] disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                {assigning ? 'Dispatching Virtual Unit...' : 'Deploy Virtual Robot'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* Fleet Table */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {robots.map((bot) => (
          <button
            key={bot.id}
            type="button"
            onClick={() => setSelectedId(bot.id)}
            className={`rq-panel rounded-xl p-4 text-left transition-colors ${
              selectedRobot?.id === bot.id ? 'border-[#B49A86]/55' : 'hover:border-[#E5E4E2]'
            }`}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono text-[#8B6F5C]">{bot.robotCode}</span>
              <span className="text-[#77716C]">{robotStatusLabel(bot.status)}</span>
            </div>
            <div className="mt-1 font-display text-base font-semibold text-[#292522]">{bot.name}</div>
            <div className="mt-0.5 text-xs text-[#77716C]">
              {bot.assignedTask} · {bot.targetSector}
            </div>
            <div className="mt-3 flex items-center justify-between text-[11px] font-mono text-[#77716C] tabular-nums">
              <span>Battery {bot.batteryLevel}%</span>
              <span>Task {bot.taskProgress}%</span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#F2EFF7]">
              <div className="h-full rounded-full bg-[#8B6F5C]" style={{ width: `${bot.taskProgress}%` }} />
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
