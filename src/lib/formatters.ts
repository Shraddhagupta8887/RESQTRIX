import type { SeverityLevel, RequestStatus, LocationStatus, RobotStatus } from '../types/resqtrix.ts';

export const SECTORS = [
  'East Harbour',
  'South Industrial',
  'Central Sector',
  'North Medical',
  'West Residential',
] as const;

export function formatRelativeTime(iso: string | Date): string {
  const date = typeof iso === 'string' ? new Date(iso) : iso;
  const diffMs = Date.now() - date.getTime();
  const mins = Math.max(0, Math.floor(diffMs / 60000));
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function isStaleVerification(iso: string | Date, thresholdHours = 12): boolean {
  const date = typeof iso === 'string' ? new Date(iso) : iso;
  return Date.now() - date.getTime() > thresholdHours * 60 * 60 * 1000;
}

export function severityTextClass(sev: SeverityLevel | string): string {
  switch (sev) {
    case 'critical':
      return 'text-[#D9534F]';
    case 'high':
      return 'text-[#B87A1E]';
    case 'moderate':
      return 'text-[#8B6F5C]';
    default:
      return 'text-[#36856A]';
  }
}

export function statusLabel(status: RequestStatus | string): string {
  const labels: Record<string, string> = {
    received: 'Request Received',
    under_review: 'Under Review',
    team_assigned: 'Team Assigned',
    team_dispatched: 'Team Dispatched',
    completed: 'Assistance Completed',
  };
  return labels[status] ?? status;
}

export function locationStatusClass(status: LocationStatus | string): string {
  switch (status) {
    case 'open':
      return 'text-[#36856A]';
    case 'limited':
      return 'text-[#B87A1E]';
    case 'full':
      return 'text-[#D9534F]';
    default:
      return 'text-[#B87A1E]';
  }
}

export function robotStatusLabel(status: RobotStatus | string): string {
  const labels: Record<string, string> = {
    idle: 'Idle',
    en_route: 'En Route',
    working: 'Active Task',
    returning: 'Returning',
    charging: 'Charging',
  };
  return labels[status] ?? status;
}

export const REQUEST_STAGES: RequestStatus[] = [
  'received',
  'under_review',
  'team_assigned',
  'team_dispatched',
  'completed',
];
