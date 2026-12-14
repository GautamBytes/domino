import { useMemo } from 'react';
import { ArrowUpRight, Flag, Play, SlidersHorizontal } from 'lucide-react';
import { dispatchStory } from '../domain/story';
import type { SimulationResult } from '../domain/types';
import { formatSimClock, formatDuration } from '../domain/engine';
import { calculateEconomics, money, type Economy } from '../domain/economics';

import { CertificateButton } from './CertificateButton';

type Props = {
  completed?: boolean;
  a: SimulationResult;
  b: SimulationResult;
  economy: Economy;
  replay: (id: string) => void;
  edit: () => void;
  trace: (id: string) => void;
};

function Delivery({ madeIt, color }: { madeIt: boolean; color: string }) {
  return (
    <svg viewBox="0 0 210 72" width="210" height="72" className="finish-art" aria-hidden="true">
      <path d="M0 50h210v22H0Z" fill="#bfd8ea" />
      <path d="M0 58h210" stroke="#f6fbff" strokeWidth="3" strokeDasharray="14 6" />
      {[13, 33, 165, 197].map((x, i) => (
        <g key={x} transform={'translate(' + x + ' ' + (9 + (i % 2) * 6) + ')'}>
          <path d="M0 0l-12 19h5l-9 14h32L7 19h5Z" fill="#327470" />
          <path d="M0 0l-9 14 9-3 9 3Z" fill="white" />
        </g>
      ))}
      <g className={'van ' + (madeIt ? 'shipped' : 'missed')}>
        <rect x="46" y="12" width="70" height="37" rx="4" fill="#fff" stroke="#748cab" />
        <path d="M116 22h24l13 16v12h-37z" fill={madeIt ? '#087969' : '#be502d'} />
        <path d="M122 26h15l9 11h-24z" fill="#172f46" />
        <rect x="44" y="46" width="112" height="6" rx="3" fill="#183147" />
        {[61, 111, 138].map((x) => (
          <g key={x}>
            <circle cx={x} cy="52" r="7" fill="#152a43" />
            <circle cx={x} cy="52" r="3" fill="#d3e1ed" />
          </g>
        ))}
        {madeIt && (
          <path d="m66 29 9 8 18-19" fill="none" stroke="#00836d" strokeWidth="5" strokeLinecap="round" />
        )}
      </g>
      <g className={madeIt ? 'box-sent' : 'box-left'}>
        <rect x="14" y="42" width="23" height="20" rx="2" fill="#ffcb7d" stroke="#8e6537" />
        <path d="M25 42v20M14 50h23" stroke={color} strokeWidth="4" />
      </g>
      {madeIt && (
        <g className="mailbox">
          <path fill="#8d5628" d="M178 24h4v31h-4z" />
          <rect x="164" y="21" width="30" height="19" rx="4" fill="#d64233" />
          <path d="M170 27h16" stroke="white" strokeWidth="3" />
        </g>
      )}
    </svg>
  );
}

