import { expect, it } from 'vitest';
import { createBaseHolidayConfig, createPrinterUpgradeFork } from '../src/domain/presets';
import { simulateShop } from '../src/domain/engine';
import { buildRemedyOptions, createDisasterIncident } from '../src/domain/disasters';
import { branchAt } from '../src/domain/branch';
import { dispatchStory } from '../src/domain/story';
it('finds the real pair closest to missing the truck in the 15:18 rescue drill, even in reverse', () => {
  const c = createBaseHolidayConfig();
  c.incidents = [
    createDisasterIncident('equipment_failure', c.layout, {
      startMin: 14,
      durationMin: 12,
      targetStationId: 'label',
    }),
  ];
  const [a, b] = branchAt(c, buildRemedyOptions(c.layout, 'label', 1080)[0]).map(simulateShop);
  const story = dispatchStory(a, b)!;
  expect(story.delta).toBe(34);
  expect(story.late.order.id).toBe('GIFT-079');
  expect(story.late.order.itemName).toBe('Knit Mittens');
  expect(story.late.latenessSec).toBe(9);
  expect(story.early.loadedOnTruckSec).toBeCloseTo(2371.4);
  expect(dispatchStory(b, a)?.winner).toBe('A');
});
it('does not invent a rescue when timelines tie or orders differ', () => {
  const a = simulateShop(createBaseHolidayConfig());
  expect(dispatchStory(a, a)).toBeNull();
  expect(
    dispatchStory(a, simulateShop(createPrinterUpgradeFork(createBaseHolidayConfig({ baseOrders: 20 }))))
  ).toBeNull();
});
