import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  handleGetComparison,
  handleSaveComparison,
  handleScenarioAi,
  isNetlifyAiGatewayBaseUrl,
} from '../server/apiHandlers';
import {
  buildInterventionReveal,
  evaluateComparison,
  matchWorkloadFromSource,
} from '../src/domain/comparison';
import { buildRemedyOptions, createDisasterIncident } from '../src/domain/disasters';
import { getSnapshotAt, simulateShop } from '../src/domain/engine';
import { validateFacilityLayout } from '../src/domain/graphValidator';
import {
  createArtisanBakeryLayout,
  createHolidayFulfilmentLayout,
  createRepairLabLayout,
} from '../src/domain/layouts';
import { parseScenarioLocally, reconcileScenarioWithPrompt } from '../src/domain/nlParser';
import {
  cloneConfig,
  createBakeryConfig,
  createBaseHolidayConfig,
  createExtraPackerFork,
  createPrinterUpgradeFork,
  createRepairLabConfig,
} from '../src/domain/presets';
import { buildDecisionReportJson, buildDecisionReportMarkdown } from '../src/domain/report';
import type { FacilityLayout, ScenarioConfig } from '../src/domain/types';

function station(cfg: ScenarioConfig, id: string) {
  const s = cfg.layout.stations.find((st) => st.id === id);
  if (!s) throw new Error(`Station ${id} not found`);
  return s;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('V3 Core Preservation — Deterministic 99 vs 112 & Fair Comparison', () => {
  it('replays identical inputs bit-for-bit deterministically across runs and snapshots', () => {
    const cfg = createBaseHolidayConfig();
    const r1 = simulateShop(cfg);
    const r2 = simulateShop(cfg);
    expect(r1.summary).toEqual(r2.summary);
    expect(r1.parcels).toEqual(r2.parcels);
    expect(getSnapshotAt(r1, 1650)).toEqual(getSnapshotAt(r2, 1650));
  });

  it('preserves the genuine 99/112 (+1 Packer) vs 112/112 (+1 Printer) holiday discovery', () => {
    const base = createBaseHolidayConfig();
    const packer = createExtraPackerFork(base);
    const printer = createPrinterUpgradeFork(base);

    const resPacker = simulateShop(packer);
    const resPrinter = simulateShop(printer);

    expect(resPacker.summary.totalOrders).toBe(112);
    expect(resPacker.summary.shippedOnTime).toBe(99);
    expect(resPacker.summary.missedCutoff).toBe(13);
    expect(resPacker.summary.bottleneckStation).toBe('label');

    expect(resPrinter.summary.totalOrders).toBe(112);
    expect(resPrinter.summary.shippedOnTime).toBe(112);
    expect(resPrinter.summary.missedCutoff).toBe(0);

    const verdict = evaluateComparison(resPacker, resPrinter);
    expect(verdict.kind).toBe('fair');
    if (verdict.kind === 'fair') {
      expect(verdict.winner).toBe('B');
      expect(verdict.missedDelta).toBe(13);
    }
  });

  it('blocks causal verdicts on 112 vs 40 mismatched workloads and restores fairness on match', () => {
    const shopA = createExtraPackerFork();
    const parsed40 = parseScenarioLocally('40 orders, 1 printer', createBaseHolidayConfig());
    const shopB = parsed40.config;

    const resA = simulateShop(shopA);
    const resB = simulateShop(shopB);
    expect(resA.summary.totalOrders).toBe(112);
    expect(resB.summary.totalOrders).toBe(40);

    const verdict = evaluateComparison(resA, resB);
    expect(verdict.kind).toBe('mismatched');
    if (verdict.kind === 'mismatched') {
      expect(verdict.reasons).toContain('orders');
      expect(verdict.headline).not.toContain('rescues');
    }

    const md = buildDecisionReportMarkdown({ resultA: resA, resultB: resB, selectedGiftId: null });
    expect(md).toContain('Unmatched Workloads');
    expect(md).not.toContain('rescues 13');

    const matchedB = matchWorkloadFromSource(shopA, shopB);
    const fairVerdict = evaluateComparison(resA, simulateShop(matchedB));
    expect(fairVerdict.kind).toBe('fair');
  });

  it('derives truthful 1-worker reveals (never claims an idle label worker when workers === 1)', () => {
    const oneWorkerBase = createBaseHolidayConfig();
    station(oneWorkerBase, 'label').workers = 1;
    station(oneWorkerBase, 'label').equipmentUnits = 1;

    const plusPacker = createExtraPackerFork(oneWorkerBase);
    const plusPrinter = createPrinterUpgradeFork(oneWorkerBase);

    const resBase = simulateShop(oneWorkerBase);
    const resPacker = simulateShop(plusPacker);
    const resPrinter = simulateShop(plusPrinter);

    const packerReveal = buildInterventionReveal(resBase, resPacker, 'packer');
    expect(packerReveal.body).toContain('0 idle label staff');
    expect(packerReveal.body).not.toContain('worker waits idle');

    const printerReveal = buildInterventionReveal(resBase, resPrinter, 'printer');
    expect(printerReveal.eyebrow).toContain('Zero Capacity Gain');
    expect(resPrinter.summary.missedCutoff).toBe(resBase.summary.missedCutoff);
  });

  it('parses every integer order count N from 6 to 560 exactly without rounding drift', () => {
    const base = createBaseHolidayConfig();
    for (let n = 6; n <= 560; n++) {
      const parsed = parseScenarioLocally(`${n} orders, 1 printer`, base);
      const total = Math.round(parsed.config.baseOrders * parsed.config.demandMultiplier);
      expect(total).toBe(n);
      expect(station(parsed.config, 'label').equipmentUnits).toBe(1);
    }
  });

  it('reconciles conflicting LLM order and printer counts deterministically', () => {
    const base = createBaseHolidayConfig();
    const conflicting = cloneConfig(base);
    conflicting.baseOrders = 40;
    conflicting.demandMultiplier = 0.5;
    station(conflicting, 'label').equipmentUnits = 2;

    const { config } = reconcileScenarioWithPrompt('40 orders, 1 printer', conflicting, base, []);
    expect(Math.round(config.baseOrders * config.demandMultiplier)).toBe(40);
    expect(station(config, 'label').equipmentUnits).toBe(1);
    expect(station(config, 'pack').workers).toBe(station(base, 'pack').workers);
  });
});

describe('V5 Feature 2 — Disaster Engine (All 6 Disruptions + Overlapping)', () => {
  it('simulates equipment_failure with real station downtime and increased wait', () => {
    const base = createPrinterUpgradeFork(); // Normally 112/112 on time
    const resClean = simulateShop(base);
    expect(resClean.summary.missedCutoff).toBe(0);

    const disrupted = cloneConfig(base);
    disrupted.incidents = [
      createDisasterIncident('equipment_failure', disrupted.layout, {
        startMin: 14,
        durationMin: 18,
        targetStationId: 'label',
        magnitude: 1,
      }),
    ];
    const resDisrupted = simulateShop(disrupted);
    expect(resDisrupted.summary.avgTotalWaitSec).toBeGreaterThan(resClean.summary.avgTotalWaitSec);
    expect(resDisrupted.summary.incidentImpacts).toHaveLength(1);
    expect(resDisrupted.summary.incidentImpacts[0].affectedOrderCount).toBeGreaterThan(0);
    expect(resDisrupted.summary.incidentImpacts[0].downtimeSec).toBe(18 * 60);
  });

  it('simulates snowstorm_delay with visible snowing state and slower throughput', () => {
    const base = createPrinterUpgradeFork();
    const resClean = simulateShop(base);

    const snow = cloneConfig(base);
    snow.incidents = [
      createDisasterIncident('snowstorm_delay', snow.layout, {
        startMin: 10,
        durationMin: 25,
        magnitude: 1.65,
      }),
    ];
    const resSnow = simulateShop(snow);
    expect(resSnow.summary.avgTotalWaitSec).toBeGreaterThan(resClean.summary.avgTotalWaitSec);
    const snapDuring = getSnapshotAt(resSnow, 20 * 60);
    expect(snapDuring.snowing).toBe(true);
    expect(resSnow.summary.incidentImpacts[0].affectedOrderCount).toBeGreaterThan(0);
  });

  it('simulates viral_surge 10x WITHOUT silently clamping to V3 560-order cap', () => {
    const base = createPrinterUpgradeFork();
    base.baseOrders = 100;
    base.demandMultiplier = 2.0; // 200 baseline orders
    const viral = cloneConfig(base);
    viral.incidents = [
      createDisasterIncident('viral_surge', viral.layout, {
        startMin: 15,
        durationMin: 12,
        magnitude: 10,
      }),
    ];
    const resViral = simulateShop(viral);
    expect(resViral.summary.viralOrders).toBeGreaterThan(360);
    expect(resViral.summary.totalOrders).toBeGreaterThan(560); // Proves no silent V3 560 cap!
    expect(resViral.summary.missedCutoff).toBeGreaterThan(100);
    expect(getSnapshotAt(resViral, 18 * 60).viralActive).toBe(true);
    expect(resViral.summary.incidentImpacts[0].extraViralOrders).toBe(resViral.summary.viralOrders);
  });

  it('simulates workforce_illness reducing active workers and growing station queue', () => {
    const base = createPrinterUpgradeFork();
    const resClean = simulateShop(base);

    const sick = cloneConfig(base);
    sick.incidents = [
      createDisasterIncident('workforce_illness', sick.layout, {
        startMin: 12,
        durationMin: 30,
        targetStationId: 'pack',
        magnitude: 1,
      }),
    ];
    const resSick = simulateShop(sick);
    expect(resSick.summary.perStation.pack.peakQueue).toBeGreaterThan(
      resClean.summary.perStation.pack.peakQueue
    );
    expect(resSick.summary.avgTotalWaitSec).toBeGreaterThan(resClean.summary.avgTotalWaitSec);
    expect(getSnapshotAt(resSick, 20 * 60).stations.pack.sickWorkers).toBe(1);
  });

  it('simulates early_truck advancing effective cutoff and stranding late orders', () => {
    const base = createPrinterUpgradeFork();
    const resClean = simulateShop(base);
    expect(resClean.summary.missedCutoff).toBe(0);

    const early = cloneConfig(base);
    early.incidents = [
      createDisasterIncident('early_truck', early.layout, {
        startMin: 20,
        durationMin: 15,
        magnitude: 15,
      }),
    ];
    const resEarly = simulateShop(early);
    expect(resEarly.summary.effectiveCutoffSec).toBe(base.cutoffMin * 60 - 15 * 60);
    expect(resEarly.summary.missedCutoff).toBeGreaterThanOrEqual(10);
  });

  it('simulates power_outage halting powered stations completely and tracking recovery', () => {
    const base = createPrinterUpgradeFork();
    const resClean = simulateShop(base);
    const blackout = cloneConfig(base);
    blackout.incidents = [
      createDisasterIncident('power_outage', blackout.layout, {
        startMin: 40,
        durationMin: 16,
      }),
    ];
    const resBlackout = simulateShop(blackout);
    const snapDark = getSnapshotAt(resBlackout, 46 * 60);
    expect(snapDark.powerOut).toBe(true);
    expect(snapDark.stations.label.powerOut).toBe(true);
    expect(snapDark.stations.label.effectiveServers).toBe(0);
    expect(resBlackout.summary.avgTotalWaitSec).toBeGreaterThan(resClean.summary.avgTotalWaitSec);
    expect(resBlackout.summary.missedCutoff).toBeGreaterThan(0);
    expect(resBlackout.summary.incidentImpacts[0].affectedOrderCount).toBeGreaterThan(0);
    expect(resBlackout.summary.incidentImpacts[0].recoveredAtSec).not.toBeNull();
  });

  it('supports overlapping disasters with compound causal impacts and report audit table', () => {
    const base = createPrinterUpgradeFork();
    const singleOutage = cloneConfig(base);
    singleOutage.incidents = [
      createDisasterIncident('power_outage', singleOutage.layout, {
        id: 'inc-outage',
        startMin: 15,
        durationMin: 8,
      }),
    ];
    const stacked = cloneConfig(singleOutage);
    stacked.incidents.push(
      createDisasterIncident('viral_surge', stacked.layout, {
        id: 'inc-viral',
        startMin: 17,
        durationMin: 8,
        magnitude: 10,
      }),
      createDisasterIncident('equipment_failure', stacked.layout, {
        id: 'inc-equip',
        startMin: 20,
        durationMin: 12,
        targetStationId: 'label',
        magnitude: 1,
      })
    );

    const resSingle = simulateShop(singleOutage);
    const resStacked = simulateShop(stacked);

    expect(resStacked.summary.incidentImpacts).toHaveLength(3);
    expect(resStacked.summary.missedCutoff).toBeGreaterThan(resSingle.summary.missedCutoff);
    expect(resStacked.summary.totalOrders).toBeGreaterThan(resSingle.summary.totalOrders);

    const reportMd = buildDecisionReportMarkdown({
      resultA: resStacked,
      resultB: resStacked,
      selectedGiftId: null,
    });
    expect(reportMd).toContain('Disaster & Incident Impact Audit');
    expect(reportMd).toContain('Temporary Power Outage');
    expect(reportMd).toContain('Viral 10× Demand Spike');
  });
});

describe('V5 Feature 3 — True Mid-Shift Rewind & Branching', () => {
  it('preserves bit-for-bit identical history before forkSec and diverges cleanly after forkSec', () => {
    const forkSec = 18 * 60; // 15:18
    const base = createBaseHolidayConfig();
    base.incidents = [
      createDisasterIncident('power_outage', base.layout, {
        startMin: 14,
        durationMin: 6,
      }),
    ];

    const branchA = cloneConfig(base);
    branchA.branchPointSec = forkSec;

    const remedies = buildRemedyOptions(base.layout, 'label', forkSec);
    const addPrinterRemedy = remedies.find((r) => r.kind === 'add_equipment');
    expect(addPrinterRemedy).toBeDefined();

    const branchB = cloneConfig(base);
    branchB.branchPointSec = forkSec;
    branchB.interventions = [addPrinterRemedy!];

    const resA = simulateShop(branchA);
    const resB = simulateShop(branchB);

    // Pre-fork snapshots MUST be strictly identical (identical queues, positions, workers, parcels)
    for (const t of [180, 540, 840, 1020]) {
      expect(getSnapshotAt(resA, t)).toEqual(getSnapshotAt(resB, t));
    }

    // Post-fork outcomes MUST diverge with measurable recovery
    expect(resB.summary.missedCutoff).toBeLessThan(resA.summary.missedCutoff);
    expect(resB.summary.avgTotalWaitSec).toBeLessThan(resA.summary.avgTotalWaitSec);

    const verdict = evaluateComparison(resA, resB);
    expect(verdict.kind).toBe('fair');
    if (verdict.kind === 'fair') {
      expect(verdict.branchPointSec).toBe(forkSec);
      expect(verdict.winner).toBe('B');
      expect(verdict.headline).toContain('Branched at 15:18');
    }
  });

  it('supports rerouting and cutoff-extension remedies cleanly from forkSec onward', () => {
    const forkSec = 15 * 60;
    const base = createBaseHolidayConfig();
    const branchA = cloneConfig(base);
    branchA.branchPointSec = forkSec;

    const remedies = buildRemedyOptions(base.layout, 'label', forkSec);
    const reroute = remedies.find((r) => r.kind === 'enable_reroute')!;
    const extendCutoff = remedies.find((r) => r.kind === 'extend_cutoff')!;

    const branchReroute = cloneConfig(base);
    branchReroute.branchPointSec = forkSec;
    branchReroute.interventions = [reroute];

    const branchExtend = cloneConfig(base);
    branchExtend.branchPointSec = forkSec;
    branchExtend.interventions = [extendCutoff];

    const resA = simulateShop(branchA);
    const resReroute = simulateShop(branchReroute);
    const resExtend = simulateShop(branchExtend);

    expect(getSnapshotAt(resA, 600)).toEqual(getSnapshotAt(resReroute, 600));
    expect(resReroute.summary.missedCutoff).toBeLessThan(resA.summary.missedCutoff);
    expect(resExtend.summary.effectiveCutoffSec).toBeGreaterThan(resA.summary.effectiveCutoffSec);
    expect(resExtend.summary.missedCutoff).toBe(0);
  });

  it('flags mismatched incident schedules as incomparable', () => {
    const a = createBaseHolidayConfig();
    const b = cloneConfig(a);
    b.incidents = [createDisasterIncident('snowstorm_delay', b.layout)];
    const verdict = evaluateComparison(simulateShop(a), simulateShop(b));
    expect(verdict.kind).toBe('mismatched');
    if (verdict.kind === 'mismatched') {
      expect(verdict.reasons).toContain('incidents');
    }
  });
});

describe('V5 Feature 4 — Dynamic AI Layouts & Strict Graph Validation', () => {
  it('validates all 3 builtin workflows + custom Coffee Roastery and routes across real branching/merging DAGs', () => {
    const holiday = createHolidayFulfilmentLayout();
    const bakery = createArtisanBakeryLayout();
    const repair = createRepairLabLayout();

    expect(validateFacilityLayout(holiday).valid).toBe(true);
    expect(validateFacilityLayout(bakery).valid).toBe(true);
    expect(validateFacilityLayout(repair).valid).toBe(true);

    // Bakery must actually branch across BOTH Deck Ovens and Cold Icing Bar, then merge into Pastry Boxing -> Morning Van Bay
    const resBakery = simulateShop(createBakeryConfig());
    const tookOven = resBakery.parcels.filter((p) => p.path.includes('oven')).length;
    const tookGlaze = resBakery.parcels.filter((p) => p.path.includes('glaze')).length;
    expect(tookOven).toBeGreaterThan(20);
    expect(tookGlaze).toBeGreaterThan(15);
    expect(
      resBakery.parcels.every((p) => p.path[0] === 'mix' && p.path[p.path.length - 1] === 'dispatch')
    ).toBe(true);

    // Repair Lab must branch across BOTH Quick Refurb and Micro-Solder Bay, then merge into QA -> Carrier Bay
    const resRepair = simulateShop(createRepairLabConfig());
    const tookRefurb = resRepair.parcels.filter((p) => p.path.includes('refurb')).length;
    const tookRepair = resRepair.parcels.filter((p) => p.path.includes('repair')).length;
    expect(tookRefurb).toBeGreaterThan(20);
    expect(tookRepair).toBeGreaterThan(20);
    expect(
      resRepair.parcels.every((p) => p.path[0] === 'intake' && p.path[p.path.length - 1] === 'ship')
    ).toBe(true);

    // Natural language offline parser builds custom Coffee Roastery DAG with distinct stations & 10x viral surge
    const roastery = parseScenarioLocally(
      'Small-batch coffee roastery with 80 orders and 10x viral surge',
      createBaseHolidayConfig()
    );
    expect(roastery.mode).toBe('local-layout-builder');
    expect(roastery.config.layout.id).toBe('coffee-roastery');
    expect(validateFacilityLayout(roastery.config.layout).valid).toBe(true);
    expect(Math.round(roastery.config.baseOrders * roastery.config.demandMultiplier)).toBe(80);
    expect(roastery.config.incidents.some((i) => i.kind === 'viral_surge')).toBe(true);
  });

  it('rejects cycles, unreachable nodes, dead-ends, and floor coordinate collisions', () => {
    const valid = createArtisanBakeryLayout();

    // 1. Cycle
    const cyclic: FacilityLayout = {
      ...valid,
      edges: [...valid.edges, { from: 'box', to: 'mix', weight: 1, isBackupRoute: false, enabled: true }],
    };
    const cycRes = validateFacilityLayout(cyclic);
    expect(cycRes.valid).toBe(false);
    if (!cycRes.valid) {
      expect(cycRes.errors.some((e) => e.code === 'cycle-detected')).toBe(true);
    }

    // 2. Unreachable station
    const unreachable: FacilityLayout = {
      ...valid,
      stations: [
        ...valid.stations,
        {
          id: 'orphan',
          label: 'Orphan Bench',
          archetype: 'bench',
          equipmentLabel: 'Bench',
          workers: 2,
          equipmentUnits: 2,
          serviceTimeSec: 30,
          gridX: 2.5,
          gridY: 6.5,
          powerRequired: true,
        },
      ],
    };
    const unrRes = validateFacilityLayout(unreachable);
    expect(unrRes.valid).toBe(false);
    if (!unrRes.valid) {
      expect(unrRes.errors.some((e) => e.code === 'unreachable-station')).toBe(true);
    }

    // 3. Dead-end station (reachable from entry, no path to exit)
    const deadEnd: FacilityLayout = {
      ...unreachable,
      edges: [
        ...valid.edges,
        { from: 'mix', to: 'orphan', weight: 0.2, isBackupRoute: false, enabled: true },
      ],
    };
    const deadRes = validateFacilityLayout(deadEnd);
    expect(deadRes.valid).toBe(false);
    if (!deadRes.valid) {
      expect(deadRes.errors.some((e) => e.code === 'dead-end-station')).toBe(true);
    }

    // 4. Spatial collision (two stations too close < 2.5 grid units)
    const colliding: FacilityLayout = {
      ...valid,
      stations: valid.stations.map((s) =>
        s.id === 'glaze'
          ? { ...s, gridX: valid.stations[1].gridX + 0.5, gridY: valid.stations[1].gridY + 0.5 }
          : s
      ),
    };
    const colRes = validateFacilityLayout(colliding);
    expect(colRes.valid).toBe(false);
    if (!colRes.valid) {
      expect(colRes.errors.some((e) => e.code === 'layout-collision')).toBe(true);
    }
  });
});

describe('V5 API Handlers, Privacy, Persistence & Strict Gateway Provider Identification', () => {
  it('strictly verifies Netlify AI Gateway base URLs and rejects lookalike/path-only URLs', () => {
    expect(isNetlifyAiGatewayBaseUrl('https://api.netlify.com/ai/openai/v1')).toBe(true);
    expect(
      isNetlifyAiGatewayBaseUrl('https://site-123.netlify.app/.netlify/ai/v1', {
        siteUrls: ['https://site-123.netlify.app'],
      })
    ).toBe(true);
    expect(isNetlifyAiGatewayBaseUrl('https://custom.example.org/v1')).toBe(false);
    expect(isNetlifyAiGatewayBaseUrl('https://custom.example.org/.netlify/ai/v1')).toBe(false);
    expect(isNetlifyAiGatewayBaseUrl('https://custom.example.org/.netlify/ai-gateway-other')).toBe(false);
    expect(isNetlifyAiGatewayBaseUrl('https://evil-netlify.com/.netlify/ai/v1')).toBe(false);
    expect(isNetlifyAiGatewayBaseUrl('http://api.netlify.com/ai/openai/v1')).toBe(false);
    expect(isNetlifyAiGatewayBaseUrl(undefined)).toBe(false);
  });

  it('enforces privacy (HTTP 400 public list block, opt-in) and persists full V5 branch + disaster records locally', async () => {
    const prevNetlify = process.env.NETLIFY;
    delete process.env.NETLIFY;

    try {
      // Public list MUST be blocked with 400
      const listRes = await handleGetComparison(null);
      expect(listRes.status).toBe(400);

      // Save without opt-in rejected
      const base = createBakeryConfig();
      base.incidents = [createDisasterIncident('snowstorm_delay', base.layout)];
      const forkSec = 15 * 60;
      const branchA = cloneConfig(base);
      branchA.branchPointSec = forkSec;
      const branchB = cloneConfig(base);
      branchB.branchPointSec = forkSec;
      branchB.interventions = [buildRemedyOptions(base.layout, 'oven', forkSec)[0]];

      const noOptIn = await handleSaveComparison({
        title: 'Bakery Test',
        shopA: branchA,
        shopB: branchB,
        publicShareOptIn: false,
      });
      expect(noOptIn.status).toBe(400);

      // Save with opt-in succeeds and returns opaque 128-bit ID
      const saved = await handleSaveComparison({
        title: 'Bakery Branch Test',
        shopA: branchA,
        shopB: branchB,
        publicShareOptIn: true,
      });
      expect(saved.status).toBe(201);
      if ('error' in saved.body) throw new Error(saved.body.error);
      const id = saved.body.record.id;
      expect(id).toMatch(/^dm-[A-Za-z0-9_-]{16,32}$/);

      // Reload by ID preserves layout, incidents, interventions, and branchPointSec
      const loaded = await handleGetComparison(id);
      expect(loaded.status).toBe(200);
      if ('error' in loaded.body) throw new Error(loaded.body.error);
      const rec = loaded.body.record;
      expect(rec.branchPointSec).toBe(forkSec);
      expect(rec.shopA.layout.id).toBe('artisan-bakery');
      expect(rec.shopA.incidents).toHaveLength(1);
      expect(rec.shopB.interventions).toHaveLength(1);

      // JSON report includes V5 metadata
      const jsonText = buildDecisionReportJson({
        resultA: simulateShop(rec.shopA),
        resultB: simulateShop(rec.shopB),
        selectedGiftId: null,
      });
      const parsedJson = JSON.parse(jsonText);
      expect(parsedJson.generator).toBe('DOMINO V5 Operations Flight Simulator');
      expect(parsedJson.branchPointSec).toBe(forkSec);
    } finally {
      if (prevNetlify !== undefined) process.env.NETLIFY = prevNetlify;
    }
  });

  it('returns HTTP 503 on cloud runtime when Netlify Database is unconfigured (no local fallback in prod)', async () => {
    const prevNetlify = process.env.NETLIFY;
    process.env.NETLIFY = 'true';
    try {
      const res = await handleGetComparison('dm-abcdefghijklmnop123456');
      expect(res.status).toBe(503);
    } finally {
      if (prevNetlify === undefined) delete process.env.NETLIFY;
      else process.env.NETLIFY = prevNetlify;
    }
  });

  it('tests Gateway adapter with fixtures (valid custom layout + invalid graph rejection fallback)', async () => {
    const base = createBaseHolidayConfig();
    const bakery = createBakeryConfig();
    const prevKey = process.env.OPENAI_API_KEY;
    const prevBase = process.env.OPENAI_BASE_URL;
    const prevNetlify = process.env.NETLIFY;

    try {
      // Fixture 1: Verified Gateway returns valid Bakery JSON with conflicting 20 orders -> reconciled to 40
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          json: async () => ({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    config: {
                      ...bakery,
                      baseOrders: 40,
                      demandMultiplier: 0.5,
                    },
                    extractedNotes: ['Switched to Artisan Bakery workflow'],
                  }),
                },
              },
            ],
          }),
        })
      );

      process.env.OPENAI_API_KEY = 'test-fixture-key';
      process.env.OPENAI_BASE_URL = 'https://api.netlify.com/ai/openai/v1';
      process.env.NETLIFY = 'true';

      const gwRes = await handleScenarioAi({
        prompt: 'Artisan bakery with 40 orders',
        baseConfig: base,
      });
      expect(gwRes.status).toBe(200);
      if ('error' in gwRes.body) throw new Error(gwRes.body.error);
      expect(gwRes.body.mode).toBe('netlify-ai-gateway');
      expect(gwRes.body.config.layout.id).toBe('artisan-bakery');
      expect(Math.round(gwRes.body.config.baseOrders * gwRes.body.config.demandMultiplier)).toBe(40);

      // Fixture 2: Custom non-Gateway URL inside NETLIFY=true is NOT misclassified as netlify-ai-gateway
      process.env.OPENAI_BASE_URL = 'https://custom.example.org/.netlify/ai/v1';
      const customRes = await handleScenarioAi({
        prompt: 'Artisan bakery with 40 orders',
        baseConfig: base,
      });
      expect(customRes.status).toBe(200);
      if ('error' in customRes.body) throw new Error(customRes.body.error);
      expect(customRes.body.mode).toBe('custom-provider-api');

      // Fixture 3: Gateway returns an INVALID cyclic graph -> safely falls back to local-layout-builder
      process.env.OPENAI_BASE_URL = 'https://api.netlify.com/ai/openai/v1';
      const cyclicBakery = cloneConfig(bakery);
      cyclicBakery.layout.edges.push({
        from: 'box',
        to: 'mix',
        weight: 1,
        isBackupRoute: false,
        enabled: true,
      });
      vi.stubGlobal(
        'fetch',
        vi.fn().mockResolvedValue({
          ok: true,
          json: async () => ({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    config: cyclicBakery,
                    extractedNotes: ['Injected invalid cycle'],
                  }),
                },
              },
            ],
          }),
        })
      );
      const badGraphRes = await handleScenarioAi({
        prompt: 'Artisan bakery with 60 orders',
        baseConfig: base,
      });
      expect(badGraphRes.status).toBe(200);
      if ('error' in badGraphRes.body) throw new Error(badGraphRes.body.error);
      expect(badGraphRes.body.mode).toBe('local-layout-builder');
      expect(badGraphRes.body.fallbackReason).toBe('invalid-response');
    } finally {
      if (prevKey === undefined) delete process.env.OPENAI_API_KEY;
      else process.env.OPENAI_API_KEY = prevKey;
      if (prevBase === undefined) delete process.env.OPENAI_BASE_URL;
      else process.env.OPENAI_BASE_URL = prevBase;
      if (prevNetlify === undefined) delete process.env.NETLIFY;
      else process.env.NETLIFY = prevNetlify;
    }
  });
});