export function DispatchFinish({ a, b, economy, replay, trace, edit, completed = false }: Props) {
  const story = useMemo(() => dispatchStory(a, b), [a, b]);
  const [left, right] = [calculateEconomics(a, economy), calculateEconomics(b, economy)];
  const delta = Math.round((right.profit - left.profit) * 100) / 100;
  const show = (n: number) => money(n, economy.currency);
  const noun = a.config.layout.itemNoun;
  const qty = story?.delta ?? 0;
  const plural = noun + (qty === 1 ? '' : noun.endsWith('x') ? 'es' : 's');
  const rows = [
    ['Sales', left.revenue, right.revenue],
    ['Regular wages', left.labor, right.labor],
    ['Equipment', left.equipment, right.equipment],
    ['Overtime', left.overtime, right.overtime],
    ['Penalties', left.penalties, right.penalties],
    ['Lost sales¹', left.lostSales, right.lostSales],
    ['Estimated profit', left.profit, right.profit],
  ] as const;
  return (
    <section className="dispatch-ticket" aria-label="Dispatch results">
      {completed && story && (
        <div className="recovery-burst" aria-hidden="true">
          {Array.from({ length: 34 }, (_, i) => (
            <i
              key={i}
              style={{
                left: ((i * 41 + 5) % 100) + '%',
                animationDelay: ((i * 67) % 490) + 'ms',
                animationDuration: 1020 + ((i * 47) % 780) + 'ms',
                backgroundColor: ['#8bffd8', '#ffaf62', '#fff6cf', '#7dceff'][i % 4],
              }}
            />
          ))}
        </div>
      )}
      <div className="dispatch-body">
        <div className="receipt-head">
          <Flag size={14} />
          {completed ? 'Dispatch complete' : 'Projected dispatch'}
          {completed && story && <span className="recovery-stamp">+{story.delta} on time</span>}
        </div>
        <h2>
          {story
            ? `Branch ${story.winner} got ${qty} more ${plural} out on time.`
            : `Both shifts dispatched ${a.summary.shippedOnTime} of ${a.summary.totalOrders} on time.`}
        </h2>
        {story ? (
          <>
            <p>
              <strong>{story.late.order.itemName}</strong> · {story.late.order.id} missed the truck by{' '}
              {story.late.latenessSec < 1 ? 'less than a second' : formatDuration(story.late.latenessSec)} in{' '}
              {story.winner === 'B' ? 'A' : 'B'}. In {story.winner}, it was ready with{' '}
              {formatDuration(
                (story.winner === 'B' ? b : a).summary.effectiveCutoffSec - story.early.loadedOnTruckSec
              )}{' '}
              to spare.
            </p>
            <div className="receipt-actions">
              <button onClick={() => replay(story.late.order.id)}>
                <Play size={14} />
                Replay this order
              </button>
              <button onClick={() => trace(story.late.order.id)}>
                See its journey
                <ArrowUpRight size={14} />
              </button>
              <CertificateButton a={a} b={b} completed={completed} />
            </div>
          </>
        ) : (
          <p>
            Average wait was {formatDuration(a.summary.avgTotalWaitSec)} in A and{' '}
            {formatDuration(b.summary.avgTotalWaitSec)} in B. Compare costs or rewind and test another fix.
          </p>
        )}
      </div>
      {story && (
        <div className="dispatch-scenes">
          {[a, b].map((r, i) => {
            const label = i ? 'B' : 'A';
            const hit = story.winner === label;
            const parcel = hit ? story.early : story.late;
            return (
              <div key={label}>
                <Delivery madeIt={hit} color={parcel.order.ribbonColor} />
                <strong>
                  {label} · {hit ? 'On board' : 'Left behind'}
                </strong>
                <small>Ready {formatSimClock(r.config.startClockMin, parcel.loadedOnTruckSec)}</small>
              </div>
            );
          })}
        </div>
      )}
      <div className="ticket-pay">
        <span>Estimated profit · B vs A</span>
        <strong>
          {delta > 0 ? '+' : ''}
          {show(delta)}
        </strong>
        <button onClick={edit}>
          <SlidersHorizontal size={14} />
          Adjust costs
        </button>
      </div>
      <details>
        <summary>Profit breakdown and assumptions</summary>
        <table>
          <thead>
            <tr>
              <th>Per shift</th>
              <th>Branch A</th>
              <th>Branch B</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, x, y]) => (
              <tr key={label}>
                <th>{label}</th>
                <td>{show(x)}</td>
                <td>{show(y)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          ¹ Late orders earn no sales. Lost sales are shown for reference and are not deducted twice. Each
          on-time order brings in {show(economy.revenuePerOrder)}. Each late order costs{' '}
          {show(economy.latePenalty)}. Hourly rates are {show(economy.hourlyWage)} per worker,{' '}
          {show(economy.equipmentPerHour)} per unit and {show(economy.overtimePerHour)} per worker after the
          original cutoff. Costs include clearing the backlog.
        </p>
      </details>
    </section>
  );
}
