import React from 'react';
import { GitFork, X, Clock, ArrowRight } from 'lucide-react';
import { formatSimClock } from '../domain/engine';
import type { StationNode, TimedIntervention } from '../domain/types';

interface BranchModalProps {
  source: 'A' | 'B';
  canChooseSource: boolean;
  onSource: (s: 'A' | 'B') => void;
  stations: StationNode[];
  target: string;
  setTarget: (id: string) => void;
  drill: boolean;
  open: boolean;
  startClockMin: number;
  forkSec: number;
  remedies: TimedIntervention[];
  onPickRemedy: (remedy: TimedIntervention) => void;
  onClose: () => void;
}

export const BranchModal: React.FC<BranchModalProps> = ({
  drill,
  source,
  canChooseSource,
  onSource,
  stations,
  target,
  setTarget,
  open,
  startClockMin,
  forkSec,
  remedies,
  onPickRemedy,
  onClose,
}) => {
  if (!open) return null;

  const branchClock = formatSimClock(startClockMin, forkSec);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#172126]/60 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Freeze and Branch Alternate Future"
    >
      <div className="w-full max-w-xl rounded-2xl border border-[#DDD1BC] bg-[#FCF9F2] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E8DEC9] flex items-center justify-between bg-[#FBF7EE]">
          <div className="flex items-center gap-2">
            <GitFork className="w-4 h-4 text-[#C63F2C]" />
            <h3 className="font-bold text-base text-[#172126]">
              Freeze &amp; Branch at <span className="font-mono-num">{branchClock}</span>
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close branch modal"
            className="p-1 rounded-lg hover:bg-[#EDE4D3] text-[#4C5B64] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl border border-[#E6DCC9] bg-[#F5EFE3] p-3 text-xs text-[#3B4952] flex items-start gap-2">
            <Clock className="w-4 h-4 text-[#1E6B52] shrink-0 mt-0.5" />
            {drill ? (
              <span>
                <b>Rescue drill · The printer jammed at 15:14.</b> You have 42 minutes until dispatch. Pick
                one change. Can you get more orders out than the crew that waits for repairs?
              </span>
            ) : (
              <span>
                Keep the same arrivals and queues up to {branchClock}. Apply one change to the second timeline
                and watch the two shifts diverge.
              </span>
            )}
          </div>
          <div className="branch-picks">
            {canChooseSource && (
              <label>
                Split from
                <select value={source} onChange={(e) => onSource(e.target.value === 'B' ? 'B' : 'A')}>
                  <option value="A">Branch A</option>
                  <option value="B">Branch B</option>
                </select>
              </label>
            )}
            <label>
              Test a change at
              <select value={target} onChange={(e) => setTarget(e.target.value)}>
                {stations.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="space-y-2">
            {remedies.map((rem) => (
              <button
                key={rem.id}
                type="button"
                onClick={() => onPickRemedy(rem)}
                className="w-full text-left rounded-xl border border-[#D4C6AC] bg-white hover:border-[#172126] hover:bg-[#F7F1E6] px-4 py-3 transition flex items-center justify-between gap-3 group cursor-pointer"
              >
                <div>
                  <div className="font-bold text-sm text-[#172126]">{rem.label}</div>
                  <div className="text-[11px] text-[#596872] mt-0.5 font-mono-num">
                    Effective at {branchClock} · Branch B only
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-[#596872] group-hover:translate-x-0.5 transition shrink-0" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
