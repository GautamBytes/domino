import { memo, useId } from 'react';
import type { FacilityTheme } from '../domain/types';

function Fir({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path d="M-15 -2 L25 -13 L62 -6 L17 6 Q-8 12 -15 -2Z" fill="#739fc3" opacity=".29" />
      <ellipse rx="20" ry="8" fill="#f4fbff" />
      <ellipse rx="9" ry="4" fill="#aac6e1" />
      <path d="M-3 0 V-19 H3 V0Z" fill="#604439" />
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(0 ${-9 - i * 17}) scale(${1 - i * 0.18})`}>
          <path d="M0 -43 L-24 0 Q-4 13 24 0Z" fill="#14625f" />
          <path d="M0 -43 L0 6 L12 4 L24 0Z" fill="#0e4454" />
          <path d="M0 -46 L-22 -6 L-11 -7 L-5 -3 L5 -7 L11 -3 L21 -7Z" fill="#f8fdff" />
          <path d="M0 -46 L5 -7 L11 -3 L21 -7Z" fill="#aecfe6" />
        </g>
      ))}
    </g>
  );
}

function Cabin({
  x,
  y,
  paint,
  mirrored = false,
}: {
  x: number;
  y: number;
  paint: string;
  mirrored?: boolean;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${mirrored ? -1 : 1} 1)`}>
      <path fill="#8caec9" opacity=".42" d="M0 0 L90 -45 L132 -33 L42 14Z" />
      <path fill="#29506b" d="M-53 -59 L-53 -19 L-5 6 L-5 -34Z" />
      <path fill={paint} d="M-5 -35 L-5 6 L47 -20 L47 -57 L21 -75Z" />
      <path fill="#2f4159" d="M-61 -52 L-6 -25 L25 -65 L-31 -91Z" />
      <path fill="#b4cede" d="M-61 -57 L-6 -30 L25 -70 L-31 -96Z" />
      <path fill="#fff" d="M-63 -61 L-8 -34 L25 -73 L-29 -99Z" />
      <path d="M-7 -32 L25 -72 L51 -60" stroke="#f6fdff" strokeWidth="6" fill="none" strokeLinejoin="round" />
      <path fill="#1a364a" d="M14 -3 V-27 L29 -34 V-11Z" />
      {[-45, -23].map((o) => (
        <g key={o} transform={`translate(${o} ${o * 0.5 - 20}) skewY(26.565)`}>
          <rect width="11" height="13" fill="#ffc561" />
          <path d="M-2 13 H13" stroke="#fff" strokeWidth="3" />
          <path d="M5 0 V13 M0 6 H11" stroke="#63463b" strokeWidth="1.3" />
        </g>
      ))}
      <circle cx="23" cy="-46" r="6" fill="#ffca67" stroke="#fff" strokeWidth="2" />
      <path d="M-20 -79 V-98 H-9 V-74Z" fill="#865252" />
      <path d="M-22 -98 H-7" stroke="white" strokeWidth="5" />
      <g fill="white" opacity=".7">
        <circle cx="-15" cy="-107" r="4" />
        <circle cx="-11" cy="-117" r="6" />
        <circle cx="0" cy="-127" r="8" />
      </g>
    </g>
  );
}

function Lamp({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M-3 0 L42 -12 L44 -10 L3 2Z" fill="#85aec9" opacity=".55" />
      <ellipse rx="7" ry="3.5" fill="#29465b" />
      <path d="M0 0 V-39" stroke="#315368" strokeWidth="3.6" />
      <path d="M0 -37 V-50" stroke="#ff970c" strokeWidth="9" strokeLinecap="round" />
      <path d="M0 -38 V-49" stroke="#fff8b5" strokeWidth="6" strokeLinecap="round" />
      <path d="M-8 -51 L0 -58 L8 -51 V-49 H-8Z" fill="#20485d" />
      <circle cy="-44" r="17" fill="#ffce50" opacity=".18" />
    </g>
  );
}

