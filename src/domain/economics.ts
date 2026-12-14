import { branchAt } from './branch';
import { buildRemedyOptions } from './disasters';
import {
  computeEffectiveCutoffSec,
  getEffectiveStationAtTime,
  MAX_TOTAL_PARCELS_WITH_VIRAL,
  projectedOrderCount,
  simulateFacility,
} from './engine';
import type { Economy } from './financeSettings';
import type { ScenarioConfig, SimulationResult, TimedIntervention } from './types';

export { DEFAULT_ECONOMY, EconomySchema, type Economy } from './financeSettings';

const formats = new Map<Economy['currency'], Intl.NumberFormat>();
export function money(value: number, currency: Economy['currency'] = 'INR') {
  if (!formats.has(currency)) {
    formats.set(
      currency,
      new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
        style: 'currency',
        currency,
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      })
    );
  }
  return formats.get(currency)!.format(value);
}

const cents = (n: number) => Math.round(n * 100) / 100;
type Shift = Pick<SimulationResult, 'config' | 'summary'>;

export function calculateEconomics({ config, summary }: Shift, economy: Economy) {
  const regularEnd = summary.baseCutoffSec;
  const end = Math.max(regularEnd, summary.effectiveCutoffSec, summary.lastParcelLoadedSec);
  const regularHours = regularEnd / 3600;
  const overtimeHours = (end - regularEnd) / 3600;
  const crew = config.layout.stations.reduce((sum, st) => sum + st.workers, 0);
  const units = config.layout.stations.reduce((sum, st) => sum + st.equipmentUnits, 0);
  let personHours = crew * regularHours;
  let personOvertime = crew * overtimeHours;
  let unitHours = (units * end) / 3600;
  for (const action of config.interventions) {
    const start = Math.min(action.effectiveSec, end);
    if (action.kind === 'add_staff') {
      personHours += (action.delta * Math.max(0, regularEnd - start)) / 3600;
      personOvertime += (action.delta * (end - Math.max(start, regularEnd))) / 3600;
    }
    if (action.kind === 'add_equipment') unitHours += (action.delta * (end - start)) / 3600;
  }

  const revenue = cents(summary.shippedOnTime * economy.revenuePerOrder);
  const lostSales = cents(summary.missedCutoff * economy.revenuePerOrder);
  const labor = cents(personHours * economy.hourlyWage);
  const equipment = cents(unitHours * economy.equipmentPerHour);
  const overtime = cents(personOvertime * economy.overtimePerHour);
  const penalties = cents(summary.missedCutoff * economy.latePenalty);
  const operatingCosts = cents(labor + equipment + overtime);
  const costs = cents(operatingCosts + penalties);
  const profit = cents(revenue - costs);
  return {
    profit,
    revenue,
    lostSales,
    costs,
    labor,
    equipment,
    overtime,
    penalties,
    operatingCosts,
    regularHours,
    overtimeHours,
  };
}

export type AdvisorGoal = 'profit' | 'fastest' | 'onTime' | 'cheapest';
export interface AdvisorQuery {
  goal: AdvisorGoal;
  budget: number | null;
  noHire: boolean;
  noEquipment: boolean;
  keepCutoff: boolean;
  multiplier: number | null;
}

export function parseAdvisorQuestion(question: string): AdvisorQuery {
  const text = question.trim().toLowerCase().replaceAll(',', '');
  const amount = text.match(
    /(?:₹|\$|£|€|rs\.?\s*|inr\s*|usd\s*|eur\s*|gbp\s*|\b(?:budget(?: of)?|under|spend|below|up to|less than|at most)\s+)(\d+(?:\.\d+)?)\s*(k\b)?/
  );
  const multiple = text.match(/\b(\d+(?:\.\d+)?)\s*[x×]/);
  return {
    goal: /cheapest|least expensive|lowest cost|minimum cost/.test(text)
      ? 'cheapest'
      : /profit|margin|earn/.test(text)
        ? 'profit'
        : /quick|fast|speed|wait|cycle|delay/.test(text)
          ? 'fastest'
          : /dispatch|on[ -]?time|miss|late|deliver|cutoff|save|rescue/.test(text)
            ? 'onTime'
            : 'profit',
    budget: /no (?:extra )?(?:spend|cost|budget)|free fix|zero budget/.test(text)
      ? 0
      : amount
        ? cents(Number(amount[1]) * (amount[2] ? 1000 : 1))
        : null,
    noHire:
      /\b(?:no|without|avoid|don.t|can.t|cannot|zero)\b.{0,26}\b(?:hires?|hiring|staff|workers?|people|headcount|employees?|labou?r|recruit\w*)\b/.test(
        text
      ),
    noEquipment:
      /\b(?:without|no|avoid|cannot|don.t)\b.{0,22}\b(?:equipment|machinery|machines?|hardware|printers?|capital)\b/.test(
        text
      ),
    keepCutoff:
      /\b(?:keep|fixed|same|without|do not|no|cannot|don.t)\b.{0,22}\b(?:truck|cutoff|deadline|extension|extending|delay|overtime)\b/.test(
        text
      ),
    multiplier: multiple ? Number(multiple[1]) : /double/.test(text) ? 2 : /triple/.test(text) ? 3 : null,
  };
}

