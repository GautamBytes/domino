import { EconomySchema, type Economy } from './financeSettings';
import { z } from 'zod';

export const STATION_ARCHETYPES = [
  'shelf',
  'bench',
  'printer',
  'dock',
  'mixer',
  'oven',
  'counter',
  'triage',
  'repair',
  'qa',
] as const;
export type StationArchetype = (typeof STATION_ARCHETYPES)[number];

export const FACILITY_THEMES = ['holiday-fulfilment', 'artisan-bakery', 'repair-lab'] as const;
export type FacilityTheme = (typeof FACILITY_THEMES)[number];

export const VEHICLE_KINDS = ['holiday-truck', 'bakery-van', 'cargo-sprinter'] as const;
export type VehicleKind = (typeof VEHICLE_KINDS)[number];

export const DISASTER_KINDS = [
  'equipment_failure',
  'snowstorm_delay',
  'viral_surge',
  'workforce_illness',
  'early_truck',
  'power_outage',
] as const;
export type DisasterKind = (typeof DISASTER_KINDS)[number];

export const INTERVENTION_KINDS = [
  'add_equipment',
  'add_staff',
  'reassign_staff',
  'enable_reroute',
  'extend_cutoff',
] as const;
export type InterventionKind = (typeof INTERVENTION_KINDS)[number];

export const StationNodeSchema = z.object({
  id: z
    .string()
    .min(1)
    .max(32)
    .regex(/^[a-z0-9_-]+$/i),
  label: z.string().min(1).max(36),
  archetype: z.enum(STATION_ARCHETYPES),
  equipmentLabel: z.string().min(1).max(36),
  workers: z.number().int().min(1).max(12),
  equipmentUnits: z.number().int().min(1).max(12),
  serviceTimeSec: z.number().min(6).max(240),
  powerRequired: z.boolean().default(true),
  gridX: z.number().min(0.5).max(22),
  gridY: z.number().min(0.8).max(7.5),
});
export type StationNode = z.infer<typeof StationNodeSchema>;

export const RouteEdgeSchema = z.object({
  from: z.string().min(1).max(32),
  to: z.string().min(1).max(32),
  weight: z.number().min(0.05).max(10).default(1),
  laneLabel: z.string().max(32).optional(),
  isBackupRoute: z.boolean().optional().default(false),
  enabled: z.boolean().optional().default(true),
});
export type RouteEdge = z.infer<typeof RouteEdgeSchema>;

export const FacilityLayoutSchema = z.object({
  id: z.string().min(1).max(48),
  name: z.string().min(1).max(64),
  theme: z.enum(FACILITY_THEMES),
  catalog: z.array(z.string().min(1).max(64)).min(1).max(30).optional(),
  vehicleKind: z.enum(VEHICLE_KINDS),
  itemNoun: z.string().min(1).max(24),
  entryStationId: z.string().min(1).max(32),
  exitStationId: z.string().min(1).max(32),
  stations: z.array(StationNodeSchema).min(2).max(8),
  edges: z.array(RouteEdgeSchema).min(1).max(16),
});
export type FacilityLayout = z.infer<typeof FacilityLayoutSchema>;

export const DisasterIncidentSchema = z.object({
  id: z.string().min(1).max(48),
  kind: z.enum(DISASTER_KINDS),
  label: z.string().min(1).max(64),
  startMin: z.number().min(0).max(120),
  durationMin: z.number().min(1).max(120),
  targetStationId: z.string().max(32).optional(),
  magnitude: z.number().min(1).max(20).default(1),
});
export type DisasterIncident = z.infer<typeof DisasterIncidentSchema>;

export const TimedInterventionSchema = z.object({
  id: z.string().min(1).max(48),
  label: z.string().min(1).max(80),
  effectiveSec: z.number().min(0).max(14400),
  kind: z.enum(INTERVENTION_KINDS),
  targetStationId: z.string().max(32).optional(),
  sourceStationId: z.string().max(32).optional(),
  delta: z.number().min(1).max(60).default(1),
});
export type TimedIntervention = z.infer<typeof TimedInterventionSchema>;

export const ScenarioConfigSchema = z.object({
  name: z.string().min(1).max(80),
  subtitle: z.string().max(160).optional().default(''),
  seed: z.number().int().min(1).max(2147483647),
  baseOrders: z.number().int().min(6).max(560),
  demandMultiplier: z.number().min(0.5).max(10),
  arrivalWindowMin: z.number().int().min(15).max(90),
  startClockMin: z.number().int().min(0).max(1439),
  cutoffMin: z.number().int().min(20).max(150),
  layout: FacilityLayoutSchema,
  incidents: z.array(DisasterIncidentSchema).max(12).default([]),
  interventions: z.array(TimedInterventionSchema).max(12).default([]),
  branchPointSec: z.number().min(0).max(14400).nullable().optional().default(null),
});
export type ScenarioConfig = z.infer<typeof ScenarioConfigSchema>;

export type GiftCategory = 'toy' | 'apparel' | 'home' | 'book';

export interface ParcelOrder {
  id: string;
  index: number;
  itemName: string;
  routeTag: string;
  category: GiftCategory;
  ribbonColor: string;
  arrivalSec: number;
  complexityFactor: number;
  routeRoll: number;
  isViral: boolean;
  sourceIncidentId?: string;
}

