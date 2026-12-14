import { memo, useId } from 'react';
import type { FacilityLayout, SimulationSnapshot, ScenarioConfig } from '../domain/types';
import { formatDuration } from '../domain/engine';

type Point = { x: number; y: number };
type Project = (x: number, y: number, z?: number) => Point;

export function productFor(layout: FacilityLayout) {
  const id = [layout.id, layout.itemNoun, layout.name].join(' ').toLowerCase();
  if (/pizza/.test(id)) return 'pizza';
  if (/flower|florist|bouquet/.test(id)) return 'flowers';
  if (/bike|bicycle|cycle shop/.test(id)) return 'bicycle';
  if (/coffee|roast|espresso/.test(id)) return 'coffee';
  if (/ecommerce|e-commerce/.test(id)) return 'box';
  if (layout.theme === 'artisan-bakery') return 'bread';
  if (layout.theme === 'repair-lab') return 'phone';
  return 'gift';
}

type Product = ReturnType<typeof productFor>;

export const productStyles: Record<Product, { color: string; name: string }> = {
  pizza: { color: '#bc3820', name: 'PIZZA' },
  flowers: { color: '#b92268', name: 'BLOOM' },
  bicycle: { color: '#137054', name: 'CYCLE' },
  coffee: { color: '#8e4c22', name: 'ROAST' },
  bread: { color: '#b65323', name: 'OVEN' },
  phone: { color: '#22599f', name: 'REPAIR' },
  box: { color: '#4448ac', name: 'SUPPLY' },
  gift: { color: '#0a665f', name: 'GIFTS' },
};

export const ProductIcon = memo(function ProductIcon({ kind }: { kind: Product }) {
  switch (kind) {
    case 'pizza':
      return (
        <g transform="scale(1 .7)">
          <circle r="13" fill="#b8632b" />
          <circle cy="-2" r="13" fill="#f7c261" />
          <circle cy="-2" r="10.6" fill="#ff9235" />
          <path d="M-10 3L9 -7M-4 -12L4 8M-10 -7L10 3" stroke="#fff1af" strokeWidth="1.25" />
          {[
            [-6, -6],
            [1, -8],
            [7, -2],
            [-6, 2],
            [2, 4],
          ].map(([x, y]) => (
            <circle key={y} cx={x} cy={y} r="2.5" fill="#d83825" />
          ))}
          <path d="M0 0Q-2 -6 -5 -3Q-3 1 0 0" fill="#138441" />
        </g>
      );
    case 'flowers':
      return (
        <g>
          <path d="M-10 -2L2 12L9 -4Z" fill="#fae2b3" stroke="#b27b49" />
          <path d="M0 1Q-15 1 -12 -8Q-4 -9 0 1M1 1Q15 0 11 -10Q5 -8 1 1" fill="#318d50" />
          {['#ec256e', '#f57325', '#ad4fc2', '#e43656', '#ff6eb0'].map((c, i) => (
            <g
              key={i}
              transform={`translate(${(i % 3) * 6 - 6 + Math.floor(i / 3) * 2} ${-7 + Math.floor(i / 3) * 5})`}
            >
              <circle r="4.1" fill={c} />
              <circle r="1.4" fill="#fff8b6" />
            </g>
          ))}
          <path d="M-2 5H5" stroke="#c52466" strokeWidth="2" />
        </g>
      );
    case 'bicycle':
      return (
        <g strokeLinecap="round" strokeLinejoin="round">
          {[-8, 8].map((x) => (
            <circle key={x} cx={x} cy="3" r="5.7" stroke="#162f48" strokeWidth="2.4" fill="#b0e9f5" />
          ))}
          <path
            d="M-8 3L-4 -4L0 3H-8M0 3L6 -5L-4 -4M8 3L5 -8H9"
            fill="none"
            stroke="#ff6622"
            strokeWidth="2.3"
          />
          <path d="M-6 -6H-2 M5 -8H9" stroke="#18314c" strokeWidth="2" />
        </g>
      );
    case 'coffee':
      return (
        <g>
          <path d="M-9 -7L9 -10V7L-9 10Z" fill="#804221" />
          <path d="M-9 -7L-4 -10H9L-5 -6V9L-9 10Z" fill="#cb9760" />
          <path d="M-5 -4L9 -6V4L-5 6Z" fill="#fff0cc" />
          <ellipse cx="2" rx="3" ry="4" fill="#7f3a21" transform="rotate(25)" />
          <path d="M1 -3 Q3 -2 2 3" fill="none" stroke="#e2b965" />
        </g>
      );
    case 'bread':
      return (
        <g transform="rotate(-22)">
          <rect x="-12" y="-6" width="24" height="14" rx="6" fill="#c7682f" />
          <rect x="-12" y="-8" width="24" height="12" rx="6" fill="#ffac48" />
          <path d="M-8 -6L-4 0M-2 -7L2 -1M4 -7L8 -1" stroke="#ffe3a6" strokeWidth="2.7" />
        </g>
      );
    case 'phone':
      return (
        <g transform="rotate(22)">
          <rect x="-7" y="-11" width="14" height="22" rx="3" fill="#182d4c" />
          <rect x="-5" y="-9" width="10" height="16" rx="1.5" fill="#42d7db" />
          <path d="M-5 4L4 -9H-1L-5 -4Z" fill="#c9f5ff" />
          <circle r="1" cy="9" fill="#fff" />
        </g>
      );
    case 'box':
    case 'gift':
      return (
        <g>
          <path d="M-11 -5L0 -10L11 -5L0 0Z" fill={kind === 'box' ? '#ffca8a' : '#ff6248'} />
          <path d="M-11 -5V5L0 10V0Z" fill={kind === 'box' ? '#ca8443' : '#da3524'} />
          <path d="M11 -5V5L0 10V0Z" fill={kind === 'box' ? '#965827' : '#9d211d'} />
          <path d="M-6 7V-3L6 -8M-6 -8L6 -3V7" stroke="#ffeb9a" strokeWidth="2.7" fill="none" />
        </g>
      );
  }
});

