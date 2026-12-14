import { formatDuration, formatSimClock } from './engine';
import type { ScenarioConfig, SimulationResult } from './types';

export type MismatchReason =
  | 'layout'
  | 'orders'
  | 'demandMultiplier'
  | 'seed'
  | 'arrivalWindow'
  | 'startClock'
  | 'cutoff'
  | 'incidents'
  | 'arrivals';

export interface ShopBadgeInfo {
  text: string;
  tone: 'crimson' | 'pine' | 'amber' | 'slate';
}

export interface FairComparisonVerdict {
  kind: 'fair';
  winner: 'A' | 'B' | 'tie';
  tieNote: string | null;
  totalOrders: number;
  seed: number;
  cutoffClock: string;
  branchPointSec: number | null;
  missedDelta: number;
  waitDeltaSec: number;
  headline: string;
  recommendation: string;
  shopABadge: ShopBadgeInfo;
  shopBBadge: ShopBadgeInfo;
}

export interface MismatchedComparisonVerdict {
  kind: 'mismatched';
  reasons: MismatchReason[];
  reasonLabels: string[];
  assumptionsA: string;
  assumptionsB: string;
  headline: string;
  recommendation: string;
  shopABadge: ShopBadgeInfo;
  shopBBadge: ShopBadgeInfo;
}

export type ComparisonVerdict = FairComparisonVerdict | MismatchedComparisonVerdict;

const REASON_TEXT: Record<MismatchReason, string> = {
  layout: 'different facility workflows',
  orders: 'different order counts',
  demandMultiplier: 'different demand multipliers',
  seed: 'different arrival seeds',
  arrivalWindow: 'different arrival windows',
  startClock: 'different shift start times',
  cutoff: 'different base cutoffs',
  incidents: 'different disaster schedules',
  arrivals: 'different arrival timestamps',
};

export function formatDemandMultiplier(mult: number): string {
  const rounded2 = Math.round(mult * 100) / 100;
  if (Math.abs(mult - rounded2) < 1e-4) {
    const oneDec = Math.round(mult * 10) / 10;
    if (Math.abs(mult - oneDec) < 1e-4) {
      return oneDec.toFixed(1);
    }
    return rounded2.toFixed(2);
  }
  return mult.toFixed(3).replace(/0+$/, '');
}

export function describeShiftAssumptions(result: SimulationResult): string {
  const { config, summary } = result;
  const startClock = formatSimClock(config.startClockMin, 0).slice(0, 5);
  const cutoffClock = formatSimClock(config.startClockMin, summary.effectiveCutoffSec).slice(0, 5);
  const incNote =
    config.incidents.length > 0
      ? `, ${config.incidents.length} incident${config.incidents.length === 1 ? '' : 's'}`
      : '';
  return `${config.layout.name}: ${summary.totalOrders} orders (${formatDemandMultiplier(config.demandMultiplier)}× over ${config.arrivalWindowMin}m${incNote}), shift ${startClock} to ${cutoffClock} cutoff, seed #${config.seed}`;
}

