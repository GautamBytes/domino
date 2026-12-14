import React from 'react';
import { Minus, Plus, AlertTriangle } from 'lucide-react';
import { deriveDynamicShopName } from '../domain/comparison';
import { cloneConfig } from '../domain/presets';
import type { ScenarioConfig, SimulationSummary } from '../domain/types';

interface ShopControlsProps {
  slot: 'A' | 'B';
  label: string;
  config: ScenarioConfig;
  summary: SimulationSummary;
  onChange: (next: ScenarioConfig) => void;
  spoilerFree?: boolean;
  quickActions?: Array<{ label: string; onClick: () => void }>;
}

export const ShopControls: React.FC<ShopControlsProps> = ({
  slot,
  label,
  config,
  summary,
  onChange,
  spoilerFree = false,
  quickActions,
}) => {
  const updateStation = (
    stationId: string,
    field: 'workers' | 'equipmentUnits' | 'serviceTimeSec',
    delta: number
  ) => {
    const next = cloneConfig(config);
    const st = next.layout.stations.find((s) => s.id === stationId);
    if (!st) return;
    if (field === 'serviceTimeSec') {
      st.serviceTimeSec = Math.max(6, Math.min(240, st.serviceTimeSec + delta));
    } else {
      st[field] = Math.max(1, Math.min(12, st[field] + delta));
    }
    next.name = deriveDynamicShopName(slot, next);
    onChange(next);
  };

  return (
    <div className="rounded-xl border border-[#DFD4C0] bg-[#FCF9F2] p-3.5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-[#4E5D66]">{label}</span>
          <span className="text-xs text-[#596872] font-mono-num">
            {config.layout.stations.reduce((s, st) => s + st.workers, 0)} staff total
          </span>
        </div>
        {quickActions && quickActions.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {quickActions.map((act) => (
              <button
                key={act.label}
                type="button"
                onClick={act.onClick}
                className="text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-[#D4C6AC] bg-[#F5EFE3] hover:bg-[#EAE0CE] text-[#172126] transition cursor-pointer"
              >
                {act.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {config.layout.stations.map((st) => {
          const sum = summary.perStation[st.id];
          const isBottleneck = !spoilerFree && summary.bottleneckStation === st.id;
          const showCapWarning = !spoilerFree && Boolean(sum?.hardwareCapped);

          return (
            <div
              key={st.id}
              className={`rounded-lg border p-2.5 transition ${
                showCapWarning
                  ? 'border-[#C8432F]/45 bg-[#C8432F]/[0.04]'
                  : isBottleneck
                    ? 'border-[#C78323]/45 bg-[#C78323]/[0.05]'
                    : 'border-[#E6DCC9] bg-[#FAF6EC]'
              }`}
            >
              <div className="flex items-center justify-between gap-1 mb-2">
                <span className="font-semibold text-xs text-[#172126]">{st.label}</span>
                {!spoilerFree && sum && (
                  <span className="font-mono-num text-[11px] text-[#4E5D66]">
                    {sum.effectiveCapacityPerMin}/min · Q{sum.peakQueue}
                  </span>
                )}
              </div>

              {showCapWarning && (
                <div className="flex items-center gap-1 text-[10px] font-semibold text-[#A43222] mb-1.5">
                  <AlertTriangle className="w-3 h-3 shrink-0" />
                  <span>
                    Capped at {st.equipmentUnits}{' '}
                    {st.equipmentUnits === 1
                      ? st.equipmentLabel.toLowerCase().replace(/s$/, '')
                      : st.equipmentLabel.toLowerCase()}{' '}
                    ({st.workers - st.equipmentUnits} staff idle)
                  </span>
                </div>
              )}

              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#4E5D66]">Staff</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={`Decrease ${label} ${st.label} staff`}
                      onClick={() => updateStation(st.id, 'workers', -1)}
                      disabled={st.workers <= 1}
                      className="w-6 h-6 rounded-md border border-[#D4C6AC] bg-[#FCF9F2] flex items-center justify-center hover:bg-[#EFE7D8] disabled:opacity-35 cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="font-mono-num font-bold w-5 text-center">{st.workers}</span>
                    <button
                      type="button"
                      aria-label={`Increase ${label} ${st.label} staff`}
                      onClick={() => updateStation(st.id, 'workers', 1)}
                      disabled={st.workers >= 12}
                      className="w-6 h-6 rounded-md border border-[#D4C6AC] bg-[#FCF9F2] flex items-center justify-center hover:bg-[#EFE7D8] disabled:opacity-35 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[#4E5D66] truncate pr-1">{st.equipmentLabel}</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={`Decrease ${label} ${st.equipmentLabel}`}
                      onClick={() => updateStation(st.id, 'equipmentUnits', -1)}
                      disabled={st.equipmentUnits <= 1}
                      className="w-6 h-6 rounded-md border border-[#D4C6AC] bg-[#FCF9F2] flex items-center justify-center hover:bg-[#EFE7D8] disabled:opacity-35 cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span
                      className={`font-mono-num font-bold w-5 text-center ${showCapWarning ? 'text-[#C8432F]' : ''}`}
                    >
                      {st.equipmentUnits}
                    </span>
                    <button
                      type="button"
                      aria-label={`Increase ${label} ${st.equipmentLabel}`}
                      onClick={() => updateStation(st.id, 'equipmentUnits', 1)}
                      disabled={st.equipmentUnits >= 12}
                      className="w-6 h-6 rounded-md border border-[#D4C6AC] bg-[#FCF9F2] flex items-center justify-center hover:bg-[#EFE7D8] disabled:opacity-35 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-[#4E5D66]">Cycle (s)</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label={`Faster ${label} ${st.label} cycle`}
                      onClick={() => updateStation(st.id, 'serviceTimeSec', -4)}
                      disabled={st.serviceTimeSec <= 6}
                      className="w-6 h-6 rounded-md border border-[#D4C6AC] bg-[#FCF9F2] flex items-center justify-center hover:bg-[#EFE7D8] disabled:opacity-35 cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="font-mono-num font-semibold w-7 text-center">{st.serviceTimeSec}s</span>
                    <button
                      type="button"
                      aria-label={`Slower ${label} ${st.label} cycle`}
                      onClick={() => updateStation(st.id, 'serviceTimeSec', 4)}
                      disabled={st.serviceTimeSec >= 240}
                      className="w-6 h-6 rounded-md border border-[#D4C6AC] bg-[#FCF9F2] flex items-center justify-center hover:bg-[#EFE7D8] disabled:opacity-35 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