export function FloorLighting({
  snapshot,
  config,
  night,
  project,
  reducedMotion,
}: {
  snapshot: SimulationSnapshot;
  config: ScenarioConfig;
  night: number;
  project: Project;
  reducedMotion: boolean;
}) {
  const id = useId().replace(/:/g, '');
  const pulse = reducedMotion ? 0.85 : 0.75 + 0.22 * Math.sin(snapshot.simSec * 0.05);
  const lastRestore = config.incidents.reduce((last, i) => {
    const end = (i.startMin + i.durationMin) * 60;
    return i.kind === 'power_outage' && end <= snapshot.simSec ? Math.max(last, end) : last;
  }, -Infinity);
  const restored = !snapshot.powerOut && snapshot.simSec - lastRestore < 100;
  const broken = config.layout.stations.filter((st) => snapshot.stations[st.id].failedUnits > 0);
  const early = snapshot.effectiveCutoffSec < config.cutoffMin * 60;
  const exit = project(22.8, 4.5, 4.65);
  const lights = snapshot.powerOut ? '#ff4e32' : restored ? '#65ffbb' : '#ffdc86';
  return (
    <g pointerEvents="none">
      <defs>
        <radialGradient id={id}>
          <stop stopColor={lights} stopOpacity=".95" />
          <stop stopColor={lights} offset="1" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect
        x="-900"
        y="-400"
        width="3000"
        height="1300"
        fill="#101b4e"
        opacity={snapshot.powerOut ? 0.59 : night * 0.14}
      />
      {Array.from({ length: 8 }, (_, i) => {
        const x = 242.56 + 79 * i + 42;
        const y = 62.36 + (x - 242.56) * 0.5 - 56;
        return (
          <g key={i} transform={`translate(${x} ${y})`} opacity={snapshot.powerOut ? pulse : 1}>
            <path
              d="M-7 0L-102 88Q-39 120 15 101L7 0Z"
              fill={lights}
              opacity={snapshot.powerOut ? 0.12 : 0.038 + 0.08 * night}
            />
            <ellipse
              cx="-43"
              cy="95"
              rx="75"
              ry="31"
              fill={`url(#${id})`}
              opacity={snapshot.powerOut ? 0.55 : 0.12 + night * 0.24}
            />
            <ellipse rx="46" ry="32" fill={`url(#${id})`} opacity={snapshot.powerOut ? 1 : night * 0.78} />
            <g transform="skewY(26.565)">
              <rect x="-15" y="-4" width="30" height="8" rx="3" fill="#17293d" />
              <rect
                x="-12"
                y="-2"
                width="24"
                height="4"
                rx="2"
                fill={snapshot.powerOut ? '#ff4924' : '#fff3a0'}
              />
            </g>
          </g>
        );
      })}
      {broken.map((st) => {
        const a = project(st.gridX + 0.5, st.gridY, 0.8);
        return (
          <g key={st.id} transform={`translate(${a.x} ${a.y})`}>
            <ellipse rx="35" ry="18" fill="#fe582b" opacity={pulse * 0.44} />
            {Array.from({ length: 8 }, (_, i) => {
              const u = (i / 8 + (reducedMotion ? 0 : snapshot.simSec / 74)) % 1;
              return (
                <circle
                  key={i}
                  cx={u * 43 + Math.sin(u * 12) * 6}
                  cy={-u * 98}
                  r={5 + 14 * u}
                  fill={i % 2 ? '#596175' : '#243455'}
                  opacity={(1 - u) * 0.78}
                />
              );
            })}
            <path d="M0 0L12 -17L9 -5L25 -10L11 0L17 8Z" fill="#ffcb3e" opacity={pulse} />
            <path d="M-6 -2L-15 -15M7 -11L9 -21M11 4L24 8" stroke="#ff7034" strokeWidth="3" opacity={pulse} />
          </g>
        );
      })}
      {early && !snapshot.cutoffReached && (
        <g transform={`translate(${exit.x} ${exit.y})`}>
          <rect
            x="-57"
            width="114"
            y="-11"
            height="22"
            rx="6"
            fill="#b92919"
            stroke="#fff"
            strokeWidth="1.5"
          />
          <text textAnchor="middle" fontSize="10.5" fontWeight="800" fill="white" y="4">
            Leaves in {formatDuration(snapshot.effectiveCutoffSec - snapshot.simSec)}
          </text>
        </g>
      )}
      {restored && (
        <g transform="translate(445 65)">
          <rect
            x="-74"
            y="-14"
            width="148"
            height="27"
            rx="8"
            fill="#007566"
            stroke="#a7ffe4"
            strokeWidth="1.6"
          />
          <text textAnchor="middle" fontSize="12" fontWeight="800" fill="white" y="4">
            Power restored
          </text>
        </g>
      )}
    </g>
  );
}