export function deriveDynamicShopName(slot: 'A' | 'B', config: ScenarioConfig): string {
  const stations = config.layout.stations;
  const totalOrders = Math.round(config.baseOrders * config.demandMultiplier);

  if (
    config.branchPointSec !== null &&
    config.branchPointSec !== undefined &&
    config.interventions.length > 0
  ) {
    const branchClock = formatSimClock(config.startClockMin, config.branchPointSec).slice(0, 5);
    const shortIv = config.interventions[config.interventions.length - 1].label.replace(/\s*\([^)]*\)$/, '');
    return `Branch ${slot} (${branchClock}) · ${shortIv}`;
  }

  if (config.layout.id === 'holiday-fulfilment' && stations.length === 4) {
    const pick = stations.find((s) => s.id === 'pick');
    const pack = stations.find((s) => s.id === 'pack');
    const label = stations.find((s) => s.id === 'label');
    const dispatch = stations.find((s) => s.id === 'dispatch');
    if (pick && pack && label && dispatch) {
      const isDefaultRates =
        config.baseOrders === 56 &&
        pick.serviceTimeSec === 34 &&
        pack.serviceTimeSec === 44 &&
        label.serviceTimeSec === 34 &&
        dispatch.serviceTimeSec === 22 &&
        pick.workers === 3 &&
        dispatch.workers === 2 &&
        pick.equipmentUnits === 6 &&
        pack.equipmentUnits === 6 &&
        dispatch.equipmentUnits === 4;

      if (isDefaultRates && pack.workers === 2 && label.workers === 2 && label.equipmentUnits === 1) {
        return `Shop ${slot} · Baseline Layout`;
      }
      if (isDefaultRates && pack.workers === 3 && label.workers === 2 && label.equipmentUnits === 1) {
        return `Shop ${slot} · +1 Extra Packer`;
      }
      if (isDefaultRates && pack.workers === 2 && label.workers === 2 && label.equipmentUnits === 2) {
        return `Shop ${slot} · +1 Label Printer`;
      }
      const orderPrefix = config.baseOrders !== 56 ? `${totalOrders} Orders · ` : '';
      return `Shop ${slot} · ${orderPrefix}${pack.workers} Pack / ${label.equipmentUnits} ${
        label.equipmentUnits === 1 ? 'Printer' : 'Printers'
      }`;
    }
  }

  return `Branch ${slot} · ${config.layout.name} (${totalOrders})`;
}

export function deriveSafeConfigSummaryName(config: ScenarioConfig): string {
  const totalOrders = Math.round(config.baseOrders * config.demandMultiplier);
  if (config.layout.id === 'holiday-fulfilment') {
    const pack = config.layout.stations.find((s) => s.id === 'pack');
    const label = config.layout.stations.find((s) => s.id === 'label');
    if (pack && label) {
      return `${totalOrders} Orders · ${pack.workers} Pack · ${label.equipmentUnits} ${
        label.equipmentUnits === 1 ? 'Printer' : 'Printers'
      }`;
    }
  }
  return `${config.layout.name} · ${totalOrders} Orders`;
}

export function matchWorkloadFromSource(source: ScenarioConfig, target: ScenarioConfig): ScenarioConfig {
  const sameLayout = sameWorkflow(source, target);
  return {
    ...target,
    seed: source.seed,
    baseOrders: source.baseOrders,
    demandMultiplier: source.demandMultiplier,
    arrivalWindowMin: source.arrivalWindowMin,
    startClockMin: source.startClockMin,
    cutoffMin: source.cutoffMin,
    incidents: source.incidents.map((i) => ({ ...i })),
    layout: sameLayout
      ? {
          ...target.layout,
          stations: target.layout.stations.map((s) => ({ ...s })),
          edges: target.layout.edges.map((e) => ({ ...e })),
        }
      : {
          ...source.layout,
          stations: source.layout.stations.map((s) => ({ ...s })),
          edges: source.layout.edges.map((e) => ({ ...e })),
        },
    interventions: sameLayout ? target.interventions.map((iv) => ({ ...iv })) : [],
    branchPointSec: null,
  };
}

function serializeIncidents(cfg: ScenarioConfig): string {
  return JSON.stringify(
    cfg.incidents
      .map((i) => ({
        kind: i.kind,
        startMin: i.startMin,
        durationMin: i.durationMin,
        targetStationId: i.targetStationId ?? null,
        magnitude: i.magnitude,
      }))
      .sort((a, b) => a.startMin - b.startMin || a.kind.localeCompare(b.kind))
  );
}

function sameWorkflow(a: ScenarioConfig, b: ScenarioConfig) {
  const fingerprint = ({ layout: l }: ScenarioConfig) =>
    JSON.stringify([
      l.id,
      l.theme,
      l.itemNoun,
      l.catalog,
      l.entryStationId,
      l.exitStationId,
      l.stations.map((s) => [s.id, s.archetype, s.label]),
      l.edges.map((e) => [e.from, e.to, e.weight, e.enabled, e.isBackupRoute]),
    ]);
  return fingerprint(a) === fingerprint(b);
}

