import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from 'recharts';
import type { DashboardSnapshot, EmergencyRequest } from '../types/resqtrix.ts';

interface Props {
  snapshot: DashboardSnapshot;
  requests: EmergencyRequest[];
}

const PIE_COLORS = ['#D9534F', '#D69A42', '#8B6F5C', '#36856A'];

export default function ImpactAnalyticsView({ snapshot, requests }: Props) {
  const priorityData = [
    { name: 'Critical', value: requests.filter((r) => r.severity === 'critical').length },
    { name: 'High', value: requests.filter((r) => r.severity === 'high').length },
    { name: 'Moderate', value: requests.filter((r) => r.severity === 'moderate').length },
    { name: 'Low', value: requests.filter((r) => r.severity === 'low').length },
  ].filter((d) => d.value > 0);

  const resourceData = snapshot.resources.map((r) => {
    const rows = snapshot.allocations.filter((a) => a.resourceKey === r.resourceKey);
    const allocated = rows.reduce((s, a) => s + a.allocatedQuantity, 0);
    const unmet = rows.reduce((s, a) => s + a.unmetQuantity, 0);
    const remaining = Math.max(0, r.availableQuantity - allocated);
    return {
      name: r.name.split(' ')[0],
      Allocated: allocated,
      Remaining: remaining,
      Unmet: unmet,
    };
  });

  const avgRobotProgress =
    snapshot.virtualRobots.length > 0
      ? Math.round(
          snapshot.virtualRobots.reduce((s, b) => s + b.taskProgress, 0) / snapshot.virtualRobots.length,
        )
      : 0;

  const recoveryRate =
    requests.length > 0
      ? Math.round((requests.filter((r) => r.status === 'completed').length / requests.length) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#292522] md:text-3xl">Impact &amp; Recovery Analytics</h1>
        <p className="mt-1 text-sm text-[#77716C]">
          Aggregated from live PostgreSQL records. Simulated demonstration entries are included and noted below.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rq-panel rounded-xl p-5">
          <div className="text-xs text-[#77716C]">Requests Received</div>
          <div className="font-display mt-1 text-3xl font-bold text-[#292522] tabular-nums">{requests.length}</div>
        </div>
        <div className="rq-panel rounded-xl p-5">
          <div className="text-xs text-[#77716C]">Areas Assessed (Zones)</div>
          <div className="font-display mt-1 text-3xl font-bold text-[#8B6F5C] tabular-nums">
            {snapshot.crisisEvents.length}
          </div>
        </div>
        <div className="rq-panel rounded-xl p-5">
          <div className="text-xs text-[#77716C]">Robot Task Completion (Sim)</div>
          <div className="font-display mt-1 text-3xl font-bold text-[#292522] tabular-nums">{avgRobotProgress}%</div>
        </div>
        <div className="rq-panel rounded-xl p-5">
          <div className="text-xs text-[#77716C]">Recovery Progress</div>
          <div className="font-display mt-1 text-3xl font-bold text-[#36856A] tabular-nums">{recoveryRate}%</div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="rq-panel rounded-xl p-5 xl:col-span-5">
          <h2 className="font-display mb-3 text-lg font-semibold text-[#292522]">Requests by Priority</h2>
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={priorityData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={58}
                  outerRadius={95}
                  paddingAngle={3}
                >
                  {priorityData.map((entry, idx) => (
                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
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
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rq-panel rounded-xl p-5 xl:col-span-7">
          <h2 className="font-display mb-3 text-lg font-semibold text-[#292522]">Allocated vs. Remaining vs. Unmet</h2>
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={resourceData}>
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
                <Bar dataKey="Allocated" fill="#36856A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Remaining" fill="#8B6F5C" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Unmet" fill="#D69A42" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="rq-panel rounded-xl p-5">
        <h2 className="font-display mb-3 text-lg font-semibold text-[#292522]">Simulated Robot Task Progress</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {snapshot.virtualRobots.map((bot) => (
            <div key={bot.id} className="rounded-lg border border-[#E5E4E2] bg-[#FAF9F7] p-3.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono text-[#8B6F5C]">{bot.robotCode}</span>
                <span className="font-mono text-[#77716C] tabular-nums">{bot.taskProgress}%</span>
              </div>
              <div className="mt-1 text-sm font-medium text-[#292522]">{bot.assignedTask}</div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#F2EFF7]">
                <div className="h-full rounded-full bg-[#8B6F5C]" style={{ width: `${bot.taskProgress}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