type WorkerPose = {
  gx: number;
  gy: number;
  stride: number;
  facing: number;
  moving: boolean;
  carrying: boolean;
};
export function workPose(
  x: number,
  y: number,
  slot: number,
  progress: number,
  busy: boolean,
  reduced: boolean
): WorkerPose {
  const lane = slot % 3;
  const homeX = x - 0.8 + lane * 0.88;
  const homeY = y - 0.69 - Math.floor(slot / 3) * 0.72;
  let gx = homeX;
  let gy = homeY;
  let moving = false;
  let facing = 1;
  let carrying = false;
  if (busy && !reduced) {
    // One round trip is bound to the station visit, so scrub and rewind restore the same pose.
    const points = [
      [0, homeX, homeY],
      [0.12, x - 1.66, y - 0.15],
      [0.235, x - 1.52 + lane * 0.27, y + 1.17],
      [0.33, x - 1.65, y - 0.15],
      [0.41, homeX, homeY],
      [0.71, homeX, homeY],
      [0.855, x + 1.64, y + 0.62],
      [1, homeX, homeY],
    ];
    for (let j = 1; j < points.length; j++) {
      const [start, a, b] = points[j - 1];
      const [end, c, d] = points[j];
      if (progress > end) continue;
      const u = (progress - start) / (end - start);
      gx = a + (c - a) * u;
      gy = b + (d - b) * u;
      moving = a !== c || b !== d;
      carrying = (progress >= 0.235 && progress < 0.41) || (progress > 0.71 && progress <= 0.855);
      facing = c - d < a - b ? -1 : 1;
      break;
    }
  }
  return { gx, gy, stride: moving ? Math.sin(progress * 12 * Math.PI) : 0, facing, moving, carrying };
}