export function detectWorkloadMismatches(
  resultA: SimulationResult,
  resultB: SimulationResult
): MismatchReason[] {
  const cA = resultA.config;
  const cB = resultB.config;
  const reasons: MismatchReason[] = [];

  if (!sameWorkflow(cA, cB)) {
    reasons.push('layout');
  }
  if (resultA.parcels.length !== resultB.parcels.length) {
    reasons.push('orders');
  }
  if (Math.abs(cA.demandMultiplier - cB.demandMultiplier) > 1e-6) {
    reasons.push('demandMultiplier');
  }
  if (cA.seed !== cB.seed) {
    reasons.push('seed');
  }
  if (cA.arrivalWindowMin !== cB.arrivalWindowMin) {
    reasons.push('arrivalWindow');
  }
  if (cA.startClockMin !== cB.startClockMin) {
    reasons.push('startClock');
  }
  if (cA.cutoffMin !== cB.cutoffMin) {
    reasons.push('cutoff');
  }
  if (serializeIncidents(cA) !== serializeIncidents(cB)) {
    reasons.push('incidents');
  }

  if (reasons.length === 0) {
    for (let i = 0; i < resultA.parcels.length; i++) {
      const oA = resultA.parcels[i].order;
      const oB = resultB.parcels[i].order;
      if (oA.id !== oB.id || oA.arrivalSec !== oB.arrivalSec || oA.complexityFactor !== oB.complexityFactor) {
        reasons.push('arrivals');
        break;
      }
    }
  }

  return reasons;
}

function standaloneBadge(result: SimulationResult): ShopBadgeInfo {
  const s = result.summary;
  if (s.missedCutoff === 0) {
    return { text: `${s.shippedOnTime}/${s.totalOrders} On Time`, tone: 'pine' };
  }
  return {
    text: `${s.shippedOnTime}/${s.totalOrders} On Time · ${s.missedCutoff} Late`,
    tone: 'crimson',
  };
}

