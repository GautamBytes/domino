import type { ScenarioConfig, TimedIntervention } from './types';
import { cloneConfig } from './presets';
import { formatSimClock } from './engine';
import { deriveDynamicShopName } from './comparison';

export function branchAt(
  source: ScenarioConfig,
  remedy: TimedIntervention
): [ScenarioConfig, ScenarioConfig] {
  const a = cloneConfig(source);
  a.branchPointSec = remedy.effectiveSec;
  a.interventions = a.interventions.filter((i) => i.effectiveSec < remedy.effectiveSec);
  const clock = formatSimClock(a.startClockMin, remedy.effectiveSec).slice(0, 5);
  a.name = 'Branch A · ' + clock + ' · ' + (a.interventions.length ? 'Continue plan' : 'No intervention');
  const b = cloneConfig(a);
  b.interventions.push(remedy);
  b.name = deriveDynamicShopName('B', b).slice(0, 80);
  return [a, b];
}