interface Plan extends Shift {
  remedy: TimedIntervention | null;
}

export function testPlans(source: ScenarioConfig, atSec: number, multiplier: number | null): Plan[] {
  if (multiplier !== null && (multiplier < 0.5 || multiplier > 10)) {
    throw new Error('Choose a shift load between 0.5× and 10×.');
  }
  const moment = Math.min(14400, Math.max(0, Math.floor(atSec)));
  const base = {
    ...source,
    demandMultiplier: multiplier ?? source.demandMultiplier,
    branchPointSec: moment,
    interventions: source.interventions.filter((i) => i.effectiveSec < moment),
  };
  if (projectedOrderCount(base) > MAX_TOTAL_PARCELS_WITH_VIRAL) {
    throw new Error('Reduce demand or remove a spike to stay within 25,000 orders.');
  }
  const summary = simulateFacility(base).summary;
  const plans: Plan[] = [{ config: base, summary, remedy: null }];
  if (base.interventions.length >= 12 || moment >= computeEffectiveCutoffSec(base)) return plans;
  const candidates = new Map<string, TimedIntervention>();
  const stations = [...base.layout.stations].sort(
    (a, b) => summary.perStation[b.id].avgWaitSec - summary.perStation[a.id].avgWaitSec
  );
  // Bound repeated simulations on the largest shifts to the worst queue and system-wide actions.
  for (const station of summary.totalOrders > 3000 ? stations.slice(0, 1) : stations) {
    for (const action of buildRemedyOptions(base.layout, station.id, moment)) {
      if (action.sourceStationId) {
        const donor = stations.find((s) => s.id === action.sourceStationId);
        if (
          !donor ||
          getEffectiveStationAtTime(donor, moment, base.incidents, base.interventions).workers <= 1
        )
          continue;
      }
      if (action.kind === 'enable_reroute' && base.interventions.some((i) => i.kind === 'enable_reroute'))
        continue;
      candidates.set(action.id, { ...action, label: action.label.replace('Pack Benche ', 'Pack Bench ') });
    }
  }
  for (const remedy of candidates.values()) {
    const [, config] = branchAt(base, remedy);
    plans.push({ config, summary: simulateFacility(config).summary, remedy });
  }
  return plans;
}

export function rankPlans(plans: Plan[], economy: Economy, query: AdvisorQuery) {
  const baseline = calculateEconomics(plans[0], economy);
  return plans
    .map((plan) => {
      const totals = calculateEconomics(plan, economy);
      const { remedy, summary } = plan;
      const from = remedy?.effectiveSec ?? 0;
      const regular = Math.max(0, summary.baseCutoffSec - from) / 3600;
      const extra =
        Math.max(
          0,
          Math.max(summary.effectiveCutoffSec, summary.lastParcelLoadedSec) -
            Math.max(from, summary.baseCutoffSec)
        ) / 3600;
      const addedUnits =
        remedy?.kind === 'add_equipment' ? remedy.delta * (regular + extra) * economy.equipmentPerHour : 0;
      const addedWages =
        remedy?.kind === 'add_staff'
          ? remedy.delta * (regular * economy.hourlyWage + extra * economy.overtimePerHour)
          : 0;
      const extraSpend = cents(
        Math.max(addedUnits + addedWages, totals.operatingCosts - baseline.operatingCosts)
      );
      return { ...plan, totals, extraSpend, profitChange: cents(totals.profit - baseline.profit) };
    })
    .filter(
      (row) =>
        !(query.noHire && row.remedy?.kind === 'add_staff') &&
        !(query.noEquipment && row.remedy?.kind === 'add_equipment') &&
        !(query.keepCutoff && row.remedy?.kind === 'extend_cutoff') &&
        (query.budget === null || row.extraSpend <= query.budget)
    )
    .sort((a, b) => {
      const speed = a.summary.avgCycleSec - b.summary.avgCycleSec;
      const profit = b.totals.profit - a.totals.profit;
      const onTime = b.summary.shippedOnTime - a.summary.shippedOnTime;
      const goal =
        query.goal === 'cheapest'
          ? onTime || a.totals.operatingCosts - b.totals.operatingCosts
          : query.goal === 'profit'
            ? profit
            : query.goal === 'fastest'
              ? speed
              : onTime;
      return goal || profit || onTime || speed || Number(!!a.remedy) - Number(!!b.remedy);
    });
}