export function evaluateComparison(resultA: SimulationResult, resultB: SimulationResult): ComparisonVerdict {
  const reasons = detectWorkloadMismatches(resultA, resultB);

  if (reasons.length > 0) {
    const reasonLabels = reasons.map((r) => REASON_TEXT[r]);
    const assumptionsA = describeShiftAssumptions(resultA);
    const assumptionsB = describeShiftAssumptions(resultB);

    return {
      kind: 'mismatched',
      reasons,
      reasonLabels,
      assumptionsA,
      assumptionsB,
      headline: `Different workloads (${reasonLabels.join(', ')}). Branch A runs ${resultA.summary.totalOrders} orders (${resultA.summary.missedCutoff} late); Branch B runs ${resultB.summary.totalOrders} orders (${resultB.summary.missedCutoff} late). No winner or rescued-order delta can be inferred until arrival and incident inputs match.`,
      recommendation:
        'No causal recommendation: the two branches ran incomparable workloads. Match arrival inputs to run a fair head-to-head race.',
      shopABadge: standaloneBadge(resultA),
      shopBBadge: standaloneBadge(resultB),
    };
  }

  const sA = resultA.summary;
  const sB = resultB.summary;
  const bA = sA.perStation[sA.bottleneckStation];
  const bB = sB.perStation[sB.bottleneckStation];
  const cutoffClock = formatSimClock(resultA.config.startClockMin, sA.effectiveCutoffSec).slice(0, 5);
  const missedDelta = sA.missedCutoff - sB.missedCutoff;
  const waitDeltaSec = Math.round((sA.avgTotalWaitSec - sB.avgTotalWaitSec) * 10) / 10;
  const branchPointSec = resultB.config.branchPointSec ?? resultA.config.branchPointSec ?? null;
  const branchPrefix =
    branchPointSec !== null
      ? `Branched at ${formatSimClock(resultA.config.startClockMin, branchPointSec).slice(0, 5)} on identical ${sA.totalOrders} arrivals`
      : `Matched ${sA.totalOrders} arrivals (seed #${resultA.config.seed}, ${cutoffClock} cutoff)`;

  let winner: 'A' | 'B' | 'tie' = 'tie';
  let tieNote: string | null = null;

  if (missedDelta > 0) {
    winner = 'B';
  } else if (missedDelta < 0) {
    winner = 'A';
  } else if (Math.abs(waitDeltaSec) >= 1) {
    winner = 'tie';
    tieNote =
      waitDeltaSec > 0
        ? `Tied on cutoff (${sA.missedCutoff} late each); ${resultB.config.name} lowers average wait by ${formatDuration(waitDeltaSec)}.`
        : `Tied on cutoff (${sA.missedCutoff} late each); ${resultA.config.name} lowers average wait by ${formatDuration(Math.abs(waitDeltaSec))}.`;
  } else {
    winner = 'tie';
    tieNote = `Exact tie (${sA.shippedOnTime}/${sA.totalOrders} on time, ${formatDuration(sA.avgTotalWaitSec)} avg wait).`;
  }

  let headline: string;
  let recommendation: string;
  let shopABadge: ShopBadgeInfo;
  let shopBBadge: ShopBadgeInfo;

  const noun = resultA.config.layout.itemNoun;
  const plural = (n: number) => (n === 1 ? noun : `${noun}${noun.endsWith('x') ? 'es' : 's'}`);

  if (winner === 'B') {
    headline = `${branchPrefix}: ${resultA.config.name} misses ${sA.missedCutoff} ${plural(sA.missedCutoff)} (${bA.label} peak Q${bA.peakQueue}${bA.hardwareCapped ? `, capped at ${bA.equipmentUnits}` : ''}). ${resultB.config.name} rescues ${missedDelta} ${plural(missedDelta)} (${sB.shippedOnTime}/${sB.totalOrders} on time) with average wait changing from ${formatDuration(sA.avgTotalWaitSec)} to ${formatDuration(sB.avgTotalWaitSec)}.`;
    recommendation = `${resultB.config.name} (${sB.shippedOnTime}/${sB.totalOrders} on time, ${missedDelta} more ${plural(missedDelta)} shipped before cutoff)`;
    shopABadge = { text: `${sA.missedCutoff} Missed Cutoff`, tone: 'crimson' };
    shopBBadge =
      sB.missedCutoff === 0
        ? { text: '0 Late · Winner', tone: 'pine' }
        : { text: `${missedDelta} Fewer Late · Winner`, tone: 'amber' };
  } else if (winner === 'A') {
    const saved = Math.abs(missedDelta);
    headline = `${branchPrefix}: ${resultA.config.name} outperforms ${resultB.config.name} by ${saved} on-time ${plural(saved)} (${sA.missedCutoff} vs ${sB.missedCutoff} late). ${bB.label} is the active constraint in Branch B.`;
    recommendation = `${resultA.config.name} (${sA.shippedOnTime}/${sA.totalOrders} on time, ${saved} more ${plural(saved)} shipped before cutoff)`;
    shopABadge =
      sA.missedCutoff === 0
        ? { text: '0 Late · Winner', tone: 'pine' }
        : { text: `${saved} Fewer Late · Winner`, tone: 'amber' };
    shopBBadge = { text: `${sB.missedCutoff} Missed Cutoff`, tone: 'crimson' };
  } else {
    headline = `${branchPrefix}: ${tieNote}`;
    recommendation = `Tied on shipping cutoff (${sA.shippedOnTime}/${sA.totalOrders} on time). ${
      Math.abs(waitDeltaSec) >= 1
        ? waitDeltaSec > 0
          ? `${resultB.config.name} has lower average queue wait (${formatDuration(sB.avgTotalWaitSec)} vs ${formatDuration(sA.avgTotalWaitSec)}).`
          : `${resultA.config.name} has lower average queue wait (${formatDuration(sA.avgTotalWaitSec)} vs ${formatDuration(sB.avgTotalWaitSec)}).`
        : 'Both configurations produce the same queue wait.'
    }`;
    const tieTone = sA.missedCutoff === 0 ? 'pine' : 'amber';
    shopABadge = {
      text: sA.missedCutoff === 0 ? 'Tied · 0 Late' : `Tied · ${sA.missedCutoff} Late`,
      tone: tieTone,
    };
    shopBBadge = {
      text: sB.missedCutoff === 0 ? 'Tied · 0 Late' : `Tied · ${sB.missedCutoff} Late`,
      tone: tieTone,
    };
  }

  return {
    kind: 'fair',
    winner,
    tieNote,
    totalOrders: sA.totalOrders,
    seed: resultA.config.seed,
    cutoffClock,
    branchPointSec,
    missedDelta,
    waitDeltaSec,
    headline,
    recommendation,
    shopABadge,
    shopBBadge,
  };
}

