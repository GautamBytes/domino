import { afterEach, expect, it, vi } from 'vitest';
import { handleScenarioAi } from '../server/apiHandlers';
import { createBaseHolidayConfig, createBakeryConfig } from '../src/domain/presets';
import advise from '../netlify/functions/advise.mts';
import { simulateFacility } from '../src/domain/engine';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function gateway(response: unknown) {
  vi.stubEnv('NETLIFY', 'true');
  vi.stubEnv('OPENAI_API_KEY', 'fixture');
  vi.stubEnv('OPENAI_BASE_URL', 'https://api.netlify.com/ai/openai/v1');
  const fetchMock = vi
    .fn()
    .mockResolvedValue(Response.json({ choices: [{ message: { content: JSON.stringify(response) } }] }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

it('preserves identifiers and unrelated settings when the model substitutes another graph', async () => {
  const base = createBaseHolidayConfig({ cutoffMin: 52 });
  base.layout.stations[1].workers = 5;
  gateway({ config: createBakeryConfig(), extractedNotes: ['Wrong shop'] });
  const r = await handleScenarioAi({ prompt: '40 orders, 1 printer', baseConfig: base });
  if ('error' in r.body) throw Error(r.body.error);
  expect(r.body.config.layout).toEqual(base.layout);
  expect(r.body.config.cutoffMin).toBe(52);
  expect(r.body.config.baseOrders * r.body.config.demandMultiplier).toBe(40);
  expect(r.body.mode).toBe('netlify-ai-gateway');
});
it('accepts a compact Gateway plan and leaves the arithmetic to the simulator', async () => {
  gateway({
    name: 'Pottery',
    item: 'vase',
    products: ['Tall ceramic'],
    steps: [
      { label: 'Throw', type: 'bench', staff: 2, units: 2, seconds: 30 },
      { label: 'Kiln', type: 'oven', staff: 1, units: 1, seconds: 80 },
      { label: 'Collect', type: 'dock', staff: 1, units: 1, seconds: 18 },
    ],
  });
  const r = await handleScenarioAi({ prompt: 'Pottery studio with 40 orders' });
  if ('error' in r.body) throw Error(r.body.error);
  expect(r.body.mode).toBe('netlify-ai-gateway');
  expect(r.body.config.layout.name).toBe('Pottery');
  expect(simulateFacility(r.body.config).summary.totalOrders).toBe(40);
});
it('runs advisor on the verified gateway rather than an unrelated custom endpoint', async () => {
  const f = gateway({
    goal: 'onTime',
    noHire: false,
    noEquipment: false,
    keepCutoff: false,
    diagnosis: false,
  });
  vi.stubEnv('NETLIFY_AI_GATEWAY_URL', 'https://api.netlify.com/ai/openai/v1');
  vi.stubEnv('NETLIFY_AI_GATEWAY_KEY', 'injected');
  vi.stubEnv('OPENAI_BASE_URL', 'https://example.org');
  const result = await advise(
    new Request('https://example.net/api/advise', {
      method: 'POST',
      body: JSON.stringify({ question: 'Ship more without hiring' }),
    })
  );
  expect(result.status).toBe(200);
  expect(f.mock.calls[0][0]).toBe('https://api.netlify.com/ai/openai/v1/chat/completions');
  expect((await result.json()).query.noHire).toBe(true);
});

it('allows scoped edits but prevents invented graph, timing and quantity changes', async () => {
  const base = createBaseHolidayConfig({ cutoffMin: 54 });
  const f = gateway({
    changes: [
      { id: 'pack', staff: 11, seconds: 8, units: 2 },
      { id: 'label', units: 7 },
    ],
    orders: 20,
    multiplier: 0.5,
    cutoffMinutes: 85,
  });
  const r = await handleScenarioAi({ prompt: '40 orders, 1 printer', baseConfig: base });
  expect(r.body).toMatchObject({
    mode: 'netlify-ai-gateway',
    routedHost: 'api.netlify.com',
    config: { layout: base.layout, baseOrders: 40, demandMultiplier: 1, cutoffMin: 54 },
  });
  expect(f.mock.calls[0][1].redirect).toBe('error');
});

it('uses AI suggested processing times for qualitative custom edits', async () => {
  gateway({ changes: [{ id: 'pack', seconds: 88 }] });
  const result = await handleScenarioAi({ prompt: 'Make the gift pack bench slower' });
  if ('error' in result.body) throw Error(result.body.error);
  expect(result.body.mode).toBe('netlify-ai-gateway');
  expect(result.body.config.layout.stations[1].serviceTimeSec).toBe(88);
});

it('keeps unsupported responses local and visibly reports gateway failure', async () => {
  gateway({ changes: 'not a list' });
  const result = await handleScenarioAi({ prompt: '40 orders, 1 printer' });
  expect(result.body).toMatchObject({
    mode: 'local-layout-builder',
    fallbackReason: 'invalid-response',
    config: { baseOrders: 40 },
  });
});

it('keeps generated identifiers stable on parallel paths and rejects forged route metadata', async () => {
  const step = { type: 'bench', staff: 2, units: 2, seconds: 32, id: 'dispatch', gridX: 1, gridY: 1 };
  const blueprint = {
    name: 'Sculpture studio',
    products: ['Vase'],
    item: 'ceramic',
    steps: [
      { ...step, label: 'Shape' },
      { ...step, label: 'Glaze' },
      { ...step, label: 'Paint', parallel: true },
      { ...step, label: 'Dispatch', type: 'dock' },
    ],
  };
  gateway(blueprint);
  const r = await handleScenarioAi({ prompt: 'I run a sculpture studio with 40 orders' });
  if ('error' in r.body) throw Error(r.body.error);
  const layout = r.body.config.layout;
  expect(layout.stations.map((st) => st.id)).toEqual(['s0', 's1', 's2', 's3']);
  expect(new Set(simulateFacility(r.body.config).parcels.map((p) => p.path.join()))).toEqual(
    new Set(['s0,s1,s3', 's0,s2,s3'])
  );
  gateway(blueprint);
  const again = await handleScenarioAi({ prompt: 'I run a sculpture studio with 40 orders' });
  expect(again.body).toMatchObject({ config: { layout } });
});
it('constrains Gateway edits to real station IDs and nulls for unrequested fields', async () => {
  const f = gateway({
    orders: 150,
    multiplier: null,
    cutoffMinutes: null,
    changes: [{ id: 'oven', staff: null, units: 2, seconds: null }],
  });
  const r = await handleScenarioAi({
    prompt: 'Pizza shop with three chefs, two ovens, six delivery riders and 150 daily orders.',
  });
  expect(r.body).toMatchObject({
    mode: 'netlify-ai-gateway',
    config: { baseOrders: 150, demandMultiplier: 1 },
  });
  const format = JSON.parse(f.mock.calls[0][1].body).response_format;
  expect(format.type).toBe('json_schema');
  expect(format.json_schema.strict).toBe(true);
  expect(format.json_schema.schema.properties.changes.items.properties.id.enum).toEqual([
    'dough',
    'prep',
    'oven',
    'pack',
    'dispatch',
  ]);
});
