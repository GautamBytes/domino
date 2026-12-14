import { afterEach, describe, expect, it, vi } from 'vitest';
import advise from '../netlify/functions/advise.mts';
import {
  calculateEconomics,
  DEFAULT_ECONOMY,
  EconomySchema,
  money,
  parseAdvisorQuestion,
  rankPlans,
  testPlans,
} from '../src/domain/economics';
import { createBaseHolidayConfig } from '../src/domain/presets';
import { simulateFacility } from '../src/domain/engine';

describe('Shift economics and advisor', () => {
  it('charges paid hours and clearance overtime, without deducting lost sales twice', () => {
    const base = createBaseHolidayConfig();
    const result = simulateFacility(base);
    const e = calculateEconomics(result, DEFAULT_ECONOMY);
    expect(e.revenue).toBe(99 * 450);
    expect(e.lostSales).toBe(13 * 450);
    expect(e.labor).toBe(9 * 180);
    expect(e.overtimeHours).toBeCloseTo((result.summary.lastParcelLoadedSec - 3600) / 3600);
    expect(e.overtime).toBeCloseTo(e.overtimeHours * 9 * 270, 2);
    expect(e.penalties).toBe(13 * 75);
    expect(e.profit).toBeCloseTo(e.revenue - e.labor - e.overtime - e.equipment - e.penalties, 2);
    expect(money(e.revenue)).toBe('₹44,550');
    expect(EconomySchema.safeParse({ ...DEFAULT_ECONOMY, latePenalty: -4 }).success).toBe(false);
  });

  it('prorates incremental units at the fork, and respects a cash limit before overtime savings', () => {
    const plans = testPlans(createBaseHolidayConfig(), 1800, null);
    const q = parseAdvisorQuestion('How can I improve profit without hiring for ₹5,000?');
    expect(q).toEqual({
      budget: 5000,
      goal: 'profit',
      noHire: true,
      noEquipment: false,
      keepCutoff: false,
      multiplier: null,
    });
    const ranked = rankPlans(plans, DEFAULT_ECONOMY, q);
    expect(ranked.every((plan) => plan.remedy?.kind !== 'add_staff' && plan.extraSpend <= 5000)).toBe(true);
    expect(ranked[0].profitChange).toBeGreaterThan(0);
    expect(ranked.every((r, i) => !i || ranked[i - 1].totals.profit >= r.totals.profit)).toBe(true);
    const printer = ranked.find(
      (p) => p.remedy?.kind === 'add_equipment' && p.remedy.targetStationId === 'label'
    )!;
    expect(printer.extraSpend).toBe(42.5);
    expect(printer.summary.shippedOnTime).toBe(112);
    const low = rankPlans(plans, DEFAULT_ECONOMY, { ...q, budget: 0 });
    expect(low.every((p) => p.extraSpend === 0 && p.remedy?.kind !== 'add_equipment')).toBe(true);
  });

  it('uses the same surge and intervention time for each tested alternative and ranks fastest by cycle time', () => {
    const base = createBaseHolidayConfig({ demandMultiplier: 1 });
    const q = parseAdvisorQuestion('Cheapest way to handle double demand?');
    expect(q.goal).toBe('cheapest');
    expect(q.multiplier).toBe(2);
    const plans = testPlans(base, 700, q.multiplier);
    expect(plans.every((p) => p.summary.totalOrders === 112 && p.config.branchPointSec === 700)).toBe(true);
    expect(base.demandMultiplier).toBe(1);
    expect(base.interventions).toEqual([]);
    const fastest = rankPlans(plans, DEFAULT_ECONOMY, parseAdvisorQuestion('Fastest plan'));
    expect(fastest[0].summary.avgCycleSec).toBe(Math.min(...plans.map((p) => p.summary.avgCycleSec)));
    expect(testPlans(base, 3600, 10)).toHaveLength(1);
    expect(() => testPlans(base, 100, 12)).toThrow(/10×/);
  });
});

describe('Advisor cloud evidence', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  const baseline = { profit: 100, onTime: 1, cycle: 20, wait: 10, costs: 20 };
  const req = () =>
    new Request('http://localhost/api/advise', {
      method: 'POST',
      body: JSON.stringify({
        action: 'add_equipment',
        goal: 'profit',
        baseline,
        selected: { ...baseline, onTime: 2 },
        rawPrompt: 'private',
      }),
    });

  it('is offline by default and never calls a custom endpoint', async () => {
    vi.stubEnv('NETLIFY', 'true');
    vi.stubEnv('OPENAI_API_KEY', 'fixture');
    vi.stubEnv('OPENAI_BASE_URL', 'https://example.org/.netlify/ai');
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    expect((await advise(req())).status).toBe(503);
    expect(f).not.toHaveBeenCalled();
  });

  it('uses typed AI constraints but retains explicit local numbers and only races eligible options', async () => {
    vi.stubEnv('NETLIFY', 'true');
    vi.stubEnv('OPENAI_API_KEY', 'fixture');
    vi.stubEnv('OPENAI_BASE_URL', 'https://api.netlify.com/ai/openai/v1');
    const intent = { goal: 'cheapest', noHire: false, noEquipment: true, keepCutoff: true, diagnosis: false };
    const f = vi
      .fn()
      .mockResolvedValue(Response.json({ choices: [{ message: { content: JSON.stringify(intent) } }] }));
    vi.stubGlobal('fetch', f);
    const res = await advise(
      new Request('http://localhost/api/advise', {
        method: 'POST',
        body: JSON.stringify({
          question:
            'The carrier refuses to stay. Can I avoid buying gear and handle 2x demand without hiring for ₹500?',
        }),
      })
    );
    const { query } = await res.json();
    expect(query).toEqual({
      goal: 'cheapest',
      noHire: true,
      noEquipment: true,
      keepCutoff: true,
      multiplier: 2,
      budget: 500,
    });
    const options = rankPlans(
      testPlans(createBaseHolidayConfig(), 600, query.multiplier),
      DEFAULT_ECONOMY,
      query
    );
    expect(options.length).toBeGreaterThan(1);
    for (const option of options)
      expect([undefined, 'reassign_staff', 'enable_reroute']).toContain(option.remedy?.kind);
  });

  it('accepts only evidence keys from the provider, strips prompts and rejects invented numbers', async () => {
    vi.stubEnv('NETLIFY', 'true');
    vi.stubEnv('OPENAI_API_KEY', 'fixture');
    vi.stubEnv('OPENAI_BASE_URL', 'https://api.netlify.com/ai/openai/v1');
    const completion = (order: unknown[]) =>
      Response.json({ choices: [{ message: { content: JSON.stringify({ order }) } }] });
    const f = vi
      .fn()
      .mockResolvedValueOnce(completion(['profit', 'cycle']))
      .mockResolvedValueOnce(completion(['profit', 1000]));
    vi.stubGlobal('fetch', f);
    expect(await (await advise(req())).json()).toEqual({
      mode: 'netlify-ai-gateway',
      order: ['profit', 'cycle'],
    });
    expect(f.mock.calls[0][1].body).not.toContain('private');
    expect((await advise(req())).status).toBe(503);
  });
});
