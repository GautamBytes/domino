import {
  cloneLayout,
  createArtisanBakeryLayout,
  createHolidayFulfilmentLayout,
  createRepairLabLayout,
} from './layouts';
import type { FacilityLayout, ScenarioConfig } from './types';

export const DEFAULT_SEED = 20261215;

export function cloneConfig(config: ScenarioConfig): ScenarioConfig {
  return {
    ...config,
    layout: cloneLayout(config.layout),
    incidents: config.incidents.map((i) => ({ ...i })),
    interventions: config.interventions.map((iv) => ({ ...iv })),
  };
}

export function createBaseHolidayConfig(overrides?: Partial<ScenarioConfig>): ScenarioConfig {
  const base: ScenarioConfig = {
    name: 'Holiday Fulfilment Centre',
    subtitle: '112 orders (2.0× load) before the 16:00 carrier cutoff',
    seed: DEFAULT_SEED,
    baseOrders: 56,
    demandMultiplier: 2.0,
    arrivalWindowMin: 45,
    startClockMin: 15 * 60,
    cutoffMin: 60,
    layout: createHolidayFulfilmentLayout(),
    incidents: [],
    interventions: [],
    branchPointSec: null,
  };
  if (!overrides) return base;
  return {
    ...base,
    ...overrides,
    layout: overrides.layout ? cloneLayout(overrides.layout) : base.layout,
    incidents: overrides.incidents ? overrides.incidents.map((i) => ({ ...i })) : base.incidents,
    interventions: overrides.interventions
      ? overrides.interventions.map((iv) => ({ ...iv }))
      : base.interventions,
  };
}

export function createBakeryConfig(overrides?: Partial<ScenarioConfig>): ScenarioConfig {
  const layout = createArtisanBakeryLayout();
  return {
    name: 'Winter Artisan Bakery',
    subtitle: '116 pastry boxes across branching Deck Ovens & Cold Icing before the 07:30 van',
    seed: DEFAULT_SEED,
    baseOrders: 58,
    demandMultiplier: 2.0,
    arrivalWindowMin: 45,
    startClockMin: 6 * 60 + 30,
    cutoffMin: 60,
    layout,
    incidents: [],
    interventions: [],
    branchPointSec: null,
    ...overrides,
  };
}

export function createRepairLabConfig(overrides?: Partial<ScenarioConfig>): ScenarioConfig {
  const layout = createRepairLabLayout();
  return {
    name: 'Returns & Micro-Repair Lab',
    subtitle: '124 returns triaged across Quick Refurb & Micro-Solder Bay before 17:00 courier',
    seed: DEFAULT_SEED,
    baseOrders: 62,
    demandMultiplier: 2.0,
    arrivalWindowMin: 45,
    startClockMin: 16 * 60,
    cutoffMin: 60,
    layout,
    incidents: [],
    interventions: [],
    branchPointSec: null,
    ...overrides,
  };
}

export function createConfigForLayout(layout: FacilityLayout): ScenarioConfig {
  if (layout.id === 'artisan-bakery') return createBakeryConfig({ layout: cloneLayout(layout) });
  if (layout.id === 'repair-lab') return createRepairLabConfig({ layout: cloneLayout(layout) });
  return createBaseHolidayConfig({ layout: cloneLayout(layout) });
}

export function createNormalDayConfig(): ScenarioConfig {
  return createBaseHolidayConfig({
    name: 'Normal December Day (1.0×)',
    subtitle: '56 orders (1.0× load) before the 16:00 carrier cutoff',
    demandMultiplier: 1.0,
  });
}

export function createExtraPackerFork(base: ScenarioConfig = createBaseHolidayConfig()): ScenarioConfig {
  const next = cloneConfig(base);
  const target =
    next.layout.stations.find((s) => s.id === 'pack') ??
    next.layout.stations[Math.min(1, next.layout.stations.length - 1)];
  target.workers = Math.min(12, target.workers + 1);
  next.name = 'Shop A · +1 Extra Packer';
  next.subtitle = `${Math.round(next.baseOrders * next.demandMultiplier)} orders (${next.demandMultiplier.toFixed(1)}× load) before the 16:00 carrier cutoff`;
  return next;
}

export function createPrinterUpgradeFork(base: ScenarioConfig = createBaseHolidayConfig()): ScenarioConfig {
  const next = cloneConfig(base);
  const target =
    next.layout.stations.find((s) => s.id === 'label') ??
    next.layout.stations.find((s) => s.equipmentUnits < s.workers) ??
    next.layout.stations[Math.min(2, next.layout.stations.length - 1)];
  target.equipmentUnits = Math.min(12, target.equipmentUnits + 1);
  next.name = `Shop B · +1 ${target.label}`;
  if (target.id === 'label') next.name = 'Shop B · +1 Label Printer';
  next.subtitle = `${Math.round(next.baseOrders * next.demandMultiplier)} orders (${next.demandMultiplier.toFixed(1)}× load) before the 16:00 carrier cutoff`;
  return next;
}

export interface PresetPair {
  id: string;
  label: string;
  badge: string;
  description: string;
  shopA: ScenarioConfig;
  shopB: ScenarioConfig;
}

export function getPresetPairs(): PresetPair[] {
  const surgeBase = createBaseHolidayConfig();
  return [
    {
      id: 'packer-vs-printer',
      label: 'Extra Packer vs. Label Printer',
      badge: 'Classic Discovery',
      description:
        'Same 112 holiday orders. Adding a packer still misses 13 gifts; adding a 2nd thermal printer clears 112/112.',
      shopA: createExtraPackerFork(surgeBase),
      shopB: createPrinterUpgradeFork(surgeBase),
    },
    {
      id: 'baseline-vs-packer',
      label: '2× Surge Baseline vs. +1 Packer',
      badge: 'Why Staffing Fails',
      description: 'Pack clears out only to pile boxes even higher at the capped printer.',
      shopA: cloneConfig(surgeBase),
      shopB: createExtraPackerFork(surgeBase),
    },
    {
      id: 'normal-vs-surge',
      label: '1× Normal Day vs. 2× Holiday Surge',
      badge: 'Unmatched Load Demo',
      description:
        'Compare calm 1× load against 2× surge volume (explicitly labeled as unmatched workloads).',
      shopA: createNormalDayConfig(),
      shopB: cloneConfig(surgeBase),
    },
  ];
}
