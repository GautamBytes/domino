import React from 'react';
import { Package, Clock, ArrowRight, AlertTriangle } from 'lucide-react';
import type { ComparisonVerdict } from '../domain/comparison';
import { formatDuration, formatSimClock } from '../domain/engine';
import type { ParcelTrace, SimulationResult } from '../domain/types';

interface GiftTracePanelProps {
  resultA: SimulationResult;
  resultB: SimulationResult | null;
  verdict: ComparisonVerdict | null;
  selectedGiftId: string;
  onSelectGift: (giftId: string) => void;
  onJumpToArrival: (simSec: number) => void;
  onMatchWorkloads?: () => void;
}

function renderStationBars(
  trace: ParcelTrace,
  result: SimulationResult,
  maxStationSec: number,
  shopLabel: string
) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="min-w-0">
          <span className="font-semibold text-[#172126] truncate block">{shopLabel}</span>
          <span className="font-mono-num text-[10px] text-[#596872]">
            Path: {trace.path.map((id) => result.summary.perStation[id]?.label ?? id).join(' → ')}
          </span>
        </div>
        <span
          className={`font-mono-num font-bold px-2 py-0.5 rounded-full text-[11px] shrink-0 ${
            trace.missedCutoff ? 'bg-[#C63F2C]/15 text-[#9E2E1D]' : 'bg-[#1E6B52]/15 text-[#16523E]'
          }`}
        >
          {trace.missedCutoff
            ? `MISSED BY ${formatDuration(trace.latenessSec)}`
            : `ON TIME · ${formatSimClock(result.config.startClockMin, trace.loadedOnTruckSec).slice(0, 5)}`}
        </span>
      </div>

      {trace.path.map((stId) => {
        const v = trace.visits[stId];
        if (!v) return null;
        const waitPct = Math.min(100, (v.waitSec / maxStationSec) * 100);
        const srvPct = Math.min(100 - waitPct, (v.serviceSec / maxStationSec) * 100);
        const isWorst = trace.longestWaitStation === stId && v.waitSec >= 30;

        return (
          <div key={stId} className="grid grid-cols-[100px_1fr_140px] items-center gap-2 text-xs">
            <span className={`truncate ${isWorst ? 'font-bold text-[#C63F2C]' : 'text-[#4C5B64]'}`}>
              {result.summary.perStation[stId]?.label ?? stId}
            </span>
            <div className="h-4 rounded-md bg-[#EDE4D3] overflow-hidden flex">
              {v.waitSec > 0 && (
                <div
                  style={{ width: `${Math.max(2, waitPct)}%` }}
                  className={isWorst ? 'bg-[#C63F2C]' : 'bg-[#D9953B]'}
                  title={`Queue wait: ${formatDuration(v.waitSec)}`}
                />
              )}
              <div
                style={{ width: `${Math.max(3, srvPct)}%` }}
                className="bg-[#1E6B52]"
                title={`Active work: ${formatDuration(v.serviceSec)}`}
              />
            </div>
            <span className="font-mono-num text-[11px] text-right text-[#3B4952] whitespace-nowrap">
              {formatDuration(v.waitSec)} wait · {formatDuration(v.serviceSec)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export const GiftTracePanel: React.FC<GiftTracePanelProps> = ({
  resultA,
  resultB,
  verdict,
  selectedGiftId,
  onSelectGift,
  onJumpToArrival,
  onMatchWorkloads,
}) => {
  const [filter, setFilter] = React.useState('');
  const isFairRace = Boolean(resultB && verdict?.kind === 'fair');
  const isMismatchedRace = Boolean(resultB && verdict?.kind === 'mismatched');

  const traceA = resultA.parcels.find((p) => p.order.id === selectedGiftId) ?? resultA.parcels[0];
  const traceB =
    isFairRace && resultB ? (resultB.parcels.find((p) => p.order.id === traceA.order.id) ?? null) : null;

  const choices = React.useMemo(() => {
    const needle = filter.trim().toLowerCase();
    const found = resultA.parcels
      .filter(
        (p) =>
          !needle ||
          p.order.id.toLowerCase().includes(needle) ||
          p.order.itemName.toLowerCase().includes(needle)
      )
      .slice(0, 200);
    if (!found.includes(traceA)) found.unshift(traceA);
    return found;
  }, [resultA, filter, traceA]);
  const lateChoices = resultA.parcels.filter((p) => p.missedCutoff).slice(0, 8);
  const featuredChoices =
    lateChoices.length > 0
      ? lateChoices
      : resultA.parcels
          .filter((_, i) => i % Math.max(1, Math.floor(resultA.parcels.length / 8)) === 0)
          .slice(0, 8);

  const maxStationSec = Math.max(
    60,
    ...traceA.path.map((id) => (traceA.visits[id]?.waitSec ?? 0) + (traceA.visits[id]?.serviceSec ?? 0)),
    ...(traceB
      ? traceB.path.map((id) => (traceB.visits[id]?.waitSec ?? 0) + (traceB.visits[id]?.serviceSec ?? 0))
      : [0])
  );

  const waitSavedSec = traceB ? Math.round((traceA.totalWaitSec - traceB.totalWaitSec) * 10) / 10 : 0;

  return (
    <section
      aria-label="Parcel Wait-Trace Inspector"
      className="rounded-2xl border border-[#DDD1BC] bg-[#FCF9F2] p-4 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E8DEC9]">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-[#172126] text-[#F7E3A8] flex items-center justify-center">
            <Package className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-bold text-sm text-[#172126]">
                Parcel Path &amp; Wait Trace · <span className="font-mono-num">{traceA.order.id}</span>
              </h3>
              <span className="text-xs px-2 py-0.5 rounded-md bg-[#EDE4D3] text-[#3B4952] font-medium">
                {traceA.order.itemName} · {traceA.order.routeTag}
              </span>
              {traceA.order.isViral && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#B31F8A]/15 text-[#8A1469]">
                  10× VIRAL ORDER
                </span>
              )}
            </div>
            <p className="text-xs text-[#596872] mt-0.5">
              {isFairRace ? 'Arrived identically at ' : 'Branch A arrival '}
              <span className="font-mono-num font-semibold text-[#172126]">
                {formatSimClock(resultA.config.startClockMin, traceA.order.arrivalSec)}
              </span>{' '}
              · Total wait:{' '}
              <span className="font-mono-num font-semibold text-[#C63F2C]">
                {formatDuration(traceA.totalWaitSec)}
              </span>
              {traceB && (
                <>
                  {' '}
                  <ArrowRight className="inline w-3 h-3 mx-0.5" />{' '}
                  <span className="font-mono-num font-semibold text-[#1E6B52]">
                    {formatDuration(traceB.totalWaitSec)}
                  </span>{' '}
                  (
                  {waitSavedSec > 0
                    ? `-${formatDuration(waitSavedSec)} saved`
                    : waitSavedSec < 0
                      ? `+${formatDuration(Math.abs(waitSavedSec))} slower`
                      : 'identical wait'}
                  )
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              const v = traceA.visits[traceA.longestWaitStation];
              onJumpToArrival(Math.max(0, (v?.enteredQueueSec ?? traceA.order.arrivalSec) + 15));
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg border border-[#D4C6AC] bg-[#F5EFE3] hover:bg-[#EAE0CE] text-[#172126] cursor-pointer"
          >
            <Clock className="w-3.5 h-3.5" />
            Scrub to {traceA.order.id}
          </button>

          {resultA.parcels.length > 200 && (
            <input
              aria-label="Find parcel by number or item"
              placeholder="Find parcel by ID or item"
              className="p-2 rounded-md border text-xs"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          )}
          <select
            aria-label="Select gift parcel to trace"
            value={traceA.order.id}
            onChange={(e) => onSelectGift(e.target.value)}
            className="text-xs font-mono-num rounded-lg border border-[#D4C6AC] bg-[#FCF9F2] px-2.5 py-1.5 text-[#172126]"
          >
            {choices.map((p) => (
              <option key={p.order.id} value={p.order.id}>
                {p.order.id} · {p.order.itemName} {p.missedCutoff ? '(LATE)' : '(OK)'}
              </option>
            ))}
          </select>
        </div>
      </div>

      {isMismatchedRace && (
        <div
          data-testid="trace-mismatch-notice"
          className="mt-3 rounded-xl border border-[#C68122]/45 bg-[#C68122]/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#7A4B0B]"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Unmatched workloads: Branch A and Branch B have different arrivals or layouts, so side-by-side
              parcel deltas are disabled. Showing Branch A trace only.
            </span>
          </div>
          {onMatchWorkloads && (
            <button
              type="button"
              onClick={onMatchWorkloads}
              className="px-2.5 py-1 rounded-lg bg-[#172126] text-[#FCF9F2] font-semibold hover:bg-[#27353D] cursor-pointer"
            >
              Match Branch B to Branch A
            </button>
          )}
        </div>
      )}

      <div className="flex items-center gap-1.5 flex-wrap py-2.5 border-b border-[#EFE7D8]">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#596872] mr-1">
          {lateChoices.length > 0 ? 'Late Orders:' : 'Sample Orders:'}
        </span>
        {featuredChoices.map((p) => {
          const active = p.order.id === traceA.order.id;
          return (
            <button
              key={p.order.id}
              type="button"
              onClick={() => onSelectGift(p.order.id)}
              className={`font-mono-num text-[11px] px-2 py-0.5 rounded-md border transition cursor-pointer ${
                active
                  ? 'bg-[#172126] text-[#F7E3A8] border-[#172126] font-bold'
                  : p.missedCutoff
                    ? 'bg-[#C63F2C]/10 text-[#9E2E1D] border-[#C63F2C]/30 hover:bg-[#C63F2C]/20'
                    : 'bg-[#F5EFE3] text-[#3B4952] border-[#DDD1BC] hover:bg-[#EAE0CE]'
              }`}
            >
              {p.order.id}
            </button>
          );
        })}
      </div>

      <div className={`grid gap-5 pt-3.5 ${traceB ? 'grid-cols-1 lg:grid-cols-2' : 'grid-cols-1'}`}>
        {renderStationBars(traceA, resultA, maxStationSec, resultA.config.name)}
        {traceB && resultB && renderStationBars(traceB, resultB, maxStationSec, resultB.config.name)}
      </div>
    </section>
  );
};
