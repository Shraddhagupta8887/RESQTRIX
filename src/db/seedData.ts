import { count } from 'drizzle-orm';
import { db } from './index.ts';
import {
  crisisEvents,
  emergencyRequests,
  safeLocations,
  resourceInventory,
  resourceAllocations,
  rescueTeams,
  virtualRobots,
  communityAssistance,
  roadSegments,
  whatIfSimulations,
  auditLogs,
} from './schema.ts';
import { runResourceOptimization } from '../lib/crisisEngine.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = runSeedIfEmpty().finally(() => {
    seedPromise = null;
  });
  return seedPromise;
}

async function runSeedIfEmpty(): Promise<void> {
  const existingEvents = await db.select({ total: count() }).from(crisisEvents);
  if ((existingEvents[0]?.total ?? 0) > 0) {
    return;
  }

  const insertedEvents = await db
    .insert(crisisEvents)
    .values([
      {
        code: 'CR-101',
        title: 'East Canal Flash Flood',
        crisisType: 'Flood',
        locationName: 'East Canal Embankment & Low-Lying Blocks',
        sector: 'East Harbour',
        severity: 'critical',
        priorityScore: 94,
        status: 'active',
        affectedPopulation: 1850,
        description:
          'Simulated heavy rainfall surge overflowing East Canal basin; waterlogging reported on two primary access bridges.',
        recommendedActions: [
          {
            action: 'Seal flooded underpasses and route traffic through North Arterial Ring.',
            urgency: 'Immediate (0–20 min)',
            reason: 'Prevents rescue vehicles from stalling in deep runoff channels.',
          },
          {
            action: 'Dispatch clean drinking water and ORS packs to Harbour relief shelters.',
            urgency: 'Immediate (0–45 min)',
            reason: 'Elevated contamination risk in ground-level water tanks.',
          },
          {
            action: 'Send aerial recon unit ROB-01 to inspect eastern bridge piers.',
            urgency: 'Immediate (0–15 min)',
            reason: 'Provides fast visual verification before committing heavy rescue trucks.',
          },
        ],
        resourceRequirements: [
          { resource: 'Drinking Water', quantity: 11100, unit: 'liters', rationale: '6L per person stabilization target' },
          { resource: 'Food Rations', quantity: 5550, unit: 'packs', rationale: '3 ration packs per person' },
          { resource: 'Medical Supplies', quantity: 420, unit: 'kits', rationale: 'Elevated waterborne triage buffer' },
        ],
        reasoning:
          'Ranked P1 due to critical severity, rapid onset, high population density near embankment, and partial arterial road blockage.',
        analysisSource: 'rule_engine_demo',
        xCoord: 26,
        zCoord: 18,
        radius: 17,
        isSimulated: true,
      },
      {
        code: 'CR-102',
        title: 'Industrial Substation Thermal Event',
        crisisType: 'Fire',
        locationName: 'Metro Grid Substation 4',
        sector: 'South Industrial',
        severity: 'high',
        priorityScore: 81,
        status: 'active',
        affectedPopulation: 640,
        description:
          'Simulated transformer overheating and localized smoke plume requiring upwind buffer and backup power verification.',
        recommendedActions: [
          {
            action: 'Enforce 350m upwind perimeter around Substation 4.',
            urgency: 'Immediate (0–15 min)',
            reason: 'Reduces smoke inhalation exposure for nearby residential pockets.',
          },
          {
            action: 'Confirm backup generator runtime at Central Trauma Hospital.',
            urgency: 'High (15–45 min)',
            reason: 'Protects critical ICU loads in case feeder lines trip.',
          },
        ],
        resourceRequirements: [
          { resource: 'Medical Supplies', quantity: 140, unit: 'kits', rationale: 'Respiratory & burn triage readiness' },
          { resource: 'Rescue Teams', quantity: 2, unit: 'teams', rationale: 'Perimeter evacuation and staging' },
        ],
        reasoning:
          'Ranked P2 due to critical infrastructure adjacency and potential cascading power outage risk.',
        analysisSource: 'rule_engine_demo',
        xCoord: -24,
        zCoord: 22,
        radius: 13,
        isSimulated: true,
      },
      {
        code: 'CR-103',
        title: 'Central Transit Hub Structural Advisory',
        crisisType: 'Earthquake',
        locationName: 'Old Market Overpass & Annex',
        sector: 'Central Sector',
        severity: 'moderate',
        priorityScore: 62,
        status: 'monitoring',
        affectedPopulation: 420,
        description:
          'Simulated minor tremor crack report requiring structural survey and crowd redirection to Central Plaza.',
        recommendedActions: [
          {
            action: 'Assign ROB-03 structural survey unit to inspect overpass bearings.',
            urgency: 'High (20–60 min)',
            reason: 'Verifies clearance before re-opening transit corridor.',
          },
          {
            action: 'Keep North Assembly Plaza staffed with multilingual guidance teams.',
            urgency: 'Medium (60–120 min)',
            reason: 'Maintains orderly pedestrian movement away from inspected masonry.',
          },
        ],
        resourceRequirements: [
          { resource: 'Shelter Capacity', quantity: 190, unit: 'beds', rationale: 'Precautionary overnight staging' },
          { resource: 'Food Rations', quantity: 1260, unit: 'packs', rationale: '24-hour displaced commuter reserve' },
        ],
        reasoning:
          'Ranked P3 because casualties are not reported, yet transit hub centrality amplifies congestion risk.',
        analysisSource: 'rule_engine_demo',
        xCoord: -2,
        zCoord: -4,
        radius: 10,
        isSimulated: true,
      },
    ])
    .onConflictDoNothing()
    .returning();

  const insertedTeams = await db
    .insert(rescueTeams)
    .values([
      {
        code: 'ALPHA-1',
        name: 'Alpha Swift Response',
        specialty: 'Flood & Water Rescue',
        status: 'deployed',
        memberCount: 8,
        vehicleCount: 2,
        currentSector: 'East Harbour',
        xCoord: 20,
        zCoord: 12,
        assignedRequestCode: 'SOS-DEMO-101',
        isSimulated: true,
      },
      {
        code: 'BRAVO-2',
        name: 'Bravo Medical Triage',
        specialty: 'Emergency Medicine',
        status: 'deployed',
        memberCount: 6,
        vehicleCount: 2,
        currentSector: 'Central Sector',
        xCoord: 4,
        zCoord: -12,
        assignedRequestCode: 'SOS-DEMO-102',
        isSimulated: true,
      },
      {
        code: 'CHARLIE-3',
        name: 'Charlie Structural Unit',
        specialty: 'Urban Search & Shoring',
        status: 'available',
        memberCount: 10,
        vehicleCount: 3,
        currentSector: 'North Medical',
        xCoord: -14,
        zCoord: -22,
        isSimulated: true,
      },
      {
        code: 'DELTA-4',
        name: 'Delta Fire & HazMat',
        specialty: 'Industrial Containment',
        status: 'deployed',
        memberCount: 8,
        vehicleCount: 2,
        currentSector: 'South Industrial',
        xCoord: -18,
        zCoord: 18,
        assignedRequestCode: 'SOS-DEMO-103',
        isSimulated: true,
      },
      {
        code: 'ECHO-5',
        name: 'Echo Supply Logistics',
        specialty: 'Water & Relief Transport',
        status: 'available',
        memberCount: 6,
        vehicleCount: 3,
        currentSector: 'West Residential',
        xCoord: -28,
        zCoord: -8,
        isSimulated: true,
      },
      {
        code: 'FOXTROT-6',
        name: 'Foxtrot Community Liaison',
        specialty: 'Shelter Coordination',
        status: 'standby',
        memberCount: 5,
        vehicleCount: 1,
        currentSector: 'North Medical',
        xCoord: 14,
        zCoord: -24,
        isSimulated: true,
      },
    ])
    .onConflictDoNothing()
    .returning();

  const teamByCode = new Map(insertedTeams.map((t) => [t.code, t.id]));

  await db
    .insert(emergencyRequests)
    .values([
      {
        requestCode: 'SOS-DEMO-101',
        emergencyType: 'Flood Trapped',
        severity: 'critical',
        description: 'Demo record: Six residents requesting elevated transport near Canal Wharf Block C.',
        locationText: 'Canal Wharf Block C (Demo Location)',
        sector: 'East Harbour',
        contactInfo: '',
        status: 'team_dispatched',
        assignedTeamId: teamByCode.get('ALPHA-1') ?? null,
        priorityScore: 95,
        isPrivate: false,
        isSimulated: true,
      },
      {
        requestCode: 'SOS-DEMO-102',
        emergencyType: 'Medical Emergency',
        severity: 'high',
        description: 'Demo record: Insulin refrigeration lost after local feeder interruption; urgent clinic transfer.',
        locationText: 'Civic Annex East Wing (Demo Location)',
        sector: 'Central Sector',
        contactInfo: '',
        status: 'team_assigned',
        assignedTeamId: teamByCode.get('BRAVO-2') ?? null,
        priorityScore: 84,
        isPrivate: false,
        isSimulated: true,
      },
      {
        requestCode: 'SOS-DEMO-103',
        emergencyType: 'Smoke / Air Quality',
        severity: 'high',
        description: 'Demo record: Elderly shelter wing reporting smoke drift near Substation 4 perimeter.',
        locationText: 'Industrial Avenue Gate 2 (Demo Location)',
        sector: 'South Industrial',
        contactInfo: '',
        status: 'under_review',
        assignedTeamId: teamByCode.get('DELTA-4') ?? null,
        priorityScore: 79,
        isPrivate: false,
        isSimulated: true,
      },
      {
        requestCode: 'SOS-DEMO-104',
        emergencyType: 'Clean Water Shortage',
        severity: 'moderate',
        description: 'Demo record: Community hall hosting 45 displaced citizens requests bottled drinking water.',
        locationText: 'Westwood Hall (Demo Location)',
        sector: 'West Residential',
        contactInfo: '',
        status: 'received',
        priorityScore: 63,
        isPrivate: false,
        isSimulated: true,
      },
      {
        requestCode: 'SOS-DEMO-105',
        emergencyType: 'Shelter Check-In',
        severity: 'low',
        description: 'Demo record: Family evacuated successfully and confirmed intake at North Civic Arena.',
        locationText: 'North Civic Arena (Demo Location)',
        sector: 'North Medical',
        contactInfo: '',
        status: 'completed',
        priorityScore: 30,
        isPrivate: false,
        isSimulated: true,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(safeLocations)
    .values([
      {
        code: 'LOC-H01',
        name: 'Metro Central Trauma Hospital',
        locationType: 'hospital',
        sector: 'North Medical',
        address: '140 Lifeline Blvd (Demo Coordinates)',
        xCoord: -8,
        zCoord: -22,
        totalCapacity: 420,
        availableCapacity: 118,
        status: 'open',
        resourcesSummary: ['ICU & Trauma Care', 'Backup Generators', 'Oxygen Reserve', 'Helipad'],
        lastVerifiedAt: new Date(Date.now() - 45 * 60 * 1000),
        isSimulated: true,
      },
      {
        code: 'LOC-H02',
        name: 'Harbourview General Medical',
        locationType: 'hospital',
        sector: 'East Harbour',
        address: '88 Lighthouse Crescent (Demo Coordinates)',
        xCoord: 28,
        zCoord: -16,
        totalCapacity: 260,
        availableCapacity: 34,
        status: 'limited',
        resourcesSummary: ['Emergency Triage', 'Waterborne Care', 'Ambulance Bay'],
        lastVerifiedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
        isSimulated: true,
      },
      {
        code: 'LOC-S01',
        name: 'North Civic Sports Arena Shelter',
        locationType: 'shelter',
        sector: 'North Medical',
        address: '12 Summit Park Rd (Demo Coordinates)',
        xCoord: 12,
        zCoord: -28,
        totalCapacity: 1200,
        availableCapacity: 740,
        status: 'open',
        resourcesSummary: ['Cots & Blankets', 'Drinking Water', 'Charging Hub', 'Medical Desk'],
        lastVerifiedAt: new Date(Date.now() - 35 * 60 * 1000),
        isSimulated: true,
      },
      {
        code: 'LOC-S02',
        name: 'Westwood Polytechnic Relief Dome',
        locationType: 'shelter',
        sector: 'West Residential',
        address: '45 College Avenue (Demo Coordinates)',
        xCoord: -28,
        zCoord: -14,
        totalCapacity: 850,
        availableCapacity: 410,
        status: 'open',
        resourcesSummary: ['Family Bays', 'Hot Meals', 'Child Support Area', 'Backup Solar'],
        lastVerifiedAt: new Date(Date.now() - 80 * 60 * 1000),
        isSimulated: true,
      },
      {
        code: 'LOC-A01',
        name: 'Central Horizon Assembly Plaza',
        locationType: 'assembly',
        sector: 'Central Sector',
        address: '1 Civic Square (Demo Coordinates)',
        xCoord: 0,
        zCoord: -10,
        totalCapacity: 900,
        availableCapacity: 615,
        status: 'open',
        resourcesSummary: ['Open-Air Staging', 'Radio Relay', 'First-Aid Tent'],
        lastVerifiedAt: new Date(Date.now() - 25 * 60 * 1000),
        isSimulated: true,
      },
      {
        code: 'LOC-R01',
        name: 'South Gate Community Relief Centre',
        locationType: 'relief_centre',
        sector: 'South Industrial',
        address: '209 Foundry Lane (Demo Coordinates)',
        xCoord: -14,
        zCoord: 28,
        totalCapacity: 320,
        availableCapacity: 0,
        status: 'unverified',
        resourcesSummary: ['Dry Rations', 'Water Cans'],
        lastVerifiedAt: new Date(Date.now() - 26 * 60 * 60 * 1000),
        isSimulated: true,
      },
    ])
    .onConflictDoNothing();

  const invRows = await db
    .insert(resourceInventory)
    .values([
      {
        resourceKey: 'food',
        name: 'Food Rations',
        unit: 'packs',
        totalQuantity: 12000,
        availableQuantity: 8200,
        estimatedDemand: 9400,
        criticalThreshold: 2500,
        isSimulated: true,
      },
      {
        resourceKey: 'water',
        name: 'Drinking Water',
        unit: 'liters',
        totalQuantity: 24000,
        availableQuantity: 15200,
        estimatedDemand: 18600,
        criticalThreshold: 5000,
        isSimulated: true,
      },
      {
        resourceKey: 'medical',
        name: 'Medical Supplies',
        unit: 'kits',
        totalQuantity: 900,
        availableQuantity: 540,
        estimatedDemand: 680,
        criticalThreshold: 200,
        isSimulated: true,
      },
      {
        resourceKey: 'shelter',
        name: 'Shelter Capacity',
        unit: 'beds',
        totalQuantity: 2950,
        availableQuantity: 1765,
        estimatedDemand: 1890,
        criticalThreshold: 500,
        isSimulated: true,
      },
      {
        resourceKey: 'rescue_teams',
        name: 'Rescue Teams',
        unit: 'teams',
        totalQuantity: 12,
        availableQuantity: 8,
        estimatedDemand: 10,
        criticalThreshold: 3,
        isSimulated: true,
      },
      {
        resourceKey: 'vehicles',
        name: 'Emergency Vehicles',
        unit: 'vehicles',
        totalQuantity: 22,
        availableQuantity: 15,
        estimatedDemand: 18,
        criticalThreshold: 5,
        isSimulated: true,
      },
    ])
    .onConflictDoNothing()
    .returning();

  await db
    .insert(virtualRobots)
    .values([
      {
        robotCode: 'ROB-01',
        name: 'Aegis Sky-1',
        modelType: 'Aerial Recon Drone',
        assignedTask: 'Area assessment',
        targetSector: 'East Harbour',
        status: 'working',
        batteryLevel: 78,
        taskProgress: 64,
        xCoord: 22,
        zCoord: 15,
        targetX: 28,
        targetZ: 20,
        isSimulated: true,
      },
      {
        robotCode: 'ROB-02',
        name: 'Relay Mule-2',
        modelType: 'Supply Rover',
        assignedTask: 'Supply delivery',
        targetSector: 'East Harbour',
        status: 'en_route',
        batteryLevel: 86,
        taskProgress: 42,
        xCoord: 10,
        zCoord: 6,
        targetX: 24,
        targetZ: 14,
        isSimulated: true,
      },
      {
        robotCode: 'ROB-03',
        name: 'Vektor Grid-3',
        modelType: 'Structural Survey Unit',
        assignedTask: 'Location survey',
        targetSector: 'Central Sector',
        status: 'working',
        batteryLevel: 91,
        taskProgress: 71,
        xCoord: -4,
        zCoord: -2,
        targetX: -2,
        targetZ: -6,
        isSimulated: true,
      },
      {
        robotCode: 'ROB-04',
        name: 'Pyro Scout-4',
        modelType: 'Thermal Scout',
        assignedTask: 'Emergency site inspection',
        targetSector: 'South Industrial',
        status: 'en_route',
        batteryLevel: 63,
        taskProgress: 38,
        xCoord: -16,
        zCoord: 14,
        targetX: -24,
        targetZ: 22,
        isSimulated: true,
      },
      {
        robotCode: 'ROB-05',
        name: 'Hydro Pulse-5',
        modelType: 'Supply Rover',
        assignedTask: 'Supply delivery',
        targetSector: 'West Residential',
        status: 'idle',
        batteryLevel: 98,
        taskProgress: 0,
        xCoord: -22,
        zCoord: -12,
        targetX: -22,
        targetZ: -12,
        isSimulated: true,
      },
      {
        robotCode: 'ROB-06',
        name: 'Sentinel Eye-6',
        modelType: 'Aerial Recon Drone',
        assignedTask: 'Area assessment',
        targetSector: 'North Medical',
        status: 'charging',
        batteryLevel: 34,
        taskProgress: 100,
        xCoord: 6,
        zCoord: -20,
        targetX: 6,
        targetZ: -20,
        isSimulated: true,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(roadSegments)
    .values([
      {
        roadCode: 'RD-01',
        name: 'East Canal Bridge',
        sector: 'East Harbour',
        status: 'blocked',
        startX: 16,
        startZ: 10,
        endX: 28,
        endZ: 10,
        reason: 'Simulated standing water above safe vehicle clearance',
        isSimulated: true,
      },
      {
        roadCode: 'RD-02',
        name: 'Substation 4 Service Approach',
        sector: 'South Industrial',
        status: 'blocked',
        startX: -20,
        startZ: 16,
        endX: -20,
        endZ: 26,
        reason: 'Simulated smoke perimeter closure by safety command',
        isSimulated: true,
      },
      {
        roadCode: 'RD-03',
        name: 'Central Market Connector',
        sector: 'Central Sector',
        status: 'congested',
        startX: -10,
        startZ: 0,
        endX: 10,
        endZ: 0,
        reason: 'Simulated elevated evacuation traffic volume',
        isSimulated: true,
      },
      {
        roadCode: 'RD-04',
        name: 'North Arterial Ring',
        sector: 'North Medical',
        status: 'open',
        startX: -26,
        startZ: -18,
        endX: 26,
        endZ: -18,
        reason: 'Clear primary emergency corridor',
        isSimulated: true,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(communityAssistance)
    .values([
      {
        entryType: 'relief_centre',
        title: 'Civic Youth Dry-Ration Kitchen',
        sector: 'West Residential',
        category: 'Food & Water',
        description: 'Sample verified distribution hub serving packed meals and clean drinking water containers.',
        quantityOrCount: '450 meal packs/day',
        status: 'verified',
        generalArea: 'West Residential District (general zone)',
        isSimulated: true,
      },
      {
        entryType: 'volunteer_group',
        title: 'Harbour First-Aid Volunteer Corps',
        sector: 'East Harbour',
        category: 'Medical Support',
        description: 'Sample volunteer group assisting with shelter check-in and non-critical first-aid sorting.',
        quantityOrCount: '24 volunteers (on shift)',
        status: 'active',
        generalArea: 'East Harbour North Perimeter (general zone)',
        isSimulated: true,
      },
      {
        entryType: 'supply_offer',
        title: 'Solar Lantern & Power Bank Pool',
        sector: 'North Medical',
        category: 'Power & Comms',
        description: 'Sample community donation offering portable lighting for shelters experiencing feeder outages.',
        quantityOrCount: '85 lantern units',
        status: 'verified',
        generalArea: 'North Medical Precinct (general zone)',
        isSimulated: true,
      },
      {
        entryType: 'community_need',
        title: 'Infant Formula & Hygiene Kits',
        sector: 'East Harbour',
        category: 'Family Essentials',
        description: 'Sample shelter supply request for families relocated from low-lying embankment blocks.',
        quantityOrCount: '60 family kits needed',
        status: 'pending',
        generalArea: 'East Harbour Shelter Zone (general zone)',
        isSimulated: true,
      },
    ])
    .onConflictDoNothing();

  const eventsToOpt = insertedEvents.length > 0 ? insertedEvents : await db.select().from(crisisEvents);
  const resToOpt = invRows.length > 0 ? invRows : await db.select().from(resourceInventory);

  if (eventsToOpt.length > 0 && resToOpt.length > 0) {
    const baseline = runResourceOptimization({
      events: eventsToOpt,
      resources: resToOpt,
      scenarioModifiers: {
        blockedRoadCountBase: 2,
        availableTeamsBase: 8,
        availableShelterBase: 1765,
      },
    });

    await db.insert(resourceAllocations).values(
      baseline.allocations.map((a) => ({
        ...a,
        isSimulated: true,
      })),
    );

    const scenario = runResourceOptimization({
      events: eventsToOpt,
      resources: resToOpt,
      scenarioModifiers: {
        waterMultiplier: 0.7,
        blockedRoadExtra: 1,
        blockedRoadCountBase: 2,
        availableTeamsBase: 8,
        availableShelterBase: 1765,
      },
    });

    await db.insert(whatIfSimulations).values({
      title: 'Water Supply Drop (-30%) + Road Closure',
      scenarioType: 'water_limited',
      parameters: { waterReductionPct: 30, extraBlockedRoads: 1 },
      beforeSnapshot: baseline.snapshot as unknown as Record<string, unknown>,
      afterSnapshot: scenario.snapshot as unknown as Record<string, unknown>,
      revisedStrategy: [
        'Prioritize P1 East Harbour for 65% of remaining potable water reserves.',
        'Re-route water shuttles along North Arterial Ring to bypass East Canal Bridge.',
        'Activate Westwood community supply offers to offset 30% municipal shortfall.',
      ],
      isSimulated: true,
    });
  }

  await db.insert(auditLogs).values({
    actorRole: 'system',
    action: 'SEED_DEMO_DATA',
    entityType: 'database',
    entityId: 'resqtrix_initial_seed',
    details: { simulated: true, note: 'Initialized hackathon demonstration dataset' },
  });
}
