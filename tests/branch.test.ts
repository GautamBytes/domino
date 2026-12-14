import { it, expect } from 'vitest';
import { createBaseHolidayConfig } from '../src/domain/presets';
import { buildRemedyOptions } from '../src/domain/disasters';
import { simulateShop, getSnapshotAt } from '../src/domain/engine';
import { branchAt } from '../src/domain/branch';
it('keeps an earlier intervention in both timelines on a second split', () => {
  const base = createBaseHolidayConfig();
  const first = buildRemedyOptions(base.layout, 'label', 600)[0];
  const second = buildRemedyOptions(base.layout, 'pack', 1500)[1];
  const previous = { ...base, interventions: [first] };
  const [a, b] = branchAt(previous, second);
  expect(a.interventions).toEqual([first]);
  expect(b.interventions).toEqual([first, second]);
  for (const t of [610, 1120, 1499]) {
    expect(getSnapshotAt(simulateShop(b), t)).toEqual(getSnapshotAt(simulateShop(previous), t));
  }
  const [rewound] = branchAt(b, buildRemedyOptions(base.layout, 'label', 300)[0]);
  expect(rewound.interventions).toEqual([]);
});
import { computeEffectiveCutoffSec } from '../src/domain/engine';
import { createDisasterIncident } from '../src/domain/disasters';
import { buildInterventionReveal } from '../src/domain/comparison';
import { createBakeryConfig, cloneConfig } from '../src/domain/presets';
it('a late dispatch alert cannot send a truck back in time', () => {
  const config = createBaseHolidayConfig();
  config.incidents = [createDisasterIncident('early_truck', config.layout, { startMin: 55 })];
  expect(computeEffectiveCutoffSec(config, 54 * 60)).toBe(3600);
  expect(computeEffectiveCutoffSec(config)).toBe(55 * 60);
});
it('describes the actual equipment in a bakery comparison', () => {
  const a = createBakeryConfig();
  const b = cloneConfig(a);
  b.layout.stations[1].equipmentUnits += 1;
  const r = buildInterventionReveal(simulateShop(a), simulateShop(b), 'printer');
  expect(r.body).toContain('Deck Ovens');
  expect(r.body).not.toMatch(/thermal printer|label worker|gifts/i);
});
import { validateFacilityLayout } from '../src/domain/graphValidator';
it('requires a usable route to dispatch without activating a backup intervention', () => {
  const { layout } = createBaseHolidayConfig();
  layout.edges.find((e) => e.from === 'pack' && !e.isBackupRoute)!.enabled = false;
  expect(validateFacilityLayout(layout).valid).toBe(false);
});
