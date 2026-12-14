import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Pause, Play, RotateCcw, Volume2, VolumeOff, X } from 'lucide-react';
import { chapters, tourFrame, tourRun } from '../domain/tour';
import { getSnapshotAt, formatSimClock } from '../domain/engine';
import { useSoundstage } from '../useSoundstage';
import { IsometricShop } from './IsometricShop';
import { DispatchFinish } from './DispatchFinish';
import { DEFAULT_ECONOMY } from '../domain/financeSettings';
import type { ScenarioConfig } from '../domain/types';
import './tour.css';

type Props = {
  reduced: boolean;
  exit: () => void;
  play: () => void;
  explore: (
    a: ScenarioConfig,
    b: ScenarioConfig,
    action: 'trace' | 'replay' | 'costs' | 'review',
    id: string
  ) => void;
};
export function GuidedTour({ reduced, exit, play, explore }: Props) {
  const { a, b, story } = useMemo(tourRun, []);
  const [now, seek] = useState(0);
  const [playing, start] = useState(!reduced);
  const region = useRef<HTMLDivElement>(null);
  const { index, split, focus, done, simSec } = tourFrame(now,story);
  const chapter = chapters[index];
  const snapA = getSnapshotAt(a, simSec);
  const snapB = split ? getSnapshotAt(b, simSec) : undefined;
  const audio = useSoundstage(snapA, snapB, playing && now < 30, 12, now >= 11 && now < 12.2, done);
  const begin = () => {
    if (now >= 30) {
      seek(0);
      start(true);
    } else start(!playing);
  };
  useEffect(() => {
    region.current?.focus();
  }, []);
  useEffect(() => {
    if (!playing || now >= 30) return;
    let id = 0,
      last = performance.now();
    const frame = (t: number) => {
      if (!document.hidden) {
        const dt = Math.max(0, (t - last) / 1000);
        seek((v) => Math.min(30, v + dt));
      }
      last = t;
      id = requestAnimationFrame(frame);
    };
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [playing, now >= 30]);
  useEffect(() => {
    if (now >= 30) start(false);
  }, [now >= 30]);
  const open = (mode: Parameters<Props['explore']>[2]) =>
    explore(a.config, b.config, mode, story.early.order.id);
  const item = story.early.order;
  const renderShop = (side: 'A' | 'B') => {
    const snap = side === 'A' ? snapA : snapB!;
    return (
      <div className={'tour-floor floor-' + side}>
        <div className="tour-label">
          <b>{split ? side : '01'}</b>
          <strong>
            {!split ? 'Holiday fulfilment centre' : side === 'A' ? 'Wait for repairs' : 'Backup printer'}
          </strong>
          <span>{formatSimClock(a.config.startClockMin, simSec)}</span>
        </div>
        <IsometricShop
          title={side === 'A' ? 'Original shift' : 'Backup printer'}
          result={side === 'A' ? a : b}
          snapshot={snap}
          hero={!split}
          hideOutcome={!done}
          spoilerFree={!focus && !done}
          reducedMotion={reduced}
          selectedGiftId={focus ? item.id : null}
          following={focus}
          onSelectGift={() => {}}
        />
        <div className="tour-load">
          <strong>
            {snap.loadedOnTimeCount}/{a.summary.totalOrders}
          </strong>{' '}
          loaded <progress value={snap.loadedOnTimeCount} max={a.summary.totalOrders} />
        </div>
      </div>
    );
  };
  return (
    <div
      className={'studio tour ' + (split ? 'two ' : 'one ') + (done ? 'done' : '')}
      ref={region}
      tabIndex={-1}
      onKeyDown={(e) => {
        if ((e.target as Element).closest('dialog, [role="dialog"]')) return;
        if (e.key === 'Escape') exit();
        if (e.key === ' ' && !(e.target as Element).closest('button,input')) {
          e.preventDefault();
          begin();
        }
      }}
    >
      <header>
        <div className="tour-mark">
          <svg width="27" height="32" aria-hidden="true" viewBox="0 0 40 40">
            <g transform="rotate(22 20 20)">
              <rect x="9" y="2" width="22" height="36" rx="5" fill="#ff7546" />
              <path stroke="#102642" strokeWidth="2" d="M9 20H31" />
              <g fill="white">
                <circle cx="15" cy="8" r="2.6" />
                <circle cx="25" cy="14" r="2.6" />
                <circle cx="20" cy="29" r="2.6" />
              </g>
            </g>
          </svg>
          DOMINO
        </div>
        <small>RESCUE DRILL　/　30 SEC</small>
        <button onClick={audio.toggle} aria-label={audio.enabled ? 'Mute tour' : 'Enable tour sound'}>
          {audio.enabled ? <Volume2 /> : <VolumeOff />}
        </button>
        <button onClick={exit} aria-label="Close tour">
          <X />
        </button>
      </header>
      <main className="tour-canvas">
        {!done && (
          <div className="tour-caption" key={index} aria-live="polite">
            <div>
              {String(index + 1).padStart(2, '0')} / 06　{chapter.name}
            </div>
            <h1>{chapter.heading}</h1>
            <p>{chapter.copy}</p>
          </div>
        )}
        {done && (
          <>
            <DispatchFinish
              a={a}
              b={b}
              completed
              economy={DEFAULT_ECONOMY}
              replay={() => open('replay')}
              edit={() => open('costs')}
              trace={() => open('trace')}
            />
            <div className="tour-choices">
              <button onClick={() => open('review')}>Explore both shifts</button>
              <button onClick={play}>
                Try your own fix <ArrowRight size={18} />
              </button>
            </div>
          </>
        )}
        <div className="tour-scenes" key={String(split)}>
          {renderShop('A')}
          {split && renderShop('B')}
          {index === 2 && <span className="rewinding">◀◀　REWIND</span>}
        </div>
      </main>
      <footer>
        <button onClick={begin} aria-label={now >= 30 ? 'Replay tour' : playing ? 'Pause tour' : 'Play tour'}>
          {now >= 30 ? <RotateCcw /> : playing ? <Pause /> : <Play />}
        </button>
        <div>
          <div className="tour-chapters">
            {chapters.map((c, i) => (
              <button
                key={i}
                aria-current={i === index ? 'step' : undefined}
                onClick={() => {
                  seek(c.at);
                  start(!reduced);
                }}
              >
                {c.name}
              </button>
            ))}
          </div>
          <input
            aria-label="Tour time"
            type="range"
            min="0"
            max="30"
            step="0.1"
            value={now}
            onChange={(e) => {
              start(false);
              seek(Number(e.target.value));
            }}
          />
        </div>
        <span>0:{String(Math.floor(now)).padStart(2, '0')} / 0:30</span>
        <button onClick={play}>
          Play drill <ArrowRight size={14} />
        </button>
      </footer>
    </div>
  );
}
