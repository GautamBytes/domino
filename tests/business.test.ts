import { expect, it, describe } from 'vitest';
import { handleScenarioAi } from '../server/apiHandlers';
import { validateFacilityLayout } from '../src/domain/graphValidator';
import { simulateFacility } from '../src/domain/engine';
import { parseScenarioLocally, reconcileScenarioWithPrompt } from '../src/domain/nlParser';
import { createBaseHolidayConfig } from '../src/domain/presets';

function workflow(prompt: string) {
  const { config } = parseScenarioLocally(prompt);
  expect(validateFacilityLayout(config.layout).valid).toBe(true);
  const run = simulateFacility(config);
  return {
    layout: config.layout,
    total: run.summary.totalOrders,
    staff: config.layout.stations.reduce((n, s) => n + s.workers, 0),
    step: (id: string) => config.layout.stations.find((st) => st.id === id),
    config,
  };
}

describe('Business descriptions', () => {
  it('models pizzas with real chef, oven and delivery limits', () => {
    const run = workflow(
      'I run a pizza shop with three chefs, two ovens, six delivery riders and 150 daily orders.'
    );
    expect(run.layout.id).toBe('pizza-shop');
    expect(run.total).toBe(150);
    expect(run.step('prep')?.workers).toBe(3);
    expect(run.step('oven')?.equipmentUnits).toBe(2);
    expect(run.step('dispatch')?.workers).toBe(6);
  });
  it('tracks florists and a van', () => {
    const run = workflow('flower shop with 80 orders two florists and a van');
    expect(run.total).toBe(80);
    expect(run.layout.id).toBe('flower-shop');
    expect(run.step('arrange')?.workers).toBe(2);
    expect(run.step('dispatch')?.equipmentUnits).toBe(1);
  });
  it('tracks mechanics and benches', () => {
    const run = workflow('bicycle repair 3 mechanics 2 benches 60 orders');
    expect(run.total).toBe(60);
    expect(run.layout.id).toBe('bike-repair');
    expect(run.step('repair')).toMatchObject({ workers: 3, equipmentUnits: 2 });
  });
  it('distinguishes daily demand from multiplied demand and allocates staff exactly', () => {
    const run = workflow(
      'I run a small ecommerce business with five employees, two packing stations and one delivery vehicle. We receive 200 orders daily. What happens if demand triples during Christmas?'
    );
    expect(run.total).toBe(600);
    expect(run.layout.id).toBe('ecommerce');
    expect(run.staff).toBe(5);
    expect(run.step('pack')?.equipmentUnits).toBe(2);
    expect(run.step('dispatch')?.equipmentUnits).toBe(1);
    expect(run.config).toMatchObject({ baseOrders: 200, demandMultiplier: 3 });
    const candidate = { ...run.config, baseOrders: 37, demandMultiplier: 0.7 };
    const result = reconcileScenarioWithPrompt(
      '200 daily orders, demand triples',
      candidate,
      createBaseHolidayConfig(),
      []
    );
    expect(result.config).toMatchObject({ baseOrders: 200, demandMultiplier: 3 });
  });
  it('builds a route from an ordered list of natural language actions', () => {
    const run = workflow(
      'I run a candle studio. We melt wax, then pour candles, then cool, then pack and ship. 70 orders.'
    );
    expect(run.layout.name).toMatch(/candle studio/i);
    expect(run.layout.stations.map((x) => x.label.toLowerCase())).toEqual([
      'melt wax',
      'pour candles',
      'cool',
      'pack',
      'ship',
    ]);
    expect(run.total).toBe(70);
  });
  it('does not silently clamp oversized scenarios', async () => {
    const result = await handleScenarioAi({ prompt: 'pizza shop with 36 ovens, 100 pizzas' }, 'local-only');
    expect(result.status).toBe(400);
  });
});

it('executes two active lanes and merges them before dispatch', () => {
  const r = workflow('Custom studio: Receive > Print | Engrave > Inspect > Dispatch, 75 orders');
  expect(r.total).toBe(75);
  expect(r.layout.stations.length).toBe(5);
  const paths = new Set(simulateFacility(r.config).parcels.map((p) => p.path.join('/')));
  expect(paths.size).toBe(2);
});

it('rejects unsupported businesses without guessed settings', async () => {
  const result = await handleScenarioAi({ prompt: 'I run a wedding planning agency' }, 'local-only');
  expect(result.status).toBe(400);
  expect(result.body).toHaveProperty('error');
});

it('interprets written hundreds and arbitrary named machines', () => {
  const run = workflow(
    'I run a candle shop with four employees, three pouring stations and two hundred orders per day. Demand triples.'
  );
  expect(run.total).toBe(600);
  expect(run.staff).toBe(4);
  expect(run.layout.stations[1]).toMatchObject({ equipmentUnits: 3, label: 'Pouring' });
});
