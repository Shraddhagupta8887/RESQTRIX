import type { WhatIfSnapshot } from '../types/resqtrix.ts';

export interface CrisisAnalysisInput {
  crisisType: string;
  locationName: string;
  sector: string;
  severity: 'low' | 'moderate' | 'high' | 'critical';
  affectedPopulation: number;
  availableResourcesSummary: string;
  additionalDetails: string;
}

export interface CrisisAnalysisResult {
  title: string;
  severityAssessment: string;
  priorityLevel: 'P1 - Critical' | 'P2 - High' | 'P3 - Moderate' | 'P4 - Standard';
  priorityScore: number;
  affectedAreaAssessment: string;
  recommendedActions: Array<{ action: string; urgency: string; reason: string }>;
  resourceRequirements: Array<{ resource: string; quantity: number; unit: string; rationale: string }>;
  reasoning: string;
  analysisSource: 'gemini_ai' | 'rule_engine_demo';
  humanControlNote: string;
}

export function runDeterministicCrisisEngine(input: CrisisAnalysisInput): CrisisAnalysisResult {
  const sevWeights: Record<CrisisAnalysisInput['severity'], number> = {
    low: 25,
    moderate: 48,
    high: 74,
    critical: 94,
  };
  const typeBonus: Record<string, number> = {
    Flood: 6,
    Earthquake: 10,
    Fire: 8,
    Cyclone: 9,
    'Industrial Hazard': 10,
    'Medical Surge': 7,
    Landslide: 8,
    Heatwave: 5,
  };

  const popFactor = Math.min(18, Math.round(Math.log10(Math.max(10, input.affectedPopulation)) * 4.2));
  const rawScore = sevWeights[input.severity] + (typeBonus[input.crisisType] ?? 5) + popFactor - 8;
  const priorityScore = Math.max(15, Math.min(99, rawScore));

  const priorityLevel: CrisisAnalysisResult['priorityLevel'] =
    priorityScore >= 85
      ? 'P1 - Critical'
      : priorityScore >= 65
        ? 'P2 - High'
        : priorityScore >= 42
          ? 'P3 - Moderate'
          : 'P4 - Standard';

  const pop = Math.max(1, input.affectedPopulation);
  const waterLiters = pop * 6;
  const foodPacks = pop * 3;
  const medicalKits = Math.max(5, Math.ceil(pop * (input.severity === 'critical' ? 0.25 : 0.14)));
  const shelterBeds = Math.ceil(pop * (input.severity === 'critical' ? 0.65 : 0.4));
  const rescueTeams = Math.max(1, Math.ceil(pop / (input.severity === 'critical' ? 280 : 480)));
  const vehicles = Math.max(1, Math.ceil(rescueTeams * 1.5));

  const actionsByType: Record<string, Array<{ action: string; urgency: string; reason: string }>> = {
    Flood: [
      {
        action: 'Restrict low-lying road access and establish elevated evacuation corridors.',
        urgency: 'Immediate (0–30 min)',
        reason: 'Prevents stranded vehicles and preserves clear emergency ingress routes.',
      },
      {
        action: 'Prioritize potable water distribution and waterborne-illness triage kits.',
        urgency: 'High (30–90 min)',
        reason: 'Flood events contaminate municipal water lines and rapidly elevate dehydration risk.',
      },
      {
        action: 'Deploy virtual recon units to survey blocked bridges before sending ground teams.',
        urgency: 'Immediate (0–20 min)',
        reason: 'Reduces responder exposure to unstable embankments and submerged debris.',
      },
    ],
    Earthquake: [
      {
        action: 'Initiate structural integrity surveys for hospitals, shelters, and overpass corridors.',
        urgency: 'Immediate (0–20 min)',
        reason: 'Aftershock hazards require rapid verification before occupying enclosed shelters.',
      },
      {
        action: 'Open outdoor assembly points with trauma stabilization and lighting units.',
        urgency: 'Immediate (0–45 min)',
        reason: 'Provides immediate safe staging for displaced residents away from damaged facades.',
      },
      {
        action: 'Coordinate multi-team search grids using prioritized sector density mapping.',
        urgency: 'High (30–120 min)',
        reason: 'Concentrates rescue personnel where structural damage and population density overlap.',
      },
    ],
    Fire: [
      {
        action: 'Establish upwind containment perimeters and staged evacuation notifications.',
        urgency: 'Immediate (0–15 min)',
        reason: 'Minimizes smoke inhalation exposure and protects adjacent medical infrastructure.',
      },
      {
        action: 'Pre-position respiratory medical kits and burn-care triage teams at nearest clinics.',
        urgency: 'High (15–60 min)',
        reason: 'Urban fires produce acute respiratory distress clusters alongside thermal injuries.',
      },
      {
        action: 'Re-route supply convoys around active smoke and heat corridors.',
        urgency: 'Immediate (0–30 min)',
        reason: 'Maintains uninterrupted shelter and relief delivery to unaffected neighboring sectors.',
      },
    ],
  };

  const defaultActions = [
    {
      action: `Verify sector perimeter access and establish primary safe staging around ${input.sector}.`,
      urgency: 'Immediate (0–30 min)',
      reason: `Clear staging enables coordinated incoming relief for ~${pop.toLocaleString()} affected people.`,
    },
    {
      action: `Dispatch rapid assessment units to validate shelter readiness and road clearance in ${input.locationName}.`,
      urgency: 'High (30–60 min)',
      reason: 'Prevents misrouting teams into inaccessible or over-capacity locations.',
    },
    {
      action: 'Publish multilingual safety guidance (EN/HI/MR) and update local offline cache packages.',
      urgency: 'Medium (60–120 min)',
      reason: 'Supports residents waiting for assistance when cellular connectivity is degraded.',
    },
  ];

  return {
    title: `${input.crisisType} Assessment — ${input.locationName}`,
    severityAssessment: `Severity rated ${input.severity.toUpperCase()} (${priorityScore}/100 composite priority). Estimated population impact: ${pop.toLocaleString()} residents in ${input.sector}.`,
    priorityLevel,
    priorityScore,
    affectedAreaAssessment: `${input.locationName} (${input.sector}) shows elevated coordination demand for shelter access, clean water, and verified route status. Additional context noted: ${input.additionalDetails.trim() || 'No extra field notes provided.'}`,
    recommendedActions: actionsByType[input.crisisType] ?? defaultActions,
    resourceRequirements: [
      {
        resource: 'Drinking Water',
        quantity: waterLiters,
        unit: 'liters',
        rationale: 'Baseline 6L per affected resident for 48-hour emergency stabilization.',
      },
      {
        resource: 'Food Rations',
        quantity: foodPacks,
        unit: 'packs',
        rationale: '3 ready-to-eat ration packs per affected resident over initial 24–36 hours.',
      },
      {
        resource: 'Medical Supplies',
        quantity: medicalKits,
        unit: 'kits',
        rationale:
          input.severity === 'critical'
            ? 'Elevated 25% coverage ratio due to critical injury and exposure profile.'
            : 'Standard 14% triage coverage ratio for rapid stabilization.',
      },
      {
        resource: 'Shelter Capacity',
        quantity: shelterBeds,
        unit: 'beds',
        rationale:
          input.severity === 'critical'
            ? '65% displacement estimate for critical-severity urban incidents.'
            : '40% displacement estimate for moderate-to-high severity incidents.',
      },
      {
        resource: 'Rescue Teams',
        quantity: rescueTeams,
        unit: 'teams',
        rationale: 'Sized to maintain safe sector sweep coverage and rapid triage turnaround.',
      },
      {
        resource: 'Emergency Vehicles',
        quantity: vehicles,
        unit: 'vehicles',
        rationale: 'Transport buffer (1.5x team count) to handle blocked roads and supply shuttles.',
      },
    ],
    reasoning: `Calculated by the transparent RESQTRIX rule engine using severity base weight (${sevWeights[input.severity]}), incident type factor (${input.crisisType}: +${typeBonus[input.crisisType] ?? 5}), and logarithmic population scale (+${popFactor}). Available resource notes considered: ${input.availableResourcesSummary.trim() || 'baseline inventory'}.`,
    analysisSource: 'rule_engine_demo',
    humanControlNote:
      'Simulated AI advisory only. All emergency dispatch, evacuation, and resource decisions remain strictly under human operator control.',
  };
}

