export type SeverityLevel = 'low' | 'moderate' | 'high' | 'critical';

export type CrisisStatus = 'active' | 'monitoring' | 'contained' | 'resolved';

export type RequestStatus =
  | 'received'
  | 'under_review'
  | 'team_assigned'
  | 'team_dispatched'
  | 'completed';

export type LocationType = 'shelter' | 'hospital' | 'assembly' | 'relief_centre';

export type LocationStatus = 'open' | 'limited' | 'full' | 'unverified';

export type RobotStatus = 'idle' | 'en_route' | 'working' | 'returning' | 'charging';

export type TeamStatus = 'available' | 'deployed' | 'standby' | 'unavailable';

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  role: string;
  organization: string;
  createdAt: string;
}

export interface CrisisRecommendation {
  action: string;
  urgency: string;
  reason: string;
}

export interface ResourceRequirement {
  resource: string;
  quantity: number;
  unit: string;
  rationale: string;
}

export interface CrisisEvent {
  id: number;
  code: string;
  title: string;
  crisisType: string;
  locationName: string;
  sector: string;
  severity: SeverityLevel;
  priorityScore: number;
  status: CrisisStatus;
  affectedPopulation: number;
  description: string;
  recommendedActions: CrisisRecommendation[];
  resourceRequirements: ResourceRequirement[];
  reasoning: string;
  analysisSource: 'gemini_ai' | 'rule_engine_demo' | string;
  xCoord: number;
  zCoord: number;
  radius: number;
  isSimulated: boolean;
  createdAt: string;
}