const groves = [
  [326, -154],
  [354, -124],
  [437, -93],
  [495, -109],
  [541, -81],
  [597, -106],
  [611, -63],
  [650, -48],
  [704, -32],
  [756, -31],
  [871, 32],
  [941, 65],
  [1041, 95],
  [83, 561],
  [112, 559],
  [170, 581],
  [242, 641],
  [280, 655],
  [430, 659],
  [512, 676],
  [-195, 71],
  [-158, 38],
  [-129, 91],
  [-106, 63],
  [-62, 103],
  [-28, 72],
  [15, 92],
  [44, 128],
  [74, 94],
  [354, 32],
  [407, 59],
  [445, 22],
  [487, 74],
  [532, 90],
  [576, 62],
  [634, 107],
  [731, 63],
  [745, 104],
  [778, 99],
  [806, 105],
  [849, 122],
  [900, 146],
  [952, 199],
  [998, 160],
  [1054, 151],
  [1102, 192],
  [-267, 285],
  [-225, 258],
  [-200, 314],
  [-150, 335],
  [-104, 303],
  [-77, 349],
  [-46, 330],
  [6, 349],
  [32, 370],
  [58, 347],
  [83, 384],
  [169, 452],
  [191, 426],
  [314, 526],
  [352, 559],
  [388, 585],
  [437, 599],
  [476, 628],
  [519, 675],
  [561, 710],
  [612, 758],
  [935, 320],
  [976, 330],
  [997, 373],
  [1062, 350],
  [1102, 390],
  [1150, 344],
  [1202, 362],
  [1244, 398],
  [1287, 402],
];

export const WinterDistrict = memo(function WinterDistrict({ theme }: { theme: FacilityTheme }) {
  const id = useId().replace(/:/g, '');
  const lab = theme === 'repair-lab';
  const warm = theme === 'artisan-bakery';
  const shade = warm ? '#eedaca' : lab ? '#adced9' : '#afcfea';
  return (
    <g pointerEvents="none">
      <defs>
        <radialGradient id={id} cx="48%" cy="62%" r="70%">
          <stop stopColor="#f7fcff" />
          <stop offset=".68" stopColor={warm ? '#ffe9da' : '#dceefa'} />
          <stop offset="1" stopColor={shade} />
        </radialGradient>
      </defs>
      <rect x="-780" y="-260" width="2600" height="1080" fill={`url(#${id})`} />
      <path
        fill={shade}
        opacity=".42"
        d="M-600 228 L0 44L211 0L368 74L592 2Q812 -29 1300 165L1700 -40V-440H-660Z"
      />
      <path
        d="M-860 -169L14 268L458 490L1560 1041 M-245 -360L1760 643"
        stroke="#f8fcff"
        strokeWidth="90"
        fill="none"
      />
      <path
        d="M-860 -169L14 268L458 490L1560 1041 M-245 -360L1760 643"
        stroke="#a5c5dc"
        strokeWidth="69"
        fill="none"
      />
      <path
        d="M-860 -169L14 268L458 490L1560 1041 M-245 -360L1760 643"
        stroke="#7398b4"
        strokeWidth="51"
        fill="none"
      />
      <path
        d="M-860 -169L14 268L458 490L1560 1041 M-245 -360L1760 643"
        stroke="#eff8ff"
        strokeDasharray="23 14"
        strokeWidth="2.5"
        fill="none"
      />
      {Array.from({ length: 220 }, (_, i) => (
        <ellipse
          key={i}
          cx={((i * 351.73) % 1700) - 370}
          cy={(i * 158.9) % 590}
          rx={2 + (i % 5)}
          ry={1 + (i % 2)}
          opacity=".58"
          fill={i % 4 ? 'white' : '#95b7d3'}
        />
      ))}
      {groves.map(([x, y], i) => (
        <Fir key={i} x={x} y={y} scale={0.62 + ((i * 3361) % 88) / 96} />
      ))}
      <Cabin x={797} y={32} paint="#286574" />
      <Cabin x={384} y={-127} paint="#bc4c39" />
      <Cabin x={312} y={633} paint="#bd5433" mirrored />
      <Cabin x={641} y={158} paint={warm ? '#b26238' : '#c4423c'} />
      <Cabin x={-91} y={143} paint="#377997" mirrored />
      <Cabin x={126} y={442} paint="#bf473a" mirrored />
      <Cabin x={941} y={156} paint="#17675c" />
      <Cabin x={1165} y={473} paint="#517590" />
      <Cabin x={-270} y={402} paint="#b14c46" mirrored />
      <Fir x={53} y={448} scale={1.42} />
      <Fir x={88} y={462} scale={0.94} />
      <Fir x={215} y={486} scale={1.55} />
      <Fir x={275} y={546} scale={1.25} />
      <Fir x={254} y={509} scale={0.88} />
      <Fir x={735} y={204} scale={1.14} />
      <Fir x={582} y={133} scale={0.98} />
      <Fir x={1002} y={173} scale={1.45} />
      <Lamp x={-43} y={193} />
      <Lamp x={184} y={313} />
      <Lamp x={354} y={403} />
      <Lamp x={824} y={241} />
      <Lamp x={528} y={90} />
    </g>
  );
});

