import { useDevice } from '../lib/device';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Sparkles,
  ArrowRight,
  Check,
  ChevronDown,
  Compass,
  GitFork,
  Lightbulb,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  DEFAULT_ECONOMY,
  money,
  parseAdvisorQuestion,
  rankPlans,
  testPlans,
  type Economy,
  type AdvisorGoal,
} from '../domain/economics';
import { formatDuration, formatSimClock } from '../domain/engine';
import type { ScenarioConfig } from '../domain/types';
import './advisor.css';

interface Props {
  base: ScenarioConfig;
  atSec: number;
  economy: Economy;
  onEconomy: (v: Economy) => void;
  onRun: (a: ScenarioConfig, b: ScenarioConfig) => void;
  onClose: () => void;
}

const goals: Record<AdvisorGoal, string> = {
  profit: 'Highest profit',
  fastest: 'Shortest cycle',
  onTime: 'Most on time',
  cheapest: 'Cheapest delivery',
};
const fields = [
  ['revenuePerOrder', 'Sale / order'],
  ['hourlyWage', 'Worker / hr'],
  ['equipmentPerHour', 'Equipment / unit hr'],
  ['overtimePerHour', 'Overtime / worker hr'],
  ['latePenalty', 'Penalty / late order'],
] as const;
type Row = ReturnType<typeof rankPlans>[number];
const evidence = (row: Row) => ({
  profit: row.totals.profit,
  onTime: row.summary.shippedOnTime,
  costs: row.totals.costs,
  cycle: row.summary.avgCycleSec,
  wait: row.summary.avgTotalWaitSec,
});

const local =
  location.protocol !== 'https:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
function Explanation({
  baseline,
  choice,
  goal,
  currency,
}: {
  baseline: Row;
  choice: Row;
  goal: AdvisorGoal;
  currency: Economy['currency'];
}) {
  const [summary, setSummary] = useState('');
  const [busy, setBusy] = useState(false);
  const facts = {
    profit: `Profit ${money(baseline.totals.profit, currency)} → ${money(choice.totals.profit, currency)}.`,
    onTime: `On-time orders ${baseline.summary.shippedOnTime} → ${choice.summary.shippedOnTime}.`,
    costs: `Total costs ${money(baseline.totals.costs, currency)} → ${money(choice.totals.costs, currency)}.`,
    cycle: `Average cycle ${formatDuration(baseline.summary.avgCycleSec)} → ${formatDuration(choice.summary.avgCycleSec)}.`,
    wait: `Queue time ${formatDuration(baseline.summary.avgTotalWaitSec)} → ${formatDuration(choice.summary.avgTotalWaitSec)}.`,
  };

  const explain = async () => {
    if (local) return;
    setBusy(true);
    try {
      const res = await fetch('/api/advise', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: choice.remedy?.kind ?? null,
          goal,
          baseline: evidence(baseline),
          selected: evidence(choice),
        }),
        signal: AbortSignal.timeout(local ? 32000 : 14000),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (
        data.mode !== 'netlify-ai-gateway' ||
        !Array.isArray(data.order) ||
        !data.order.every((k: unknown) => typeof k === 'string' && Object.hasOwn(facts, k))
      )
        throw new Error();
      setSummary(
        'Netlify AI Gateway selected these tradeoffs. ' +
          data.order.map((k: keyof typeof facts) => facts[k]).join(' ')
      );
    } catch {
      setSummary('Gateway unavailable. The ranked results above come from the local simulator.');
    } finally {
      setBusy(false);
    }
  };
  if (local) return <p>Local analysis · Calculated from your simulated shift.</p>;
  return (
    <div>
      <button className="adv-text" onClick={explain} disabled={busy}>
        {busy ? 'Reviewing…' : 'Get AI highlights'}
      </button>
      <p aria-live="polite">
        {summary || 'Sends only the two sets of totals, action type and goal to Netlify AI Gateway.'}
      </p>
    </div>
  );
}