export interface InterventionReveal {
  eyebrow: string;
  body: string;
  tone: 'crimson' | 'pine' | 'amber';
  ctaLabel: string | null;
  ctaAction: 'race-packer-vs-printer' | null;
}

export function buildInterventionReveal(
  resultA: SimulationResult,
  resultB: SimulationResult,
  choice: 'packer' | 'printer'
): InterventionReveal {
  const sA = resultA.summary;
  const sB = resultB.summary;
  const cutoffClock = formatSimClock(resultA.config.startClockMin, sA.effectiveCutoffSec).slice(0, 5);
  const lateSaved = sA.missedCutoff - sB.missedCutoff;
  const waitSaved = Math.round((sA.avgTotalWaitSec - sB.avgTotalWaitSec) * 10) / 10;

  const changed = resultB.config.layout.stations.find((st) => {
    const before = resultA.config.layout.stations.find((a) => a.id === st.id);
    return before && (before.workers !== st.workers || before.equipmentUnits !== st.equipmentUnits);
  });
  const bottleneck = sB.perStation[sB.bottleneckStation];
  const basic = { ctaLabel: null, ctaAction: null, tone: 'amber' } as const;
  if (!changed)
    return {
      ...basic,
      eyebrow: 'No capacity change',
      body: 'The station is already at its limit. Choose a different change.',
    };
  const before = sA.perStation[changed.id],
    after = sB.perStation[changed.id];
  const holiday = resultA.config.layout.id === 'holiday-fulfilment';
  const missed = sB.missedCutoff;
  if (holiday && choice === 'packer' && missed > 0 && bottleneck.stationId === 'label') {
    const spare = Math.max(0, bottleneck.workers - bottleneck.equipmentUnits);
    const detail =
      spare > 0
        ? `${bottleneck.workers} workers share ${bottleneck.equipmentUnits} printer${bottleneck.equipmentUnits === 1 ? '' : 's'}.`
        : 'With 0 idle label staff, an extra printer alone cannot increase capacity.';
    return {
      eyebrow: `Why Adding a Packer Still Misses the ${cutoffClock} Truck`,
      body: `Average packing wait went from ${formatDuration(before.avgWaitSec)} to ${formatDuration(after.avgWaitSec)}. But ${missed} of ${sB.totalOrders} gifts still missed dispatch. The label queue peaked at ${bottleneck.peakQueue}. ${detail}`,
      tone: 'crimson',
      ctaLabel: spare ? 'Race +1 Packer vs +1 Printer' : null,
      ctaAction: spare ? 'race-packer-vs-printer' : null,
    };
  }
  const capacity = after.effectiveServers - before.effectiveServers;
  const saved =
    lateSaved === 0
      ? 'No change in late orders.'
      : `${Math.abs(lateSaved)} ${lateSaved > 0 ? 'fewer' : 'more'} late orders.`;
  const wait =
    Math.abs(waitSaved) < 1
      ? 'Average wait stayed within one second.'
      : `Average wait ${waitSaved > 0 ? 'fell' : 'rose'} by ${formatDuration(Math.abs(waitSaved))}.`;
  const alt = holiday && choice === 'printer' && capacity > 0;
  return {
    eyebrow: capacity === 0 ? changed.label + ' · Zero Capacity Gain' : changed.label + ' · ' + saved,
    body: `${changed.label} now has ${changed.workers} staff and ${changed.equipmentUnits} equipment units. ${sB.shippedOnTime}/${sB.totalOrders} orders leave on time. ${wait} The next constraint to check is ${bottleneck.label}.`,
    tone: lateSaved > 0 ? 'pine' : lateSaved < 0 ? 'crimson' : 'amber',
    ctaLabel: alt ? 'Compare with an extra packer' : null,
    ctaAction: alt ? 'race-packer-vs-printer' : null,
  };
}
