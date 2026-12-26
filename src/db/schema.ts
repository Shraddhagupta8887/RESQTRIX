import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  doublePrecision,
  timestamp,
  jsonb,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default('Command Operator'),
  role: text('role').notNull().default('citizen'), // 'admin' | 'operator' | 'responder' | 'citizen'
  organization: text('organization').notNull().default('Independent Responder'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const crisisEvents = pgTable('crisis_events', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  title: text('title').notNull(),
  crisisType: text('crisis_type').notNull(),
  locationName: text('location_name').notNull(),
  sector: text('sector').notNull(),
  severity: text('severity').notNull(), // 'low' | 'moderate' | 'high' | 'critical'
  priorityScore: integer('priority_score').notNull().default(50),
  status: text('status').notNull().default('active'), // 'active' | 'monitoring' | 'contained' | 'resolved'
  affectedPopulation: integer('affected_population').notNull().default(0),
  description: text('description').notNull(),
  recommendedActions: jsonb('recommended_actions').$type<
    Array<{ action: string; urgency: string; reason: string }>
  >().notNull().default([]),
  resourceRequirements: jsonb('resource_requirements').$type<
    Array<{ resource: string; quantity: number; unit: string; rationale: string }>
  >().notNull().default([]),
  reasoning: text('reasoning').notNull().default(''),
  analysisSource: text('analysis_source').notNull().default('rule_engine_demo'), // 'gemini_ai' | 'rule_engine_demo'
  xCoord: doublePrecision('x_coord').notNull().default(0),
  zCoord: doublePrecision('z_coord').notNull().default(0),
  radius: doublePrecision('radius').notNull().default(12),
  isSimulated: boolean('is_simulated').notNull().default(true),
  createdByUid: text('created_by_uid'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const rescueTeams = pgTable('rescue_teams', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  specialty: text('specialty').notNull(),
  status: text('status').notNull().default('available'), // 'available' | 'deployed' | 'standby' | 'unavailable'
  memberCount: integer('member_count').notNull().default(6),
  vehicleCount: integer('vehicle_count').notNull().default(2),
  currentSector: text('current_sector').notNull(),
  xCoord: doublePrecision('x_coord').notNull().default(0),
  zCoord: doublePrecision('z_coord').notNull().default(0),
  assignedRequestCode: text('assigned_request_code'),
  isSimulated: boolean('is_simulated').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const emergencyRequests = pgTable('emergency_requests', {
  id: serial('id').primaryKey(),
  requestCode: text('request_code').notNull().unique(),
  ownerUid: text('owner_uid'),
  emergencyType: text('emergency_type').notNull(),
  severity: text('severity').notNull(), // 'low' | 'moderate' | 'high' | 'critical'
  description: text('description').notNull(),
  locationText: text('location_text').notNull(),
  sector: text('sector').notNull().default('Central Sector'),
  state: text('state').notNull().default(''),
  district: text('district').notNull().default(''),
  taluka: text('taluka').notNull().default(''),
  city: text('city').notNull().default(''),
  peopleAffected: integer('people_affected').notNull().default(1),
  contactInfo: text('contact_info').default(''),
  status: text('status').notNull().default('received'), // 'received' | 'under_review' | 'team_assigned' | 'team_dispatched' | 'completed'
  assignedTeamId: integer('assigned_team_id').references(() => rescueTeams.id, {
    onDelete: 'set null',
  }),
  priorityScore: integer('priority_score').notNull().default(50),
  isPrivate: boolean('is_private').notNull().default(true),
  isSimulated: boolean('is_simulated').notNull().default(false),
  syncedFromOffline: boolean('synced_from_offline').notNull().default(false),
  clientLocalId: text('client_local_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const safeLocations = pgTable('safe_locations', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  locationType: text('location_type').notNull(), // 'shelter' | 'hospital' | 'assembly' | 'relief_centre'
  sector: text('sector').notNull(),
  address: text('address').notNull(),
  xCoord: doublePrecision('x_coord').notNull().default(0),
  zCoord: doublePrecision('z_coord').notNull().default(0),
  totalCapacity: integer('total_capacity').notNull().default(0),
  availableCapacity: integer('available_capacity').notNull().default(0),
  status: text('status').notNull().default('open'), // 'open' | 'limited' | 'full' | 'unverified'
  resourcesSummary: jsonb('resources_summary').$type<string[]>().notNull().default([]),
  lastVerifiedAt: timestamp('last_verified_at').defaultNow().notNull(),
  isSimulated: boolean('is_simulated').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const resourceInventory = pgTable('resource_inventory', {
  id: serial('id').primaryKey(),
  resourceKey: text('resource_key').notNull().unique(), // 'food' | 'water' | 'medical' | 'shelter' | 'rescue_teams' | 'vehicles'
  name: text('name').notNull(),
  unit: text('unit').notNull(),
  totalQuantity: integer('total_quantity').notNull().default(0),
  availableQuantity: integer('available_quantity').notNull().default(0),
  estimatedDemand: integer('estimated_demand').notNull().default(0),
  criticalThreshold: integer('critical_threshold').notNull().default(100),
  isSimulated: boolean('is_simulated').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const whatIfSimulations = pgTable('what_if_simulations', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  scenarioType: text('scenario_type').notNull(),
  parameters: jsonb('parameters').$type<Record<string, number | string | boolean>>().notNull().default({}),
  beforeSnapshot: jsonb('before_snapshot').$type<Record<string, unknown>>().notNull().default({}),
  afterSnapshot: jsonb('after_snapshot').$type<Record<string, unknown>>().notNull().default({}),
  revisedStrategy: jsonb('revised_strategy').$type<string[]>().notNull().default([]),
  createdByUid: text('created_by_uid'),
  isSimulated: boolean('is_simulated').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const resourceAllocations = pgTable('resource_allocations', {
  id: serial('id').primaryKey(),
  crisisEventId: integer('crisis_event_id').references(() => crisisEvents.id, {
    onDelete: 'set null',
  }),
  simulationId: integer('simulation_id').references(() => whatIfSimulations.id, {
    onDelete: 'set null',
  }),
  sector: text('sector').notNull(),
  resourceKey: text('resource_key').notNull(),
  allocatedQuantity: integer('allocated_quantity').notNull().default(0),
  demandQuantity: integer('demand_quantity').notNull().default(0),
  unmetQuantity: integer('unmet_quantity').notNull().default(0),
  priorityScore: integer('priority_score').notNull().default(50),
  rationale: text('rationale').notNull().default(''),
  isSimulated: boolean('is_simulated').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const virtualRobots = pgTable('virtual_robots', {
  id: serial('id').primaryKey(),
  robotCode: text('robot_code').notNull().unique(),
  name: text('name').notNull(),
  modelType: text('model_type').notNull(), // 'Aerial Recon Drone' | 'Supply Rover' | 'Structural Survey Unit' | 'Thermal Scout'
  assignedTask: text('assigned_task').notNull(),
  targetSector: text('target_sector').notNull(),
  status: text('status').notNull().default('idle'), // 'idle' | 'en_route' | 'working' | 'returning' | 'charging'
  batteryLevel: integer('battery_level').notNull().default(100),
  taskProgress: integer('task_progress').notNull().default(0),
  xCoord: doublePrecision('x_coord').notNull().default(0),
  zCoord: doublePrecision('z_coord').notNull().default(0),
  targetX: doublePrecision('target_x').notNull().default(0),
  targetZ: doublePrecision('target_z').notNull().default(0),
  isSimulated: boolean('is_simulated').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const communityAssistance = pgTable('community_assistance', {
  id: serial('id').primaryKey(),
  entryType: text('entry_type').notNull(), // 'relief_centre' | 'volunteer_group' | 'supply_offer' | 'community_need'
  title: text('title').notNull(),
  sector: text('sector').notNull(),
  category: text('category').notNull(),
  description: text('description').notNull(),
  quantityOrCount: text('quantity_or_count').notNull(),
  status: text('status').notNull().default('active'), // 'verified' | 'active' | 'pending' | 'fulfilled'
  generalArea: text('general_area').notNull(),
  ownerUid: text('owner_uid'),
  isSimulated: boolean('is_simulated').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const roadSegments = pgTable('road_segments', {
  id: serial('id').primaryKey(),
  roadCode: text('road_code').notNull().unique(),
  name: text('name').notNull(),
  sector: text('sector').notNull(),
  status: text('status').notNull().default('open'), // 'open' | 'congested' | 'blocked'
  startX: doublePrecision('start_x').notNull(),
  startZ: doublePrecision('start_z').notNull(),
  endX: doublePrecision('end_x').notNull(),
  endZ: doublePrecision('end_z').notNull(),
  reason: text('reason').default(''),
  isSimulated: boolean('is_simulated').notNull().default(true),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorUid: text('actor_uid'),
  actorRole: text('actor_role').notNull().default('system'),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const liveAlertCache = pgTable('live_alert_cache', {
  id: serial('id').primaryKey(),
  identifier: text('identifier').notNull().unique(),
  sender: text('sender').notNull(),
  event: text('event').notNull(),
  category: text('category').notNull().default('Met'),
  severity: text('severity').notNull().default('Unknown'),
  urgency: text('urgency').notNull().default('Unknown'),
  certainty: text('certainty').notNull().default('Unknown'),
  headline: text('headline').notNull(),
  description: text('description').notNull().default(''),
  instruction: text('instruction').notNull().default(''),
  areaDesc: text('area_desc').notNull().default(''),
  lgdDistrictCode: text('lgd_district_code').default(''),
  sentAt: text('sent_at').default(''),
  effectiveAt: text('effective_at').default(''),
  expiresAt: text('expires_at').default(''),
  polygonGeoJson: jsonb('polygon_geojson').$type<Record<string, unknown> | null>().default(null),
  sourceUrl: text('source_url').notNull(),
  sourceName: text('source_name').notNull().default('NDMA SACHET (CAP 1.2)'),
  fetchedAt: timestamp('fetched_at').defaultNow().notNull(),
});

export const geocodeCache = pgTable('geocode_cache', {
  id: serial('id').primaryKey(),
  queryKey: text('query_key').notNull().unique(),
  displayName: text('display_name').notNull(),
  lat: doublePrecision('lat').notNull(),
  lon: doublePrecision('lon').notNull(),
  bbox: jsonb('bbox').$type<number[]>().notNull().default([]),
  boundaryGeoJson: jsonb('boundary_geojson').$type<Record<string, unknown> | null>().default(null),
  source: text('source').notNull().default('OpenStreetMap Nominatim'),
  fetchedAt: timestamp('fetched_at').defaultNow().notNull(),
});