const shirts = ['#009f89', '#1a71c2', '#da4430', '#25466d', '#7d49c2', '#b97512'];
const caps = ['#e13e2a', '#f7ad15', '#03776b', '#2675c7', '#fa692a', '#1e7657'];
const skin = ['#fdc18a', '#af6446', '#f1a873', '#d58a5a', '#8e5037'];
function Operator({
  x,
  y,
  facing,
  stride,
  uniform,
  idx,
  progress,
  busy,
  carrying,
  blocked,
  sick,
  reduced,
}: {
  x: number;
  y: number;
  facing: number;
  stride: number;
  uniform: number;
  idx: number;
  progress: number;
  busy: boolean;
  carrying: boolean;
  blocked: boolean;
  sick: boolean;
  reduced: boolean;
}) {
  const face = skin[(idx + 2 * uniform) % skin.length];
  const shirt = sick ? '#6c7e8c' : shirts[uniform % shirts.length];
  const cap = caps[uniform % caps.length];
  const reach = busy && !reduced ? Math.sin(progress * 10 * Math.PI) * 3 : 0;
  const step = stride * 3.9;
  return (
    <g transform={`translate(${x} ${y})`} pointerEvents="none">
      <ellipse rx="12" ry="5" fill="#0d2535" opacity=".26" />
      <g transform={`scale(${facing} 1)`} strokeLinecap="round" strokeLinejoin="round">
        {[-1, 1].map((sign) => (
          <g key={sign} transform={`translate(${sign * (3.3 + step)} ${Math.min(0, sign * step)})`}>
            <path d={`M${-sign * step} -11L0 -2`} stroke="#162842" strokeWidth="4.6" />
            <path d="M-1 -1H2" stroke="#0e1f33" strokeWidth="4" />
          </g>
        ))}
        <g transform={`translate(0 ${-Math.abs(step) * 0.52})`}>
          <path
            d="M-7 -8L-6 -23Q0 -26 6 -23L7 -8Q1 -5 -7 -8Z"
            fill={shirt}
            stroke="#173752"
            strokeWidth="1.1"
          />
          <path d="M-5 -20L-4 -12H4L5 -20" stroke="#ffe575" strokeWidth="2" fill="none" />
          <rect x="-3" y="-17" width="6" height="3" rx="1" fill="#fff" />
          {[-1, 1].map((sign) => {
            const dx = sign * (carrying ? 7 : 9) + (carrying ? 5 : reach + step);
            const dy = -11 + sign * step * 0.75 + (carrying ? -2 : reach);
            return (
              <g key={sign}>
                <path d={`M${sign * 6} -20L${dx} ${dy}`} stroke={shirt} strokeWidth="4.5" />
                <circle cx={dx} cy={dy} r="2.35" fill={face} stroke="#7e5547" strokeWidth=".65" />
              </g>
            );
          })}
          <ellipse cx=".8" cy="-28" rx="7.1" ry="7.4" fill={face} stroke="#192c44" strokeWidth="1" />
          <path d="M-6 -30L-5 -26H-3V-29L6 -30Z" fill="#35291d" />
          <circle cx="1.7" cy="-27" r="1.1" fill="#192338" />
          <circle cx="5.7" cy="-27" r="1" fill="#192338" />
          <path d="M-8 -30Q-6 -40 1 -38Q7 -38 8 -31L10 -30Z" fill={cap} stroke="#16364a" strokeWidth=".9" />
          <path d="M-7 -30H10" stroke="#fff5de" strokeWidth="2.8" />
          <circle cx="-1" cy="-38" r="2.8" fill="#fff8ed" />
          {sick && (
            <g>
              <rect x="-5" y="-50" width="11" height="11" rx="2" fill="#fff" />
              <path d="M-3 -44.5H4M.5 -48V-41" stroke="#d93622" strokeWidth="2.8" />
            </g>
          )}
        </g>
      </g>
      {busy && (
        <g transform="translate(11 -37)">
          <circle r={5.8} fill="#fff" stroke="#0c705b" strokeWidth={1.2} />
          <circle
            r={3.4}
            fill="none"
            stroke="#0ba782"
            strokeWidth="2.8"
            strokeDasharray={`${progress * 21.36} 22`}
            transform="rotate(-90)"
          />
        </g>
      )}
      {blocked && (
        <g transform="translate(0 -50)">
          <rect x="-23" y="-7" width="46" height="14" rx="4" fill="#944306" stroke="white" />
          <text textAnchor="middle" fontSize="8.3" y="3" fontWeight="700" fill="white">
            Idle
          </text>
        </g>
      )}
    </g>
  );
}

