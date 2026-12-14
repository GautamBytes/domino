import { Scan, Flag, PackageCheck } from 'lucide-react';
import type { SimulationSnapshot } from '../domain/types';
import { formatDuration } from '../domain/engine';

type Props = {
  following: boolean;
  follow: () => void;
  a: SimulationSnapshot;
  b: SimulationSnapshot;
  total: number;
  split: number | null;
  onCutoff: () => void;
  onTrace?: () => void;
};
export function LiveRace({ follow, following, a, b, total, split, onCutoff, onTrace }: Props) {
  const lead = b.loadedOnTimeCount - a.loadedOnTimeCount;
  const finished = a.cutoffReached && b.cutoffReached;
  const status =
    split !== null && a.simSec < split
      ? 'Split in ' + formatDuration(split - a.simSec)
      : lead === 0
        ? 'Level on dispatch'
        : (lead > 0 ? 'B' : 'A') + (finished ? ' won by ' : ' leads by ') + Math.abs(lead);
  return (
    <section aria-label="Live dispatch race" className="race-strip">
      <div className="race-state">
        <Flag size={16} />
        <span>{finished ? 'Final' : 'Loaded so far'}</span>
        <b>{status}</b>
      </div>
      <div className="race-lanes">
        {[a, b].map((s, i) => (
          <div key={i}>
            <b>{i ? 'B' : 'A'}</b>
            <progress value={s.loadedOnTimeCount} max={total} aria-label={'Loaded ' + (i ? 'B' : 'A')} />
            <strong>
              {s.loadedOnTimeCount}/{total}
            </strong>
          </div>
        ))}
      </div>
      {!finished && <button onClick={onCutoff}>See finish</button>}
      <button aria-pressed={following} onClick={follow}>
        <Scan size={16} />
        {following ? 'Exit camera' : 'Follow parcel'}
      </button>
      {onTrace && (
        <button onClick={onTrace}>
          <PackageCheck size={16} />
          Trace a parcel
        </button>
      )}
    </section>
  );
}
