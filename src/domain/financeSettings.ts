import { z } from 'zod';

const rate = z.number().finite().min(0).max(1_000_000);
export const EconomySchema = z.object({
  currency: z.enum(['INR', 'USD', 'EUR', 'GBP']).default('INR'),
  revenuePerOrder: rate,
  hourlyWage: rate,
  equipmentPerHour: rate,
  overtimePerHour: rate,
  latePenalty: rate,
});
export type Economy = z.infer<typeof EconomySchema>;
export const DEFAULT_ECONOMY: Economy = {
  currency: 'INR',
  revenuePerOrder: 450,
  hourlyWage: 180,
  equipmentPerHour: 85,
  overtimePerHour: 270,
  latePenalty: 75,
};
