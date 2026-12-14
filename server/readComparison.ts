import { EconomySchema } from '../src/domain/financeSettings';
import { z } from 'zod';
import { validateFacilityLayout } from '../src/domain/graphValidator';
import { createHolidayFulfilmentLayout } from '../src/domain/layouts';
import { ScenarioConfigSchema, StationNodeSchema } from '../src/domain/types';

const legacyStation = StationNodeSchema.pick({
  id: true,
  label: true,
  equipmentLabel: true,
  workers: true,
  equipmentUnits: true,
  serviceTimeSec: true,
});

const legacyShop = ScenarioConfigSchema.omit({
  layout: true,
  interventions: true,
  incidents: true,
  branchPointSec: true,
})
  .extend({
    layout: z.undefined(),
    stations: z.object({
      pick: legacyStation,
      pack: legacyStation,
      label: legacyStation,
      dispatch: legacyStation,
    }),
  })
  .transform(({ stations, ...shift }) => {
    const layout = createHolidayFulfilmentLayout();
    const byId = new Map(Object.entries(stations));
    layout.stations = layout.stations.map((station) => ({
      ...station,
      ...byId.get(station.id),
      id: station.id,
    }));
    return { ...shift, layout };
  })
  .pipe(ScenarioConfigSchema);

const savedShop = z
  .union([ScenarioConfigSchema, legacyShop])
  .refine((shop) => validateFacilityLayout(shop.layout).valid);

const comparison = z.object({
  id: z.string(),
  createdAt: z.string(),
  title: z.string(),
  selectedGiftId: z.string().nullable().default(null),
  economy: EconomySchema.optional(),
  shopA: savedShop,
  shopB: savedShop,
});

export function readComparison(payload: unknown) {
  try {
    return comparison.safeParse(typeof payload === 'string' ? JSON.parse(payload) : payload).data;
  } catch {
    return undefined;
  }
}