export function YardLift({ time }: { time: number }) {
  const x = 340 + Math.sin(time * 0.005) * 105;
  return (
    <g
      transform={`translate(${x} ${x * 0.5 + 258}) scale(${Math.cos(time * 0.005) > 0 ? 1 : -1} 1)`}
      pointerEvents="none"
    >
      <ellipse rx="36" ry="11" fill="#1e425c" opacity=".3" />
      <path d="M-16 -13 L-3 -20 L19 -9 L4 -2Z" fill="#ffd249" />
      <path d="M-16 -13 V-1 L4 9 V-2Z" fill="#ff9824" />
      <path d="M4 -2 L19 -9 V2 L4 9Z" fill="#c86017" />
      <path
        d="M-11 -11 V-29 L5 -21 V-3 M8 6 V-24 M19 2 V-30"
        fill="none"
        stroke="#123954"
        strokeWidth="2.6"
      />
      <path d="M-14 -30 L0 -37 L18 -28 L5 -21Z" fill="#ffc92d" />
      <path d="M9 3 L28 13 M20 -2 L39 8" stroke="#27445c" strokeWidth="2" />
      <path d="M13 -10 L24 -16 L38 -9 L26 -3Z" fill="#ffe2aa" />
      <path d="M13 -10V5L26 12V-3Z" fill="#dc9453" />
      <path d="M26 -3V12L38 6V-9Z" fill="#aa5c2f" />
      <path d="M18 -13 L32 -6V8" stroke="#fff1bb" strokeWidth="3" fill="none" />
      {[-12, 3].map((i) => (
        <g key={i} transform={`translate(${i} ${i * 0.5 + 6})`}>
          <ellipse rx="5" ry="6" fill="#112e45" />
          <circle r="2.2" fill="#b4cee3" />
        </g>
      ))}
      <path d="M-7 -15V-10L0 -7V-15Z" fill="#e9642e" />
      <circle cx="-4" cy="-19" r="4" fill="#ecb589" />
      <path d="M-9 -19 Q-9 -28 1 -20Z" fill="#203d53" />
    </g>
  );
}

export function nightLevel(clockMinutes: number) {
  const t = ((clockMinutes % 1440) + 1440) % 1440;
  return Math.min(1, Math.max(0, (t - 885) / 75, (480 - t) / 120));
}

function RoadVan({ x, front = false, viral = false }: { x: number; front?: boolean; viral?: boolean }) {
  const y = x * 0.5 + (front ? 271 : -244);
  const cabin = viral ? '#ed477c' : '#e77a22';
  return (
    <g transform={`translate(${x} ${y})`} pointerEvents="none">
      <path d="M-51 -18 L16 16 L51 1 L-17 -31Z" fill="#112753" opacity=".45" />
      <path d="M-51 -48 L-1 -23 V9 L-51 -16Z" fill={viral ? '#b62877' : '#eff8ff'} />
      <path d="M-51 -48 L-23 -62 L26 -37 L-1 -23Z" fill={viral ? '#f697ca' : '#fff'} />
      <path d="M-1 -23L26 -37V-5L-1 9Z" fill="#68849b" />
      <path d="M1 -15L23 -4V20L1 9Z" fill={cabin} />
      <path d="M1 -15L28 -28L49 -17L23 -4Z" fill="#ffd272" />
      <path d="M23 -4L49 -17V7L23 20Z" fill={viral ? '#853057' : '#8d422d'} />
      <path d="M26 -3L46 -13V-3L26 7ZM5 -10L19 -3V6L5 -1Z" fill="#1b3455" />
      <path d="M26 14L32 11M40 7L46 4" stroke="#fff9c0" strokeWidth="3" />
      <path d="M26 14L46 4L111 26L70 47Z" fill="#fff6bd" opacity=".3" />
      {[-41, -9, 12].map((dx) => (
        <g key={dx} transform={`translate(${dx} ${dx * 0.5 + 9}) skewY(26.56)`}>
          <circle r={6.5} fill="#183048" />
          <circle r={3.6} fill="#879eb7" />
        </g>
      ))}
      <text
        transform="translate(-45 -25) skewY(26.565)"
        fill={viral ? 'white' : '#16324b'}
        fontWeight="900"
        fontSize={viral ? 17 : 10}
      >
        {viral ? '10×' : 'CARGO'}
      </text>
    </g>
  );
}

