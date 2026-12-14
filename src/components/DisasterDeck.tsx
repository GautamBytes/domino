import React from 'react';
import { Zap, CloudSnow, Flame, UserMinus, Truck, Wrench, X } from 'lucide-react';
import { DISASTER_CATALOG } from '../domain/disasters';
import { formatSimClock } from '../domain/engine';
import type { DisasterIncident, DisasterKind, IncidentImpact } from '../domain/types';

interface DisasterDeckProps {
  incidents: DisasterIncident[];
  impacts: IncidentImpact[];
  startClockMin: number;
  duration: number;
  currentSimMin: number;
  spoilerFree?: boolean;
  onInject: (kind: DisasterKind) => void;
  onRemove: (id: string) => void;
  onClearAll: () => void;
}

const ICONS: Record<DisasterKind, React.ReactNode> = {
  equipment_failure: <Wrench className="w-3.5 h-3.5" />,
  snowstorm_delay: <CloudSnow className="w-3.5 h-3.5" />,
  viral_surge: <Flame className="w-3.5 h-3.5" />,
  workforce_illness: <UserMinus className="w-3.5 h-3.5" />,
  early_truck: <Truck className="w-3.5 h-3.5" />,
  power_outage: <Zap className="w-3.5 h-3.5" />,
};

export const DisasterDeck: React.FC<DisasterDeckProps> = ({
  incidents,
  impacts,
  startClockMin,
  duration,
  currentSimMin,
  spoilerFree = false,
  onInject,
  onRemove,
  onClearAll,
}) => {
  const [hover, setHover] = React.useState<string | null>(null);
  return (
    <section
      aria-label="Disaster Injection Controls"
      className="rounded-2xl border border-[#DDD1BC] bg-[#FCF9F2] px-4 py-3 shadow-xs space-y-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#9E2E1D]">
            Disrupt the shift
          </span>
          <span className="text-[11px] text-[#596872]">
            At {formatSimClock(startClockMin, currentSimMin * 60).slice(0, 5)}{' '}
            {duration > 0 && ' · ' + duration + 'm'}
          </span>
        </div>
        {incidents.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="text-[11px] font-semibold text-[#596872] hover:text-[#C63F2C] underline cursor-pointer"
          >
            Clear all ({incidents.length})
          </button>
        )}
      </div>

      <div className="incidents">
        {DISASTER_CATALOG.map((item) => {
          const hint =
            duration && item.kind !== 'early_truck'
              ? item.name + ' · ' + duration + ' minutes'
              : item.description;
          const activeCount = incidents.filter((i) => i.kind === item.kind).length;
          return (
            <button
              key={item.kind}
              type="button"
              onMouseEnter={() => setHover(hint)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(hint)}
              onBlur={() => setHover(null)}
              title={hint}
              aria-pressed={activeCount > 0}
              onClick={() => onInject(item.kind)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                activeCount > 0
                  ? 'bg-[#C63F2C] text-[#FCF9F2] border-[#962818]'
                  : 'bg-[#F5EFE3] hover:bg-[#EAE0CE] text-[#172126] border-[#D4C6AC]'
              }`}
            >
              {ICONS[item.kind]}
              <span>{item.shortLabel.replace(/ \(.*\)/, '')}</span>
              {activeCount > 0 && (
                <span className="font-mono-num text-[10px] px-1.5 rounded-full bg-white/20">
                  ×{activeCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {!incidents.length && (
        <p className="event-hint">
          {hover ?? 'Choose an event to see what breaks. Rewind and branch to test a recovery.'}
        </p>
      )}
      {incidents.length > 0 && (
        <div className="event-list">
          {incidents.map((inc) => {
            const imp = impacts.find((x) => x.incidentId === inc.id);
            const win = `${formatSimClock(startClockMin, inc.startMin * 60).slice(0, 5)}–${formatSimClock(
              startClockMin,
              (inc.startMin + inc.durationMin) * 60
            ).slice(0, 5)}`;

            return (
              <div
                key={inc.id}
                data-testid={`incident-chip-${inc.kind}`}
                className="inline-flex items-center gap-2 rounded-xl border border-[#C63F2C]/35 bg-[#C63F2C]/[0.07] px-2.5 py-1 text-xs"
              >
                <span className="font-semibold text-[#9E2E1D]">{inc.label}</span>
                <span className="font-mono-num text-[11px] text-[#596872]">{win}</span>
                {!spoilerFree && imp && (
                  <span className="font-mono-num text-[11px] text-[#172126]">
                    {imp.extraViralOrders > 0
                      ? `+${imp.extraViralOrders} viral`
                      : `${imp.affectedOrderCount} affected`}
                    {imp.peakQueueDuring > 0 ? ` · Q${imp.peakQueueDuring}` : ''}
                    {imp.recoveredAtSec !== null
                      ? ` · rec ${formatSimClock(startClockMin, imp.recoveredAtSec).slice(0, 5)}`
                      : ''}
                  </span>
                )}
                <button
                  type="button"
                  aria-label={`Remove ${inc.label}`}
                  onClick={() => onRemove(inc.id)}
                  className="p-0.5 rounded hover:bg-[#C63F2C]/20 text-[#9E2E1D] cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