function CostFields({ economy, onEconomy }: Pick<Props, 'economy' | 'onEconomy'>) {
  return (
    <details className="adv-costs">
      <summary>
        <SlidersHorizontal size={15} /> Edit costs <span>{economy.currency}</span>
        <ChevronDown size={16} />
      </summary>
      <div className="adv-cost-grid">
        <label>
          Currency
          <select
            value={economy.currency}
            onChange={(e) => onEconomy({ ...economy, currency: e.target.value as Economy['currency'] })}
          >
            {['INR', 'USD', 'EUR', 'GBP'].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        {fields.map(([key, name]) => (
          <label key={key}>
            {name}
            <input
              type="number"
              min={0}
              max={1000000}
              step="0.01"
              inputMode="decimal"
              value={economy[key] || ''}
              placeholder="0"
              onChange={(e) =>
                onEconomy({
                  ...economy,
                  [key]: Math.min(1e6, Math.max(0, Math.round((Number(e.target.value) || 0) * 100) / 100)),
                })
              }
            />
          </label>
        ))}
      </div>
      <p>
        Example rates. Changing currency relabels amounts without conversion. Workers and units are paid
        through the planned shift and until the last order clears, whichever comes later. Extensions use the
        overtime rate. New resources accrue charges from activation.
      </p>
      <button className="adv-text" onClick={() => onEconomy({ ...DEFAULT_ECONOMY })}>
        Restore example rates
      </button>
    </details>
  );
}

export function OperationsAdvisor({ base, atSec, economy, onEconomy, onRun, onClose }: Props) {
  const device = useDevice();
  const modal = useRef<HTMLDialogElement>(null);
  const [question, setQuestion] = useState('');
  const [cloudStatus, setCloudStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState(parseAdvisorQuestion(''));
  const [diagnosis, setDiagnosis] = useState(false);
  const [selection, setSelection] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [resetTime, setResetTime] = useState(false);
  const [snapshot] = useState(() => ({ base, atSec: Math.floor(atSec) }));
  const moment = resetTime ? 0 : snapshot.atSec;
  const fmt = (value: number) => money(value, economy.currency);
  const examples = [
    'Why did my business fail?',
    'Cheapest way to handle double demand?',
    'Improve profit without hiring for ' + fmt(5000),
  ];
  useEffect(() => {
    const dialog = modal.current!;
    dialog.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
    };
  }, []);
  const result = useMemo(() => {
    try {
      return { plans: testPlans(snapshot.base, moment, query.multiplier) };
    } catch (error) {
      return { error: error instanceof Error ? error.message : 'Could not run the selected scenario.' };
    }
  }, [snapshot, moment, query.multiplier]);
  const ranked = useMemo(
    () => (result.plans ? rankPlans(result.plans, economy, query) : []),
    [result, economy, query]
  );
  const baseline = ranked.find((r) => !r.remedy);
  const choice = ranked.find((r) => r.remedy?.id === selection) ?? ranked[0];
  const ask = (prompt: string) => {
    setCloudStatus('');
    setQuestion(prompt);
    setDiagnosis(/why|fail|diagnos|wrong|bottleneck/i.test(prompt));
    setSelection(null);
    setQuery(parseAdvisorQuestion(prompt));
    setShowAll(false);
  };
  const interpret = async () => {
    if ((local && !device) || question.trim().length < 3) return;
    setBusy(true);
    try {
      const res = await fetch(local ? '/api/device' : '/api/advise', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(local ? { task: 'intent', prompt: question } : { question }),
        signal: AbortSignal.timeout(local ? 32000 : 14000),
      });
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (
        data.mode !== (local ? 'on-device' : 'netlify-ai-gateway') ||
        !Object.hasOwn(goals, data.query.goal)
      )
        throw new Error();
      setQuery(data.query);
      setSelection(null);
      setShowAll(false);
      setDiagnosis(data.diagnosis);
      setCloudStatus(
        (local ? 'Apple Intelligence' : 'Netlify AI Gateway') +
          ' suggested these constraints. Check the filters below before racing.'
      );
    } catch {
      ask(question);
      setCloudStatus('AI unavailable. Applied local rules instead.');
    } finally {
      setBusy(false);
    }
  };
  const top = baseline?.summary.perStation[baseline.summary.bottleneckStation];
  const delta = choice && baseline ? choice.summary.shippedOnTime - baseline.summary.shippedOnTime : 0;
  const rowCount = result.plans?.length ?? 0;
  return (
    <dialog
      ref={modal}
      aria-label="Operations Advisor"
      className="ops-advisor"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <header>
        <Compass size={27} color="#90f5d5" />
        <div>
          <h2>Operations Advisor</h2>
          <small>
            {base.layout.name} · {formatSimClock(base.startClockMin, moment).slice(0, 5)} decision
          </small>
        </div>
        <button onClick={onClose} aria-label="Close advisor">
          <X size={20} />
        </button>
      </header>
      <div className="adv-body">
        <fieldset disabled={busy}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(question);
            }}
          >
            <input
              aria-label="Ask about this shift"
              placeholder="How can I ship more without hiring?"
              maxLength={240}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
            />
            <button type="submit">
              Analyze <ArrowRight size={16} />
            </button>
          </form>
          <div className="adv-examples">
            {examples.map((q) => (
              <button key={q} onClick={() => ask(q)}>
                {q}
              </button>
            ))}
          </div>
          <div className="adv-ai">
            {(!local || device) && (
              <button type="button" onClick={interpret} disabled={question.trim().length < 3}>
                <Sparkles size={14} /> {local ? 'Interpret on Mac' : 'Interpret with AI'}
              </button>
            )}
            <span aria-live="polite">
              {cloudStatus ||
                (local
                  ? device
                    ? 'Analyze uses local rules. Interpret on Mac uses Apple Intelligence. Check the suggested filters.'
                    : 'Local rules recognize goals, budgets, demand and staffing limits.'
                  : 'Analyze runs locally. Interpret with AI sends only your question to Netlify AI Gateway.')}
            </span>
          </div>
          <div className="adv-filters">
            <label>
              Goal
              <select
                value={query.goal}
                onChange={(e) => {
                  setSelection(null);
                  setQuery({ ...query, goal: e.target.value as AdvisorGoal });
                }}
              >
                {Object.entries(goals).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Load
              <select
                value={query.multiplier ?? ''}
                onChange={(e) => {
                  setSelection(null);
                  setQuery({ ...query, multiplier: Number(e.target.value) || null });
                }}
              >
                <option value="">Current ({base.demandMultiplier}×)</option>
                {[
                  ...new Set([
                    0.5,
                    1,
                    1.5,
                    2,
                    3,
                    5,
                    10,
                    ...(query.multiplier != null ? [query.multiplier] : []),
                  ]),
                ].map((n) => (
                  <option key={n} value={n}>
                    {n}× base
                  </option>
                ))}
              </select>
            </label>
            <label>
              Extra budget
              <input
                type="number"
                min="0"
                step="any"
                placeholder="No limit"
                value={query.budget ?? ''}
                onChange={(e) => {
                  setSelection(null);
                  setQuery({
                    ...query,
                    budget: e.target.value === '' ? null : Math.max(0, Number(e.target.value)),
                  });
                }}
              />
            </label>
          </div>
          <div className="adv-checks">
            <label>
              <input
                type="checkbox"
                checked={query.noHire}
                onChange={(e) => {
                  setSelection(null);
                  setQuery({ ...query, noHire: e.target.checked });
                }}
              />{' '}
              No new hires
            </label>
            <label>
              <input
                type="checkbox"
                checked={query.noEquipment}
                onChange={(e) => {
                  setSelection(null);
                  setQuery({ ...query, noEquipment: e.target.checked });
                }}
              />{' '}
              No extra equipment
            </label>
            <label>
              <input
                type="checkbox"
                checked={query.keepCutoff}
                onChange={(e) => {
                  setSelection(null);
                  setQuery({ ...query, keepCutoff: e.target.checked });
                }}
              />{' '}
              Fixed pickup time
            </label>
          </div>
        </fieldset>
        <CostFields economy={economy} onEconomy={onEconomy} />
        {result.error && <p role="alert">{result.error}</p>}
        {baseline && choice && top && (
          <>
            <div className="adv-explain" aria-live="polite">
              <Lightbulb size={21} />
              <div>
                <strong>
                  {diagnosis ? 'Shift diagnosis' : (choice.remedy?.label ?? 'Keep the current plan')}
                </strong>
                <p>
                  {baseline.summary.missedCutoff
                    ? `${baseline.summary.missedCutoff} of ${baseline.summary.totalOrders} orders miss dispatch. `
                    : `All ${baseline.summary.totalOrders} orders ship on time. `}
                  {top.peakQueue
                    ? `${top.label} is under the most pressure, with up to ${top.peakQueue} waiting and an average wait of ${formatDuration(top.avgWaitSec)}. `
                    : 'No station develops a queue. '}
                  {diagnosis &&
                    (baseline.totals.profit < 0
                      ? `Costs exceed earned sales by ${fmt(-baseline.totals.profit)}. `
                      : `This shift still earns ${fmt(baseline.totals.profit)} after modeled costs. `)}
                  {choice.remedy
                    ? `${diagnosis ? choice.remedy.label + '. ' : ''}This change ${delta > 0 ? 'saves ' + delta + ' deliveries' : delta < 0 ? 'loses ' + -delta + ' deliveries' : 'keeps the same on-time count'} and ${choice.profitChange >= 0 ? 'adds ' : 'reduces profit by '}${fmt(Math.abs(choice.profitChange))}${choice.profitChange >= 0 ? ' in profit' : ''}.`
                    : rowCount === 1
                      ? 'Rewind to make another decision.'
                      : choice === ranked[0]
                        ? 'No eligible alternative scores higher.'
                        : 'This is the baseline.'}
                </p>
                {moment > 0 && (
                  <button className="adv-text" onClick={() => setResetTime(true)}>
                    Test from shift start
                  </button>
                )}
              </div>
            </div>
            <div className="adv-grid">
              <div>
                <h3>
                  Ranked plans{' '}
                  <span>
                    {ranked.length} eligible / {rowCount} tested
                  </span>
                </h3>
                <p>
                  {query.goal === 'cheapest'
                    ? 'Most on-time deliveries first, then lowest operating cost.'
                    : query.goal === 'fastest'
                      ? 'Ranked by shortest average cycle from arrival to loading.'
                      : 'Select a plan to see its costs and race it against the original.'}
                </p>
                {(showAll ? ranked : ranked.slice(0, 4)).map((r, i) => (
                  <button
                    key={r.remedy?.id ?? 'base'}
                    className="adv-plan"
                    aria-pressed={choice === r}
                    onClick={() => setSelection(r.remedy?.id ?? 'base')}
                  >
                    <span>{choice === r ? <Check size={15} /> : i + 1}</span>
                    <div>
                      <b>{r.remedy?.label ?? 'Keep the current plan'}</b>
                      <small>
                        {r.summary.shippedOnTime}/{r.summary.totalOrders} on time ·{' '}
                        {formatDuration(r.summary.avgCycleSec)} cycle · {fmt(r.extraSpend)} extra
                      </small>
                    </div>
                    <strong>
                      {fmt(r.totals.profit)}
                      <small>profit</small>
                    </strong>
                  </button>
                ))}
                {ranked.length > 4 && (
                  <button className="adv-text" onClick={() => setShowAll(!showAll)}>
                    {showAll ? 'Show top four' : 'Show all ' + ranked.length + ' plans'}
                  </button>
                )}
                <p>
                  Extra spend covers new resources or the rise in operating costs, whichever is greater. Load
                  applies to the entire shift.{' '}
                  {baseline.summary.totalOrders > 3000 && 'Large loads focus on the busiest queue.'}
                </p>
              </div>
              <div className="adv-ledger">
                <h3>Shift economics</h3>
                <table>
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Current</th>
                      <th>Selected</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(
                      [
                        ['revenue', 'Earned sales'],
                        ['labor', 'Wages'],
                        ['equipment', 'Equipment'],
                        ['overtime', 'Overtime'],
                        ['penalties', 'Late fees'],
                        ['costs', 'Total cost'],
                        ['profit', 'Profit'],
                        ['lostSales', 'Lost sales'],
                      ] as const
                    ).map(([k, label]) => (
                      <tr key={k}>
                        <th>{label}</th>
                        <td>{fmt(baseline.totals[k])}</td>
                        <td>{fmt(choice.totals[k])}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p>
                  Only on-time sales earn revenue. Lost sales are shown separately and never deducted twice.
                </p>
                <Explanation
                  key={JSON.stringify([query, economy, choice.config.name, moment])}
                  baseline={baseline}
                  choice={choice}
                  goal={query.goal}
                  currency={economy.currency}
                />
              </div>
            </div>
          </>
        )}
      </div>
      <footer>
        <div>
          <small>Simulated shift profit</small>
          <strong>{choice ? fmt(choice.totals.profit) : '—'}</strong>
        </div>
        <button
          disabled={busy || !choice?.remedy}
          onClick={() => {
            if (choice.remedy && baseline) onRun(baseline.config, choice.config);
          }}
        >
          <GitFork size={16} /> Race this plan
        </button>
      </footer>
    </dialog>
  );
}