const cabinLights = [
  [641, 158, 1],
  [-91, 143, -1],
  [126, 442, -1],
  [941, 156, 1],
  [1165, 473, 1],
  [-270, 402, -1],
];
const lampLights = [
  [-43, 193],
  [184, 313],
  [354, 403],
  [824, 241],
  [528, 90],
];
export function DistrictLights({
  night,
  time,
  viral,
  snowing,
}: {
  night: number;
  time: number;
  viral: boolean;
  snowing: boolean;
}) {
  const glow = useId().replace(/:/g, '');
  return (
    <g pointerEvents="none">
      <defs>
        <radialGradient id={glow}>
          <stop stopColor="#ffdf68" stopOpacity=".87" />
          <stop offset=".43" stopColor="#ff953d" stopOpacity=".28" />
          <stop offset="1" stopColor="#ff703d" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect x="-700" y="-450" width="2300" height="1380" fill="#192254" opacity={0.03 + night * 0.56} />
      <g opacity={0.35 + night * 0.65}>
        {cabinLights.map(([x, y, direction]) => (
          <g key={x} transform={`translate(${x} ${y}) scale(${direction} 1)`}>
            <ellipse cx={-30} cy={-32} rx={42} ry={40} fill={`url(#${glow})`} />
            <circle cx="23" cy="-46" r="5" fill="#fff2a4" />
            {[-45, -23].map((dx) => (
              <g key={dx} transform={`translate(${dx} ${dx * 0.5 - 20}) skewY(26.565)`}>
                <rect width="11" height="13" fill="#ffef87" />
                <path d="M5 0V13M0 6H11" stroke="#83422d" strokeWidth="1.4" />
              </g>
            ))}
            {[0, 1, 2, 3].map((i) => {
              const t = (time * 0.005 + i * 0.25) % 1;
              return (
                <circle
                  key={i}
                  cx={-15 + t * 25}
                  cy={-104 - 45 * t}
                  r={3 + 8 * t}
                  fill="#fff"
                  opacity={0.45 * (1 - t)}
                />
              );
            })}
          </g>
        ))}
        {lampLights.map(([x, y]) => (
          <g key={x} transform={`translate(${x} ${y - 44})`}>
            <ellipse cy={44} rx={57} ry={24} fill={`url(#${glow})`} opacity=".53" />
            <path d="M-3 2L-28 44Q0 57 28 44L3 2Z" fill="#ffd34e" opacity=".16" />
            <circle r={37} fill={`url(#${glow})`} />
            <rect x={-3} y={-6} rx={3} width={6} height={12} fill="#fff6bb" />
          </g>
        ))}
      </g>
      <RoadVan x={((time * 1.7 + 320) % 1860) - 240} />
      {viral &&
        [0, 1, 2, 3].map((i) => <RoadVan key={i} x={((time * 2 + 405 * i) % 1620) - 270} front viral />)}
      {snowing && (
        <path d="M-520 -10L820 660M295 -90L1460 490" stroke="#fff" strokeWidth="52" opacity=".27" />
      )}
    </g>
  );
}

export function Snowfall({ time, heavy }: { time: number; heavy: boolean }) {
  return (
    <g pointerEvents="none">
      {heavy && <rect x="-700" y="-420" width="2300" height="1350" fill="#b3e4ff" opacity=".18" />}
      {[0, 1, 2].map((layer) => {
        const n = heavy ? 85 : 31;
        const speed = (heavy ? 1.3 : 0.28) * (1 + layer * 0.85);
        return (
          <g key={layer} opacity={heavy ? 0.86 : 0.6}>
            {Array.from({ length: n }, (_, i) => {
              const u = i + layer * 97;
              const y = ((u * 413.52 + time * speed) % 792) - 140;
              const x = ((u * 721.12 + (heavy ? y * 1.1 : 10 * Math.sin(y * 0.024 + u)) + 1900) % 1850) - 420;
              return heavy ? (
                <path
                  key={i}
                  d={`M${x} ${y}l${layer * 6 + 2} ${layer * 5 + 2}`}
                  stroke="#fff"
                  strokeLinecap="round"
                  strokeWidth={layer + 0.8}
                />
              ) : (
                <circle key={i} cx={x} cy={y} r={layer * 0.76 + 0.6} fill="#fff" />
              );
            })}
          </g>
        );
      })}
    </g>
  );
}