export interface OptimizeInput {
  events: Array<{
    id: number;
    sector: string;
    severity: string;
    priorityScore: number;
    affectedPopulation: number;
    status: string;
  }>;
  resources: Array<{
    resourceKey: string;
    name: string;
    unit: string;
    totalQuantity: number;
    availableQuantity: number;
    estimatedDemand: number;
  }>;
  scenarioModifiers?: {
    waterMultiplier?: number;
    shelterMultiplier?: number;
    populationMultiplier?: number;
    unavailableTeams?: number;
    blockedRoadExtra?: number;
    blockedRoadCountBase?: number;
    availableTeamsBase?: number;
    availableShelterBase?: number;
  };
}

export interface OptimizationResult {
  snapshot: WhatIfSnapshot;
  allocations: Array<{
    crisisEventId: number | null;
    sector: string;
    resourceKey: string;
    allocatedQuantity: number;
    demandQuantity: number;
    unmetQuantity: number;
    priorityScore: number;
    rationale: string;
  }>;
}

const DEMAND_PER_PERSON: Record<string, number> = {
  food: 3,
  water: 6,
  medical: 0.2,
  shelter: 0.55,
  rescue_teams: 0.004,
  vehicles: 0.008,
};

export function runResourceOptimization(input: OptimizeInput): OptimizationResult {
  const mods = input.scenarioModifiers ?? {};
  const popMult = mods.populationMultiplier ?? 1;
  const waterMult = mods.waterMultiplier ?? 1;
  const shelterMult = mods.shelterMultiplier ?? 1;
  const unavailableTeams = mods.unavailableTeams ?? 0;

  const activeEvents = input.events
    .filter((e) => e.status === 'active' || e.status === 'monitoring')
    .sort((a, b) => b.priorityScore - a.priorityScore);

  const sectorPopMap = new Map<string, { eventId: number | null; priority: number; pop: number; severity: string }>();
  for (const ev of activeEvents) {
    const existing = sectorPopMap.get(ev.sector);
    const scaledPop = Math.round(ev.affectedPopulation * popMult);
    if (!existing) {
      sectorPopMap.set(ev.sector, {
        eventId: ev.id,
        priority: ev.priorityScore,
        pop: scaledPop,
        severity: ev.severity,
      });
    } else {
      existing.pop += scaledPop;
      existing.priority = Math.max(existing.priority, ev.priorityScore);
    }
  }

  const orderedSectors = Array.from(sectorPopMap.entries()).sort((a, b) => b[1].priority - a[1].priority);

  const allocations: OptimizationResult['allocations'] = [];
  const resourceBreakdown: WhatIfSnapshot['resourceBreakdown'] = [];
  const sectorStats = new Map<
    string,
    { priorityScore: number; allocated: number; demand: number; unmet: number; severity: string }
  >();

  for (const res of input.resources) {
    let available = res.availableQuantity;
    if (res.resourceKey === 'water') available = Math.max(0, Math.round(available * waterMult));
    if (res.resourceKey === 'shelter') available = Math.max(0, Math.round(available * shelterMult));
    if (res.resourceKey === 'rescue_teams') available = Math.max(0, available - unavailableTeams);
    if (res.resourceKey === 'vehicles' && (mods.blockedRoadExtra ?? 0) > 0) {
      available = Math.max(0, Math.round(available * 0.88));
    }

    let remaining = available;
    let totalResDemand = 0;
    let totalResAlloc = 0;

    const factor = DEMAND_PER_PERSON[res.resourceKey] ?? 0.5;

    for (const [sector, info] of orderedSectors) {
      const demand = Math.max(
        res.resourceKey === 'rescue_teams' || res.resourceKey === 'vehicles' ? 1 : 10,
        Math.ceil(info.pop * factor * (info.severity === 'critical' ? 1.2 : 1)),
      );
      totalResDemand += demand;

      const alloc = Math.min(remaining, demand);
      remaining = Math.max(0, remaining - alloc);
      totalResAlloc += alloc;
      const unmet = Math.max(0, demand - alloc);

      const reason =
        unmet > 0
          ? `Allocated ${alloc.toLocaleString()} of ${demand.toLocaleString()} ${res.unit} by priority rank (${info.priority}/100); ${unmet.toLocaleString()} ${res.unit} unmet due to limited pool.`
          : `Fully covered ${demand.toLocaleString()} ${res.unit} based on ${info.severity} urgency (${info.priority}/100) and population impact.`;

      allocations.push({
        crisisEventId: info.eventId,
        sector,
        resourceKey: res.resourceKey,
        allocatedQuantity: alloc,
        demandQuantity: demand,
        unmetQuantity: unmet,
        priorityScore: info.priority,
        rationale: reason,
      });

      const current = sectorStats.get(sector) ?? {
        priorityScore: info.priority,
        allocated: 0,
        demand: 0,
        unmet: 0,
        severity: info.severity,
      };
      current.allocated += alloc;
      current.demand += demand;
      current.unmet += unmet;
      sectorStats.set(sector, current);
    }

    resourceBreakdown.push({
      resourceKey: res.resourceKey,
      name: res.name,
      available,
      demand: totalResDemand,
      allocated: totalResAlloc,
      unmet: Math.max(0, totalResDemand - totalResAlloc),
    });
  }

  const totalDemand = resourceBreakdown.reduce((s, r) => s + r.demand, 0);
  const totalAllocated = resourceBreakdown.reduce((s, r) => s + r.allocated, 0);
  const totalUnmet = resourceBreakdown.reduce((s, r) => s + r.unmet, 0);
  const coveragePercent = totalDemand > 0 ? Math.round((totalAllocated / totalDemand) * 100) : 100;
  const affectedPopulation = orderedSectors.reduce((s, [, info]) => s + info.pop, 0);

  const sectorPriorities = Array.from(sectorStats.entries())
    .map(([sector, st]) => ({
      sector,
      priorityScore: st.priorityScore,
      allocated: st.allocated,
      demand: st.demand,
      unmet: st.unmet,
      rationale: `${sector} ranked priority ${st.priorityScore}/100 (${st.severity}) with ${
        st.unmet > 0 ? `${st.unmet.toLocaleString()} units unmet across combined pools` : 'full projected coverage'
      }.`,
    }))
    .sort((a, b) => b.priorityScore - a.priorityScore);

  return {
    snapshot: {
      totalDemand,
      totalAllocated,
      totalUnmet,
      coveragePercent,
      affectedPopulation,
      availableTeams: Math.max(0, (mods.availableTeamsBase ?? 8) - unavailableTeams),
      availableShelterCapacity: Math.max(0, Math.round((mods.availableShelterBase ?? 2400) * shelterMult)),
      blockedRoads: (mods.blockedRoadCountBase ?? 2) + (mods.blockedRoadExtra ?? 0),
      sectorPriorities,
      resourceBreakdown,
    },
    allocations,
  };
}