function walk(from: Point, to: Point, p: number) {
  const t = Math.min(1, Math.max(0, p));
  const dy = Math.sin(Math.PI * t) * 18;
  return {
    x: from.x * (1 - t) + to.x * t,
    y: from.y * (1 - t) + to.y * t + dy,
    facing: from.x > to.x ? -1 : 1,
    stride: Math.sin(t * 20 * Math.PI),
  };
}

export function FloorCrew({
  config,
  snapshot,
  project,
  liveOnly,
  reducedMotion,
}: {
  config: ScenarioConfig;
  snapshot: SimulationSnapshot;
  project: Project;
  liveOnly: boolean;
  reducedMotion: boolean;
}) {
  const crew = [];
  const elapsed = snapshot.simSec;
  const stations = config.layout.stations;
  for (const [index, st] of stations.entries()) {
    const status = snapshot.stations[st.id];
    const transfer = config.interventions.find(
      (i) =>
        i.kind === 'reassign_staff' &&
        i.targetStationId === st.id &&
        elapsed >= i.effectiveSec &&
        elapsed < i.effectiveSec + 60
    );
    const origin = transfer && stations.find((o) => o.id === transfer.sourceStationId);
    const illness = config.incidents.find(
      (i) =>
        i.kind === 'workforce_illness' &&
        i.targetStationId === st.id &&
        elapsed >= i.startMin * 60 &&
        elapsed < (i.startMin + i.durationMin) * 60
    );
    const total = status.workers + Math.min(st.workers, status.sickWorkers);
    for (let idx = 0; idx < total; idx++) {
      const slot = status.activeSlots[idx];
      const sick = idx >= status.workers;
      const busy = !sick && !!slot?.parcelId && !status.powerOut;
      const blocked =
        !liveOnly &&
        !sick &&
        idx >= status.effectiveServers &&
        status.queuedIds.length > 0 &&
        !status.powerOut;
      const progress = slot?.progress ?? 0;
      const pose = workPose(st.gridX, st.gridY, idx, progress, busy, reducedMotion);
      const base = project(pose.gx, pose.gy, 0.1);
      let coords = { ...base, stride: pose.stride, facing: pose.facing };
      let relocating = false;
      if (sick && illness) {
        const since = elapsed - illness.startMin * 60;
        if (reducedMotion || since > 84) continue;
        coords = walk(base, project(0, 4.25), since / 84);
        relocating = true;
      } else if (origin && transfer && idx >= status.workers - transfer.delta && !reducedMotion) {
        coords = walk(
          project(origin.gridX, origin.gridY - 0.7),
          base,
          (elapsed - transfer.effectiveSec) / 60
        );
        relocating = true;
      }
      crew.push({
        depth: coords.y,
        element: (
          <Operator
            key={st.id + '-' + idx}
            {...coords}
            uniform={index}
            idx={idx}
            progress={progress}
            busy={busy && !relocating}
            carrying={pose.carrying && !relocating}
            blocked={blocked && !relocating}
            sick={sick}
            reduced={reducedMotion}
          />
        ),
      });
    }
  }
  return <g pointerEvents="none">{crew.sort((a, b) => a.depth - b.depth).map((c) => c.element)}</g>;
}