export interface EmergencyRequest {
  id: number;
  requestCode: string;
  ownerUid?: string | null;
  emergencyType: string;
  severity: SeverityLevel;
  description: string;
  locationText: string;
  sector: string;
  state?: string;
  district?: string;
  taluka?: string;
  city?: string;
  peopleAffected?: number;
  contactInfo?: string | null;
  status: RequestStatus;
  assignedTeamId?: number | null;
  assignedTeamName?: string | null;
  priorityScore: number;
  isPrivate: boolean;
  isSimulated: boolean;
  syncedFromOffline: boolean;
  clientLocalId?: string | null;
  isOwner?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SafeLocation {
  id: number;
  code: string;
  name: string;
  locationType: LocationType;
  sector: string;
  address: string;
  xCoord: number;
  zCoord: number;
  totalCapacity: number;
  availableCapacity: number;
  status: LocationStatus;
  resourcesSummary: string[];
  lastVerifiedAt: string;
  isSimulated: boolean;
}

export interface ResourceInventoryItem {
  id: number;
  resourceKey: string;
  name: string;
  unit: string;
  totalQuantity: number;
  availableQuantity: number;
  estimatedDemand: number;
  criticalThreshold: number;
  isSimulated: boolean;
  updatedAt: string;
}

export interface ResourceAllocationItem {
  id: number;
  crisisEventId?: number | null;
  simulationId?: number | null;
  sector: string;
  resourceKey: string;
  allocatedQuantity: number;
  demandQuantity: number;
  unmetQuantity: number;
  priorityScore: number;
  rationale: string;
  isSimulated: boolean;
  createdAt: string;
}

export interface RescueTeam {
  id: number;
  code: string;
  name: string;
  specialty: string;
  status: TeamStatus;
  memberCount: number;
  vehicleCount: number;
  currentSector: string;
  xCoord: number;
  zCoord: number;
  assignedRequestCode?: string | null;
  isSimulated: boolean;
  updatedAt: string;
}

export interface VirtualRobot {
  id: number;
  robotCode: string;
  name: string;
  modelType: string;
  assignedTask: string;
  targetSector: string;
  status: RobotStatus;
  batteryLevel: number;
  taskProgress: number;
  xCoord: number;
  zCoord: number;
  targetX: number;
  targetZ: number;
  isSimulated: boolean;
  updatedAt: string;
}

export interface RoadSegment {
  id: number;
  roadCode: string;
  name: string;
  sector: string;
  status: 'open' | 'congested' | 'blocked';
  startX: number;
  startZ: number;
  endX: number;
  endZ: number;
  reason?: string | null;
  isSimulated: boolean;
}

export interface WhatIfSnapshot {
  totalDemand: number;
  totalAllocated: number;
  totalUnmet: number;
  coveragePercent: number;
  affectedPopulation: number;
  availableTeams: number;
  availableShelterCapacity: number;
  blockedRoads: number;
  sectorPriorities: Array<{
    sector: string;
    priorityScore: number;
    allocated: number;
    demand: number;
    unmet: number;
    rationale: string;
  }>;
  resourceBreakdown: Array<{
    resourceKey: string;
    name: string;
    available: number;
    demand: number;
    allocated: number;
    unmet: number;
  }>;
}

export interface WhatIfSimulation {
  id: number;
  title: string;
  scenarioType: string;
  parameters: Record<string, number | string | boolean>;
  beforeSnapshot: WhatIfSnapshot;
  afterSnapshot: WhatIfSnapshot;
  revisedStrategy: string[];
  isSimulated: boolean;
  createdAt: string;
}

export interface CommunityAssistanceItem {
  id: number;
  entryType: 'relief_centre' | 'volunteer_group' | 'supply_offer' | 'community_need';
  title: string;
  sector: string;
  category: string;
  description: string;
  quantityOrCount: string;
  status: 'verified' | 'active' | 'pending' | 'fulfilled';
  generalArea: string;
  isSimulated: boolean;
  createdAt: string;
}

export interface AuditLogItem {
  id: number;
  actorUid?: string | null;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface DashboardSnapshot {
  crisisEvents: CrisisEvent[];
  safeLocations: SafeLocation[];
  resources: ResourceInventoryItem[];
  allocations: ResourceAllocationItem[];
  rescueTeams: RescueTeam[];
  virtualRobots: VirtualRobot[];
  roadSegments: RoadSegment[];
  communityAssistance: CommunityAssistanceItem[];
  requestSummary: {
    total: number;
    critical: number;
    high: number;
    active: number;
    completed: number;
  };
  aiConfigured: boolean;
  syncedAt: string;
}

export interface SelectedLocation {
  state: string;
  stateCode?: string;
  district: string;
  districtCode?: string;
  taluka?: string;
  subdistrictCode?: string;
  city: string;
}

export interface LgdMeta {
  source: string;
  sourceUrl: string;
  mirrorUrl: string;
  lastUpdated: string;
  datasetNote: string;
  summary: {
    stateCount: number;
    utCount: number;
    districtCount: number;
    subdistrictCount: number;
    ulbMappingRows: number;
    distinctCitiesCount: number;
  };
}

export type FeedStatus = 'LIVE' | 'DELAYED' | 'STALE' | 'UNAVAILABLE';

export interface LiveAlertFeedSummary {
  id: 'ndma_sachet' | 'imd' | 'cwc';
  name: string;
  status: FeedStatus;
  lastSuccessfulUpdate: string | null;
  message: string;
  sourceUrl: string;
  authRequired: boolean;
}

export interface LiveAlertItem {
  identifier: string;
  sender: string;
  event: string;
  category: string;
  severity: string;
  urgency: string;
  certainty: string;
  headline: string;
  description: string;
  instruction: string;
  areaDesc: string;
  lgdDistrictCode: string;
  sentAt: string;
  effectiveAt: string;
  expiresAt: string;
  polygonGeoJson: Record<string, unknown> | null;
  sourceUrl: string;
  sourceName: string;
  fetchedAt: string;
}

export interface RealFacility {
  id: string;
  name: string;
  category: 'hospital' | 'clinic' | 'fire_station' | 'police' | 'shelter';
  categoryLabel: string;
  address: string;
  lat: number;
  lon: number;
  phone: string;
  operator: string;
  source: string;
  sourceDetail: string;
  osmType: string;
  osmId: number;
  lastUpdated: string;
  safetyStatus: 'unverified';
  safetyNote: string;
  directionsUrl: string;
  osmUrl: string;
}

export type NavSection =
  | 'dashboard'
  | 'map'
  | 'guide'
  | 'sos'
  | 'simulation';