export interface StationVisit {
  stationId: string;
  workerSlot: number;
  enteredQueueSec: number;
  startedServiceSec: number;
  completedServiceSec: number;
  waitSec: number;
  serviceSec: number;
  delayedByIncidents: string[];
}

export interface ParcelTrace {
  order: ParcelOrder;
  path: string[];
  visits: Record<string, StationVisit>;
  loadedOnTruckSec: number;
  totalCycleSec: number;
  totalWaitSec: number;
  missedCutoff: boolean;
  latenessSec: number;
  longestWaitStation: string;
  affectedByIncidents: string[];
}

export interface StationSummary {
  stationId: string;
  label: string;
  archetype: StationArchetype;
  equipmentLabel: string;
  workers: number;
  equipmentUnits: number;
  effectiveServers: number;
  hardwareCapped: boolean;
  effectiveCapacityPerMin: number;
  utilization: number;
  avgWaitSec: number;
  maxWaitSec: number;
  peakQueue: number;
  totalProcessedBeforeCutoff: number;
  totalVisited: number;
}

export interface IncidentImpact {
  incidentId: string;
  kind: DisasterKind;
  label: string;
  startSec: number;
  endSec: number;
  affectedStations: string[];
  affectedOrderCount: number;
  extraViralOrders: number;
  downtimeSec: number;
  peakQueueDuring: number;
  recoveredAtSec: number | null;
}

export interface SimulationSummary {
  totalOrders: number;
  baselineOrders: number;
  viralOrders: number;
  shippedOnTime: number;
  missedCutoff: number;
  onTimeRate: number;
  baseCutoffSec: number;
  effectiveCutoffSec: number;
  horizonSec: number;
  lastParcelLoadedSec: number;
  avgCycleSec: number;
  avgTotalWaitSec: number;
  maxTotalWaitSec: number;
  bottleneckStation: string;
  perStation: Record<string, StationSummary>;
  incidentImpacts: IncidentImpact[];
}

export interface SimulationResult {
  config: ScenarioConfig;
  parcels: ParcelTrace[];
  summary: SimulationSummary;
}

export type ParcelPhase =
  | 'not-arrived'
  | 'conveyor-in'
  | 'queued'
  | 'processing'
  | 'conveyor-between'
  | 'conveyor-out'
  | 'loaded'
  | 'stranded';

export interface LiveParcelState {
  id: string;
  index: number;
  itemName: string;
  routeTag: string;
  ribbonColor: string;
  isViral: boolean;
  phase: ParcelPhase;
  stationId: string | null;
  fromStation: string | null;
  toStation: string | null;
  workerSlot: number | null;
  queuePosition: number;
  progress: number;
  missedCutoff: boolean;
  currentWaitSec: number;
  path: string[];
}

export interface LiveStationSnapshot {
  stationId: string;
  queuedIds: string[];
  activeSlots: Array<{ slot: number; parcelId: string | null; progress: number }>;
  processedCount: number;
  hardwareCapped: boolean;
  effectiveServers: number;
  workers: number;
  equipmentUnits: number;
  failedUnits: number;
  sickWorkers: number;
  powerOut: boolean;
  rerouteActive: boolean;
}

export interface ActiveDisasterState {
  id: string;
  kind: DisasterKind;
  label: string;
  targetStationId?: string;
  progress: number;
}

export interface SimulationSnapshot {
  simSec: number;
  cutoffReached: boolean;
  effectiveCutoffSec: number;
  truckProgress: number;
  arrivedCount: number;
  loadedOnTimeCount: number;
  lateAfterCutoffCount: number;
  inSystemCount: number;
  activeDisasters: ActiveDisasterState[];
  powerOut: boolean;
  snowing: boolean;
  viralActive: boolean;
  stations: Record<string, LiveStationSnapshot>;
  parcels: LiveParcelState[];
}

export interface ComparisonRecord {
  economy?: Economy;
  id: string;
  createdAt: string;
  title: string;
  comparisonStatus: 'fair' | 'mismatched';
  mismatchReasons: string[];
  branchPointSec: number | null;
  shopA: ScenarioConfig;
  shopB: ScenarioConfig;
  selectedGiftId: string | null;
  summaryA: Pick<
    SimulationSummary,
    'totalOrders' | 'shippedOnTime' | 'missedCutoff' | 'onTimeRate' | 'bottleneckStation' | 'avgTotalWaitSec'
  >;
  summaryB: Pick<
    SimulationSummary,
    'totalOrders' | 'shippedOnTime' | 'missedCutoff' | 'onTimeRate' | 'bottleneckStation' | 'avgTotalWaitSec'
  >;
}

export const ComparisonInputSchema = z.object({
  economy: EconomySchema.optional(),
  title: z.string().min(1).max(96),
  shopA: ScenarioConfigSchema,
  shopB: ScenarioConfigSchema,
  selectedGiftId: z.string().max(32).nullable().optional().default(null),
  publicShareOptIn: z.literal(true),
});
export type ComparisonInput = z.infer<typeof ComparisonInputSchema>;
