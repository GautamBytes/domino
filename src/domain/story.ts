import { evaluateComparison } from './comparison';
import type { SimulationResult, ParcelTrace } from './types';

export interface DispatchStory {
  winner: 'A' | 'B';
  delta: number;
  late: ParcelTrace;
  early: ParcelTrace;
}

export function dispatchStory(a: SimulationResult, b: SimulationResult): DispatchStory | null {
  const verdict = evaluateComparison(a, b);
  if (verdict.kind !== 'fair' || !verdict.missedDelta) return null;
  const winner = verdict.missedDelta > 0 ? 'B' : 'A';
  const [better, worse] = winner === 'B' ? [b, a] : [a, b];
  const shipped = new Map(better.parcels.filter((p) => !p.missedCutoff).map((p) => [p.order.id, p]));
  let closest: DispatchStory | null = null;
  for (const late of worse.parcels) {
    if (!late.missedCutoff || (closest && closest.late.latenessSec <= late.latenessSec)) continue;
    const early = shipped.get(late.order.id);
    if (early) closest = { winner, delta: Math.abs(verdict.missedDelta), late, early };
  }
  return closest;
}
