import { expect, it, vi } from 'vitest';
import { handleGetComparison, handleScenarioAi, handleSaveComparison } from '../server/apiHandlers';
import {
  createExtraPackerFork,
  createPrinterUpgradeFork,
  createRepairLabConfig,
} from '../src/domain/presets';
import { parseScenarioLocally } from '../src/domain/nlParser';
import { simulateFacility } from '../src/domain/engine';
import { validateFacilityLayout } from '../src/domain/graphValidator';
import type { ScenarioConfig } from '../src/domain/types';

const sql = vi.hoisted(() => vi.fn());
vi.mock('@netlify/database', () => ({
  getDatabase: () => ({ sql }),
  MissingDatabaseConnectionError: class extends Error {},
}));

function legacyShop({ layout, incidents, interventions, branchPointSec, ...fields }: ScenarioConfig) {
  const stations = Object.fromEntries(
    layout.stations.map(({ id, label, equipmentLabel, workers, equipmentUnits, serviceTimeSec }) => [
      id,
      { id, label, equipmentLabel, workers, equipmentUnits, serviceTimeSec },
    ])
  );
  return { ...fields, stations };
}
const id = 'dm-testLink0123456789';
const meta = { id, title: 'Saved shift', createdAt: '2026-12-14T00:00:00Z', selectedGiftId: 'GIFT-101' };

it('opens unmodified V3 shared payloads and recomputes both outcomes', async () => {
  const record = {
    ...meta,
    shopA: legacyShop(createExtraPackerFork()),
    shopB: legacyShop(createPrinterUpgradeFork()),
  };
  sql.mockResolvedValueOnce([{ payload: JSON.stringify(record) }]);
  const result = await handleGetComparison(id);
  expect(result.status).toBe(200);
  expect(result.body).toMatchObject({
    record: {
      ...meta,
      shopA: { layout: { id: 'holiday-fulfilment' }, incidents: [] },
      summaryA: { shippedOnTime: 99 },
      summaryB: { shippedOnTime: 112 },
    },
  });
});

it('keeps V5 layouts intact and rejects invalid payloads without internal details', async () => {
  const config = createRepairLabConfig();
  sql.mockResolvedValueOnce([{ payload: { ...meta, shopA: config, shopB: config } }]);
  expect((await handleGetComparison(id)).body).toMatchObject({ record: { shopA: config } });
  sql.mockResolvedValueOnce([{ payload: { ...meta, shopA: {}, shopB: config } }]);
  expect((await handleGetComparison(id)).status).toBe(422);
});

it('builds a named offline chain and passes real orders through each station', () => {
  const { config } = parseScenarioLocally('Laundry: Receive > Wash > Sort > Dispatch, 47 orders');
  expect(config.layout.name).toBe('Laundry');
  expect(config.layout.stations.map((s) => s.label)).toEqual(['Receive', 'Wash', 'Sort', 'Dispatch']);
  expect(validateFacilityLayout(config.layout).valid).toBe(true);
  const run = simulateFacility(config);
  expect(run.parcels).toHaveLength(47);
  expect(Object.keys(run.parcels[0].visits)).toEqual(config.layout.stations.map((s) => s.id));
});

it('preserves custom station capacities and rejects chains over eight steps', async () => {
  const { config } = parseScenarioLocally(
    'Book bindery: Receive → Print → Pack → Dispatch, 4 printers, 5 packers'
  );
  expect(config.layout.stations[1].equipmentUnits).toBe(4);
  expect(config.layout.stations[2].workers).toBe(5);
  const res = await handleScenarioAi({ prompt: 'A > B > C > D > E > F > G > H > I' });
  expect(res.status).toBe(400);
});

it('prevents preview calls to configured providers and storage', async () => {
  const fetchStub = vi.fn();
  vi.stubEnv('OPENAI_API_KEY', 'test');
  vi.stubGlobal('fetch', fetchStub);
  try {
    const result = await handleScenarioAi({ prompt: '40 orders, 1 printer' }, 'local-only');
    expect(result.body).toMatchObject({ mode: 'local-layout-builder' });
    expect(fetchStub).not.toHaveBeenCalled();
    sql.mockClear();
    await handleGetComparison(id, 'local-only');
    expect(sql).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});

it('rejects very large shifts before replay, storage, or preview', async () => {
  const shift = createExtraPackerFork();
  shift.baseOrders = 160;
  shift.demandMultiplier = 3.5;
  shift.arrivalWindowMin = 15;
  shift.incidents = [
    { id: 'surge', label: 'Surge', kind: 'viral_surge', startMin: 5, durationMin: 120, magnitude: 10 },
  ];
  const record = { ...meta, shopA: shift, shopB: shift };
  sql.mockClear();
  expect((await handleSaveComparison({ ...record, publicShareOptIn: true })).status).toBe(400);
  expect(sql).not.toHaveBeenCalled();
  sql.mockResolvedValueOnce([{ payload: record }]);
  expect((await handleGetComparison(id)).status).toBe(400);
  expect((await handleScenarioAi({ prompt: '560 orders', baseConfig: shift }, 'local-only')).status).toBe(
    400
  );
});

it('produces valid unique floor geometry for two through eight stations', () => {
  for (let count = 2; count <= 8; count++) {
    const prompt = Array.from({ length: count }, (_, i) => 'Bench ' + (i + 1)).join(' > ');
    const { config } = parseScenarioLocally(prompt);
    expect(config.layout.stations).toHaveLength(count);
    expect(validateFacilityLayout(config.layout).valid).toBe(true);
    expect(simulateFacility(config).parcels[0].path).toHaveLength(count);
  }
});
