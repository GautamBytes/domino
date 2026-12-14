import { WinterDistrict, DistrictLights, Snowfall, YardLift, nightLevel } from './WinterDistrict';
import { FloorCrew, FloorLighting, workPose, productFor, ProductIcon, productStyles } from './WorkshopLife';
import React, { memo, useMemo, useState, useRef, useLayoutEffect } from 'react';
import { ZoomIn, ZoomOut, Focus, RotateCcw } from 'lucide-react';
import { formatDuration, formatSimClock } from '../domain/engine';
import type {
  FacilityLayout,
  FacilityTheme,
  LiveParcelState,
  SimulationResult,
  SimulationSnapshot,
  StationNode,
} from '../domain/types';

interface IsometricShopProps {
  title: string;
  subtitle?: string;
  badge?: string;
  badgeTone?: 'amber' | 'pine' | 'crimson' | 'slate';
  result: SimulationResult;
  snapshot: SimulationSnapshot;
  selectedGiftId: string | null;
  onSelectGift: (giftId: string) => void;
  following?: boolean;
  hero?: boolean;
  spoilerFree?: boolean;
  hideOutcome?: boolean;
  reducedMotion?: boolean;
  branchPointSec?: number | null;
}

const ORIGIN_X = 250;
const ORIGIN_Y = 76;
const TILE_W = 24.8;
const TILE_H = 12.4;
const Z_SCALE = 18.5;

function iso(gx: number, gy: number, gz = 0): { x: number; y: number } {
  return {
    x: ORIGIN_X + (gx - gy) * TILE_W,
    y: ORIGIN_Y + (gx + gy) * TILE_H - gz * Z_SCALE,
  };
}

function pts(coords: Array<{ x: number; y: number }>): string {
  return coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
}

const THEME_PALETTE: Record<
  FacilityTheme,
  {
    bgFrom: string;
    bgTo: string;
    floorTop: string;
    floorLeft: string;
    floorRight: string;
    backWall: string;
    sideWall: string;
    trim: string;
    beltTop: string;
    railTop: string;
    windowFill: string;
    truckBody: string;
    truckCab: string;
    truckStripe: string;
  }
> = {
  'holiday-fulfilment': {
    bgFrom: '#CFE4F4',
    bgTo: '#EDF6FF',
    floorTop: '#F9EBCE',
    floorLeft: '#49748B',
    floorRight: '#285570',
    backWall: '#4A819A',
    sideWall: '#365975',
    trim: '#193F57',
    beltTop: '#173B54',
    railTop: '#FF932F',
    windowFill: '#B5EEFF',
    truckBody: '#FFF8EC',
    truckCab: '#D2442B',
    truckStripe: '#D73D29',
  },
  'artisan-bakery': {
    bgFrom: '#EAD9C2',
    bgTo: '#F7EFE2',
    floorTop: '#F5E9D6',
    floorLeft: '#C9AA85',
    floorRight: '#AA8A64',
    backWall: '#EBD4B9',
    sideWall: '#E0C6A7',
    trim: '#7C4A2B',
    beltTop: '#5E4B3C',
    railTop: '#D49A42',
    windowFill: '#F4E5C8',
    truckBody: '#FFF9EC',
    truckCab: '#B3532B',
    truckStripe: '#C68122',
  },
  'repair-lab': {
    bgFrom: '#DCE4EB',
    bgTo: '#EDF2F6',
    floorTop: '#E9EFF4',
    floorLeft: '#B1C0CC',
    floorRight: '#92A3B2',
    backWall: '#DCE5ED',
    sideWall: '#CED9E3',
    trim: '#3D5263',
    beltTop: '#2E3B46',
    railTop: '#35A2B8',
    windowFill: '#D4EAF4',
    truckBody: '#F4F7FA',
    truckCab: '#2B567A',
    truckStripe: '#2998AD',
  },
};

function IsoBox({
  gx,
  gy,
  gz = 0,
  dx,
  dy,
  dz,
  top,
  left,
  right,
  stroke = 'rgba(23,33,38,0.24)',
  strokeWidth = 0.75,
}: {
  gx: number;
  gy: number;
  gz?: number;
  dx: number;
  dy: number;
  dz: number;
  top: string;
  left: string;
  right: string;
  stroke?: string;
  strokeWidth?: number;
}) {
  const t0 = iso(gx, gy, gz + dz);
  const t1 = iso(gx + dx, gy, gz + dz);
  const t2 = iso(gx + dx, gy + dy, gz + dz);
  const t3 = iso(gx, gy + dy, gz + dz);
  const b1 = iso(gx + dx, gy, gz);
  const b2 = iso(gx + dx, gy + dy, gz);
  const b3 = iso(gx, gy + dy, gz);

  return (
    <g>
      <polygon points={pts([t3, t2, b2, b3])} fill={left} stroke={stroke} strokeWidth={strokeWidth} />
      <polygon points={pts([t1, t2, b2, b1])} fill={right} stroke={stroke} strokeWidth={strokeWidth} />
      <polygon points={pts([t0, t1, t2, t3])} fill={top} stroke={stroke} strokeWidth={strokeWidth} />
    </g>
  );
}

function getStationPos(layout: FacilityLayout, stationId: string): StationNode {
  return layout.stations.find((s) => s.id === stationId) ?? layout.stations[0];
}

function getParcelGridPos(
  p: LiveParcelState,
  layout: FacilityLayout,
  reducedMotion: boolean
): { gx: number; gy: number; gz: number } {
  const entry = getStationPos(layout, layout.entryStationId);
  const exit = getStationPos(layout, layout.exitStationId);

  if (p.phase === 'conveyor-in') {
    return {
      gx: 0.3 + p.progress * (entry.gridX - 1.1),
      gy: entry.gridY + 0.8,
      gz: 0.5,
    };
  }
  if (p.phase === 'queued' && p.stationId) {
    const st = getStationPos(layout, p.stationId);
    const visualIdx = Math.min(p.queuePosition, 23);
    const col = visualIdx % 4;
    const row = Math.floor(visualIdx / 4) % 3;
    const stack = Math.floor(visualIdx / 12);
    const qBaseY = st.gridY < 4.5 ? st.gridY + 1.55 : st.gridY + 1.35;
    return {
      gx: st.gridX - 1.2 + col * 0.64,
      gy: Math.min(8.6, qBaseY + row * 0.62),
      gz: 0.04 + stack * 0.48,
    };
  }
  if (p.phase === 'processing' && p.stationId) {
    const st = getStationPos(layout, p.stationId);
    const slotOffset = (p.workerSlot ?? 0) % 3;
    const carrier = workPose(st.gridX, st.gridY, p.workerSlot ?? 0, p.progress, true, reducedMotion);
    if (carrier.carrying)
      return {
        gx: carrier.gx - 0.12 + carrier.facing * 0.13,
        gy: carrier.gy - 0.12 - carrier.facing * 0.13,
        gz: 0.65,
      };
    if (p.progress < 0.235 && !reducedMotion)
      return { gx: st.gridX - 1.4 + slotOffset * 0.25, gy: st.gridY + 1.27, gz: 0.05 };
    if (p.progress > 0.855 && !reducedMotion) return { gx: st.gridX + 0.82, gy: st.gridY + 0.62, gz: 0.51 };
    return {
      gx: st.gridX - 0.6 + slotOffset * 0.68,
      gy: st.gridY + 0.12,
      gz: 0.86,
    };
  }
  if (p.phase === 'conveyor-between' && p.fromStation && p.toStation) {
    const a = getStationPos(layout, p.fromStation);
    const b = getStationPos(layout, p.toStation);
    return {
      gx: a.gridX + 0.8 + (b.gridX - a.gridX - 1.5) * p.progress,
      gy: a.gridY + 0.8 + (b.gridY - a.gridY) * p.progress,
      gz: 0.5,
    };
  }
  if (p.phase === 'conveyor-out') {
    return {
      gx: exit.gridX + 0.9 + p.progress * (21.6 - exit.gridX),
      gy: exit.gridY + 0.7 + (4.4 - (exit.gridY + 0.7)) * p.progress,
      gz: 0.5,
    };
  }
  if (p.phase === 'stranded') {
    const slot = p.index % 12;
    const col = slot % 3;
    const row = Math.floor(slot / 3) % 2;
    const stack = Math.floor(slot / 6);
    return {
      gx: 20.5 + col * 0.64,
      gy: 6.3 + row * 0.64,
      gz: 0.04 + stack * 0.48,
    };
  }
  return { gx: 22.8, gy: 4.5, gz: 0.6 };
}

function StationMachinery({
  st,
  effectiveUnits,
  failedUnits,
  activeSlots,
  powerOut,
  spoilerFree,
  backedUp,
}: {
  st: StationNode;
  effectiveUnits: number;
  failedUnits: number;
  activeSlots: Array<{ slot: number; parcelId: string | null; progress: number }>;
  powerOut: boolean;
  spoilerFree: boolean;
  backedUp: boolean;
}) {
  const gx = st.gridX - 1.45;
  const gy = st.gridY - 0.55;
  const units = Math.min(4, Math.max(1, effectiveUnits + failedUnits));

  const benchColors: Record<StationNode['archetype'], [string, string, string]> = {
    shelf: ['#D9BC92', '#BA9A6E', '#9C7E57'],
    bench: ['#E1C69D', '#C2A276', '#A28359'],
    printer: ['#CFD7DC', '#AAB6BD', '#87959E'],
    dock: ['#BAC5CA', '#94A1A8', '#77858D'],
    mixer: ['#DFE5EA', '#BDC8D0', '#97A5B0'],
    oven: ['#C67754', '#A55B3B', '#844429'],
    counter: ['#F4EFE8', '#DCD4C8', '#BEB4A6'],
    triage: ['#C8D7E0', '#A2B6C2', '#8299A7'],
    repair: ['#B9C9D6', '#92A8B8', '#738A9B'],
    qa: ['#CBE0D8', '#A5C2B7', '#83A397'],
  };
  const [top, left, right] = benchColors[st.archetype];

  return (
    <g pointerEvents="none">
      {/* Ground contact shadow */}
      <polygon
        points={pts([
          iso(gx - 0.1, gy + 0.1, 0.02),
          iso(gx + 3.1, gy + 0.1, 0.02),
          iso(gx + 3.1, gy + 1.45, 0.02),
          iso(gx - 0.1, gy + 1.45, 0.02),
        ])}
        fill="#172126"
        opacity={0.14}
      />

      {/* Station workbench / body */}
      <IsoBox gx={gx} gy={gy} gz={0} dx={3.0} dy={1.28} dz={0.76} top={top} left={left} right={right} />

      {(() => {
        const front = iso(gx, gy + 1.28, 0.75);
        return (
          <g transform={`translate(${front.x} ${front.y}) skewY(26.565)`}>
            <rect x={0} y={0} width={74.4} height={14} fill="#1a3c55" />
            <rect width={74.4} height={2.5} fill="#f6af2a" />
            {[4, 28, 52].map((x, i) => (
              <g key={x} transform={`translate(${x} 4)`}>
                <rect width={19} height={8} rx={1} fill="#526c82" />
                <path d="M4 3H15M4 5H15" stroke="#26485f" strokeWidth={1.1} />
                <circle
                  cx={2}
                  cy={2}
                  r={1}
                  fill={powerOut ? '#13283d' : activeSlots[i]?.parcelId ? '#4df4ae' : '#f7b956'}
                />
              </g>
            ))}
          </g>
        );
      })()}
      {st.archetype === 'dock' && (
        <>
          <IsoBox
            gx={gx + 2.55}
            gy={gy + 0.26}
            gz={0.77}
            dx={0.32}
            dy={0.3}
            dz={0.9}
            top="#fff4ce"
            left="#16445a"
            right="#102642"
          />
          <IsoBox
            gx={gx + 2.46}
            gy={gy + 0.31}
            gz={1.17}
            dx={0.46}
            dy={0.28}
            dz={0.4}
            top="#143644"
            left={powerOut ? '#07122b' : '#44f7c9'}
            right="#102642"
          />
        </>
      )}
      {st.archetype === 'shelf' &&
        [0, 1, 2].map((i) => (
          <IsoBox
            key={i}
            gx={gx + 0.1}
            gy={gy + 0.12 + i * 0.39}
            gz={0.77}
            dx={0.48}
            dy={0.35}
            dz={i === 0 ? 0.64 : 0.4}
            top="#ffdca0"
            left="#e8993a"
            right="#bc6633"
          />
        ))}

      {st.archetype === 'printer' &&
        Array.from({ length: units }).map((_, idx) => {
          const px = gx + 0.25 + idx * 0.72;
          const isFailed = idx >= effectiveUnits && failedUnits > 0;
          const slot = activeSlots[idx];
          const busy = Boolean(slot?.parcelId) && !powerOut && !isFailed;
          const ticketOut = busy ? 0.14 + (slot?.progress ?? 0) * 0.24 : 0.06;
          const lamp = iso(px + 0.52, gy + 0.82, 1.38);
          return (
            <g key={`pr-${idx}`}>
              <IsoBox
                gx={px}
                gy={gy + 0.14}
                gz={0.76}
                dx={0.6}
                dy={0.74}
                dz={0.64}
                top={isFailed ? '#7A2B24' : '#2B3841'}
                left={isFailed ? '#591D18' : '#1D272E'}
                right="#121A1F"
              />
              <IsoBox
                gx={px + 0.13}
                gy={gy + 0.34}
                gz={1.4}
                dx={0.32}
                dy={0.32}
                dz={0.2}
                top="#FFFFFF"
                left="#E5E9EC"
                right="#CFD6DB"
              />
              <IsoBox
                gx={px + 0.16}
                gy={gy + 0.86}
                gz={1.0}
                dx={0.26}
                dy={ticketOut}
                dz={0.06}
                top="#FFFDF7"
                left="#EFE2C6"
                right="#DFCFAF"
                stroke="none"
              />
              <circle
                cx={lamp.x}
                cy={lamp.y}
                r={3.4}
                fill={
                  powerOut
                    ? '#596872'
                    : isFailed || (!spoilerFree && backedUp)
                      ? '#F05440'
                      : busy
                        ? '#3DD598'
                        : '#7C8E99'
                }
                className={isFailed || (!spoilerFree && backedUp) ? 'beacon-blink' : undefined}
              />
            </g>
          );
        })}

      {st.archetype === 'oven' &&
        Array.from({ length: units }).map((_, idx) => {
          const px = gx + 0.2 + idx * 0.85;
          const isFailed = idx >= effectiveUnits && failedUnits > 0;
          const busy = Boolean(activeSlots[idx]?.parcelId) && !powerOut && !isFailed;
          return (
            <g key={`ov-${idx}`}>
              <IsoBox
                gx={px}
                gy={gy + 0.1}
                gz={0.76}
                dx={0.75}
                dy={0.85}
                dz={0.82}
                top={isFailed ? '#69322A' : '#B55B38'}
                left={isFailed ? '#4D221C' : '#964728'}
                right="#74341C"
              />
              <polygon
                points={pts([
                  iso(px + 0.12, gy + 0.96, 0.92),
                  iso(px + 0.62, gy + 0.96, 0.92),
                  iso(px + 0.62, gy + 0.96, 1.36),
                  iso(px + 0.12, gy + 0.96, 1.36),
                ])}
                fill={powerOut || isFailed ? '#2C2320' : busy ? '#FFB94E' : '#D97B34'}
                stroke="#4D2414"
                strokeWidth={0.8}
              />
            </g>
          );
        })}

      {(st.archetype === 'repair' || st.archetype === 'triage' || st.archetype === 'qa') &&
        Array.from({ length: units }).map((_, idx) => {
          const px = gx + 0.24 + idx * 0.72;
          const isFailed = idx >= effectiveUnits && failedUnits > 0;
          const busy = Boolean(activeSlots[idx]?.parcelId) && !powerOut && !isFailed;
          return (
            <g key={`rig-${idx}`}>
              <IsoBox
                gx={px}
                gy={gy + 0.16}
                gz={0.76}
                dx={0.58}
                dy={0.62}
                dz={0.58}
                top={isFailed ? '#7A2B24' : '#314454'}
                left="#22313D"
                right="#18242E"
              />
              <polygon
                points={pts([
                  iso(px + 0.08, gy + 0.79, 0.88),
                  iso(px + 0.48, gy + 0.79, 0.88),
                  iso(px + 0.48, gy + 0.79, 1.24),
                  iso(px + 0.08, gy + 0.79, 1.24),
                ])}
                fill={powerOut ? '#1C262E' : isFailed ? '#E84A3A' : busy ? '#46E0F5' : '#6AAEC4'}
              />
            </g>
          );
        })}

      {st.archetype === 'mixer' &&
        Array.from({ length: Math.min(3, units) }).map((_, idx) => {
          const px = gx + 0.3 + idx * 0.85;
          return (
            <IsoBox
              key={`mx-${idx}`}
              gx={px}
              gy={gy + 0.2}
              gz={0.76}
              dx={0.62}
              dy={0.62}
              dz={0.66}
              top="#E8EEF2"
              left="#C3CFD8"
              right="#9EB0BD"
            />
          );
        })}

      {st.archetype === 'bench' && (
        <>
          <IsoBox
            gx={gx + 0.2}
            gy={gy + 0.2}
            gz={0.76}
            dx={0.56}
            dy={0.44}
            dz={0.34}
            top="#C63F2C"
            left="#A13020"
            right="#822417"
          />
          <IsoBox
            gx={gx + 2.2}
            gy={gy + 0.2}
            gz={0.76}
            dx={0.56}
            dy={0.44}
            dz={0.28}
            top="#1E6B52"
            left="#16523E"
            right="#103F2F"
          />
        </>
      )}

      {st.archetype === 'counter' && (
        <>
          <IsoBox
            gx={gx + 0.25}
            gy={gy + 0.2}
            gz={0.76}
            dx={0.7}
            dy={0.55}
            dz={0.26}
            top="#F7D8DF"
            left="#E3B3BE"
            right="#C4909D"
          />
          <IsoBox
            gx={gx + 1.8}
            gy={gy + 0.25}
            gz={0.76}
            dx={0.7}
            dy={0.55}
            dz={0.22}
            top="#F2DF9F"
            left="#D9C177"
            right="#B89F55"
          />
        </>
      )}

      {/* Equipment Fault Hazard Beacon */}
      {failedUnits > 0 &&
        (() => {
          const p = iso(st.gridX, st.gridY, 2.55);
          return (
            <g transform={`translate(${p.x}, ${p.y})`} className="beacon-blink">
              <rect
                x={-44}
                y={-11}
                width={88}
                height={20}
                rx={5}
                fill="#C63F2C"
                stroke="#FFF4E5"
                strokeWidth={1.2}
              />
              <text
                x={0}
                y={2}
                textAnchor="middle"
                fontSize={8.5}
                fontWeight={700}
                fill="#FFFDF7"
                fontFamily="JetBrains Mono, monospace"
              >
                ⚡ FAULT (-{failedUnits})
              </text>
            </g>
          );
        })()}
    </g>
  );
}

const StaticFacilityShell = memo(function StaticFacilityShell({ layout }: { layout: FacilityLayout }) {
  const pal = THEME_PALETTE[layout.theme];
  const product = productFor(layout);
  const brand = productStyles[product];
  const floorTop = [iso(-0.7, -0.4, 0), iso(24.8, -0.4, 0), iso(24.8, 9.8, 0), iso(-0.7, 9.8, 0)];
  const floorLeft = [iso(-0.7, 9.8, 0), iso(24.8, 9.8, 0), iso(24.8, 9.8, -0.8), iso(-0.7, 9.8, -0.8)];
  const floorRight = [iso(24.8, -0.4, 0), iso(24.8, 9.8, 0), iso(24.8, 9.8, -0.8), iso(24.8, -0.4, -0.8)];
  const backWall = [iso(-0.7, -0.4, 0), iso(24.8, -0.4, 0), iso(24.8, -0.4, 3.65), iso(-0.7, -0.4, 3.65)];
  const sideWall = [iso(-0.7, -0.4, 0), iso(-0.7, 9.8, 0), iso(-0.7, 9.8, 3.65), iso(-0.7, -0.4, 3.65)];
  const backTrim = [
    iso(-0.7, -0.4, 3.65),
    iso(24.8, -0.4, 3.65),
    iso(24.8, -0.08, 3.65),
    iso(-0.7, -0.08, 3.65),
  ];

  const gridLines: React.ReactNode[] = [];
  for (let gx = 0; gx <= 24; gx += 2) {
    const a = iso(gx, -0.4, 0.01);
    const b = iso(gx, 9.8, 0.01);
    gridLines.push(
      <line
        key={`gx-${gx}`}
        x1={a.x}
        y1={a.y}
        x2={b.x}
        y2={b.y}
        stroke="rgba(23,33,38,0.055)"
        strokeWidth={0.85}
      />
    );
  }
  for (let gy = 0; gy <= 9; gy += 2) {
    const a = iso(-0.7, gy, 0.01);
    const b = iso(24.8, gy, 0.01);
    gridLines.push(
      <line
        key={`gy-${gy}`}
        x1={a.x}
        y1={a.y}
        x2={b.x}
        y2={b.y}
        stroke="rgba(23,33,38,0.055)"
        strokeWidth={0.85}
      />
    );
  }

  return (
    <g pointerEvents="none">
      <polygon points={pts(floorTop)} fill="#437598" opacity=".21" transform="translate(36 24)" />
      <polygon points={pts(floorTop)} fill="#31516c" opacity=".26" transform="translate(10 20)" />
      <polygon points={pts(floorLeft)} fill={pal.floorLeft} />
      <polygon points={pts(floorRight)} fill={pal.floorRight} />
      <polygon
        points={pts(floorTop)}
        fill={
          product === 'flowers'
            ? '#dbf5dd'
            : product === 'pizza'
              ? '#ffe1b9'
              : product === 'coffee'
                ? '#f8d1a5'
                : pal.floorTop
        }
        stroke="#D1C1A6"
        strokeWidth={1.15}
      />
      {product === 'pizza' &&
        Array.from({ length: 12 }, (_, i) => (
          <g key={i}>
            {Array.from({ length: 5 }, (_, j) => {
              const x = i * 2,
                y = j * 2;
              return (
                <polygon
                  key={j}
                  points={pts([iso(x, y), iso(x + 1, y), iso(x + 1, y + 1), iso(x, y + 1)])}
                  fill="#b64822"
                  opacity=".19"
                />
              );
            })}
          </g>
        ))}
      {gridLines}

      <polygon points={pts(backWall)} fill={pal.backWall} stroke="#CDC0A6" strokeWidth={1} />
      <polygon points={pts(sideWall)} fill={pal.sideWall} stroke="#C5B498" strokeWidth={1} />
      <polygon points={pts(backTrim)} fill={pal.trim} />

      <g transform="matrix(1 .5 0 1 242.56 62.36)">
        <rect width="635" y="-13" height="13" fill={pal.trim} />
        <rect width="635" y="-68" height="8" fill={pal.trim} />
        <rect x="-5" y="-72" width="644" height="5" fill="#fbffff" />
        {Array.from({ length: 8 }, (_, i) => (
          <g key={i} transform={`translate(${i * 79} 0)`}>
            <path d="M0 0V-66H6V0Z" fill={pal.trim} />
            <path d="M0 0V-66" stroke="#ecf2ff" opacity=".65" strokeWidth="2" />
            <rect x={16} y={-51} width={52} height={31} rx={2.5} fill="#172d47" />
            <rect x={19} y={-48} width={46} height={24} fill={pal.windowFill} />
            <path d="M19 -24L42 -48H51L27 -24ZM33 -24L56 -48H60L37 -24Z" fill="white" opacity=".62" />
            <path d="M34 -49V-23M50 -49V-23M18 -36H65" fill="none" stroke={pal.trim} strokeWidth={2} />
            <path d="M14 -19H70" stroke="#f4ffff" strokeWidth={3} />
            <path d="M0 -65Q40 -42 79 -65" stroke="#173947" fill="none" strokeWidth={1.4} />
            {Array.from({ length: 6 }, (_, j) => {
              const pct = (j + 0.5) / 6;
              const color =
                layout.theme === 'repair-lab' ? '#73ffff' : ['#ff6845', '#fff8a3', '#66ffe5'][(j + i) % 3];
              return (
                <g key={j} transform={`translate(${79 * pct} ${-63 + 46 * pct * (1 - pct)})`}>
                  <circle r={5} fill={color} opacity=".23" />
                  <circle r={2.4} fill={color} />
                </g>
              );
            })}
          </g>
        ))}
      </g>
      <g transform="matrix(-1 .5 0 1 242.56 62.36)">
        <rect x={0} width={255} y={-68} height={8} fill={pal.trim} />
        <rect x={-2} width={259} y={-72} height={5} fill="white" />
        <path d="M0 -6H252M248 -66V0M11 -64V-4M161 -64V-4" stroke={pal.trim} strokeWidth="10" fill="none" />
        <g transform="translate(105 -3)">
          <rect x={-38} width={78} y={-48} height={48} rx={3} fill="#152d48" />
          {[0, 1, 2, 3].map((i) => (
            <rect key={i} x={-33} y={-44 + i * 5} width={69} height={4} fill="#89adb9" />
          ))}
          <path d="M-34 -2V-45 H36 V-2" stroke="#f99631" strokeWidth="3" fill="none" />
          <rect x={-24} width={50} y={-55} height={5} rx={2} fill="#ffed90" />
        </g>
        <g transform="translate(238 -27) scale(-1 1)">
          <rect
            x="-6"
            y="-19"
            width="66"
            height="30"
            rx="5"
            fill={brand.color}
            stroke="#fff"
            strokeWidth="1.8"
          />
          <text x="27" textAnchor="middle" fill="#fff" fontSize="13" fontWeight="900">
            {brand.name}
          </text>
        </g>
      </g>
      <g transform="matrix(1 .5 -1 .5 -10.4 188.84)">
        <path d="M0 -14H625" stroke="#917e5c" strokeWidth="6" opacity=".5" />
        <path d="M0 -14H625" stroke="#fdfaf2" strokeWidth="3" strokeDasharray="17 8" />
        <path d="M0 -3H632" stroke={pal.trim} strokeWidth="6" />
        <path d="M0 -3H632" stroke="#ffa62d" strokeWidth="5" strokeDasharray="5 5" />
      </g>
      {Array.from({ length: 12 }, (_, i) => (
        <g key={i} transform={`translate(${i * 52.7 - 9} ${i * 26.35 + 190}) skewY(26.565)`}>
          <path d="M2 0V14" stroke="#183c5c" strokeWidth="4" />
          <path d="M5 2H50M5 11H50" stroke="#73abc4" strokeWidth="1.6" />
        </g>
      ))}
      <g transform="translate(622 504) skewY(-26.565)">
        <rect x="0" width="253" height="15" fill="#325872" />
        {Array.from({ length: 6 }, (_, i) => (
          <rect key={i} x={i * 42 + 6} width={30} height={5} y={5} fill="#102642" />
        ))}
      </g>
      {layout.stations.map((st) => {
        const m = iso(st.gridX, st.gridY, 0.04);
        return (
          <g key={st.id} transform={`translate(${m.x} ${m.y}) matrix(1 .5 -1 .5 0 0)`}>
            <rect x={-48} y={-39} width={96} height={61} fill="#1d7582" opacity=".14" rx={3} />
            <rect
              x={-47}
              y={-38}
              width={94}
              height={59}
              fill="none"
              stroke="#17868c"
              strokeWidth="1.7"
              strokeDasharray="7 4"
            />
          </g>
        );
      })}
      <g transform="translate(207 51) scale(1.5)">
        <circle r="16" fill="#fff8ed" stroke={brand.color} strokeWidth="2.3" />
        <ProductIcon kind={product} />
      </g>
      {/* Warm floor pendant light pools under each station */}
      {layout.stations.map((st) => {
        const c = iso(st.gridX, st.gridY, 0.02);
        return (
          <ellipse
            key={`pool-${st.id}`}
            cx={c.x}
            cy={c.y}
            rx={62}
            ry={28}
            fill={layout.theme === 'repair-lab' ? '#E4F7FC' : '#FFF3D6'}
            opacity={0.34}
          />
        );
      })}

      {/* Inbound staging pallets on left wing */}
      <IsoBox
        gx={-0.1}
        gy={6.7}
        gz={0}
        dx={1.55}
        dy={2.15}
        dz={0.18}
        top="#B88B58"
        left="#996F40"
        right="#7E5931"
      />
      <IsoBox
        gx={0.08}
        gy={6.9}
        gz={0.18}
        dx={0.62}
        dy={0.65}
        dz={0.52}
        top="#D9A870"
        left="#BE8C55"
        right="#9C6F3D"
      />
      <IsoBox
        gx={0.78}
        gy={6.9}
        gz={0.18}
        dx={0.56}
        dy={0.62}
        dz={0.48}
        top="#39856E"
        left="#2A6D59"
        right="#1E5242"
      />
      <IsoBox
        gx={0.15}
        gy={7.7}
        gz={0.18}
        dx={0.6}
        dy={0.62}
        dz={0.5}
        top="#C84B35"
        left="#A63826"
        right="#862B1C"
      />

      {[0.3, 4, 10, 13.7, 17.4, 21.1].map((x, i) => {
        const pos = iso(x, 0.44);
        return (
          <g key={x} transform={`translate(${pos.x} ${pos.y}) skewY(26.565)`}>
            <path d="M2 0H89V-43H2Z" fill="#19364a" />
            <path d="M89 -43L103 -57V-14L89 0Z" fill="#14283c" />
            <path d="M2 -43L16 -57H103L89 -43Z" fill="#6a8a9f" />
            {product !== 'box' && i % 2 === 0 ? (
              <>
                <rect x="3" y="-41" width="83" height="37" fill={brand.color} />
                {[22, 65].map((x) => (
                  <g key={x} transform={`translate(${x} -22) scale(1.34)`}>
                    <ProductIcon kind={product} />
                  </g>
                ))}
                <path d="M0 -2H89" stroke="#dea065" strokeWidth="4" />
              </>
            ) : (
              [0, 1].map((row) => (
                <g key={row} transform={`translate(0 ${-row * 20})`}>
                  {Array.from({ length: 5 }, (_, k) => (
                    <g key={k} transform={`translate(${6 + 16 * k} -4)`}>
                      <rect
                        y={-14}
                        width="14.5"
                        height="14"
                        fill={['#ffc06b', '#f38550', '#9ed3d5', '#efac68', '#f7cb88'][(k + i * 3 + row) % 5]}
                      />
                      <path d="M6 -14H9V-9H6Z M1 -4H6V-1H1Z" fill="#fff3da" />
                    </g>
                  ))}
                  <rect y={-4} width="89" height="4" fill="#e07930" />
                </g>
              ))
            )}
            {(product === 'pizza' || product === 'flowers' || product === 'bread' || product === 'coffee') &&
              Array.from({ length: 8 }, (_, j) => (
                <path
                  key={j}
                  transform={`translate(${j * 11} -45)`}
                  d="M0 0L12 -12H23L11 0V3Q5 9 0 3Z"
                  fill={j % 2 ? brand.color : '#fff8ed'}
                />
              ))}
            {[0, 44, 87].map((x) => (
              <rect key={x} x={x} y="-45" width={3} height={45} fill="#4a7086" />
            ))}
          </g>
        );
      })}
      {/* Outbound loading lane & safety bollards */}
      <polygon
        points={pts([
          iso(24.8, 2.5, -0.02),
          iso(32.0, 2.5, -0.02),
          iso(32.0, 6.8, -0.02),
          iso(24.8, 6.8, -0.02),
        ])}
        fill="#839fb6"
        opacity={0.78}
      />
      {[
        { gx: 21.1, gy: 3.0 },
        { gx: 21.1, gy: 5.8 },
      ].map((b, idx) => (
        <IsoBox
          key={`bol-${idx}`}
          gx={b.gx}
          gy={b.gy}
          gz={0}
          dx={0.22}
          dy={0.22}
          dz={0.7}
          top="#E5A93B"
          left="#C98A22"
          right="#9E6914"
        />
      ))}
    </g>
  );
});

export const IsometricShop: React.FC<IsometricShopProps> = ({
  title,
  subtitle,
  badge,
  badgeTone = 'slate',
  result,
  snapshot,
  selectedGiftId,
  onSelectGift,
  hero = false,
  spoilerFree = false,
  hideOutcome = false,
  reducedMotion = false,
  following = false,
  branchPointSec = null,
}) => {
  const { config, summary } = result;
  const liveOnly = spoilerFree || hideOutcome;
  const { layout } = config;
  const product = productFor(layout);
  const brand = productStyles[product];
  const night = nightLevel(config.startClockMin + snapshot.simSec / 60);
  const time = reducedMotion ? 0 : snapshot.simSec;
  const approaching = reducedMotion ? 0 : Math.max(0, 1 - snapshot.simSec / 74);
  const early = snapshot.effectiveCutoffSec < config.cutoffMin * 60;
  const pal = THEME_PALETTE[layout.theme];

  const [zoom, setZoom] = useState<number>(1);
  const [focusStationId, setFocusStationId] = useState<string | null>(null);

  const [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; cx: number; cy: number; active: boolean } | null>(null);

  const cutoffClock = formatSimClock(config.startClockMin, snapshot.effectiveCutoffSec).slice(0, 5);
  const liveClock = formatSimClock(config.startClockMin, snapshot.simSec);
  const timeToCutoffSec = Math.max(0, snapshot.effectiveCutoffSec - snapshot.simSec);

  const visibleParcels = useMemo(() => {
    let stranded = 0;
    let inTransit = 0;
    return snapshot.parcels
      .filter((p) => {
        if (p.phase === 'loaded' || p.phase === 'not-arrived') return false;
        if (p.phase === 'stranded' && !snapshot.cutoffReached) return false;
        if (p.id === selectedGiftId) return true;
        if (p.phase === 'queued') return p.queuePosition < 24;
        if (p.phase === 'stranded') return ++stranded <= 12;
        if (p.phase === 'processing') return true;
        return ++inTransit <= 50;
      })
      .map((p) => ({ parcel: p, pos: getParcelGridPos(p, layout, reducedMotion) }))
      .sort((a, b) =>
        a.parcel.id === selectedGiftId
          ? 1
          : b.parcel.id === selectedGiftId
            ? -1
            : a.pos.gz - b.pos.gz || a.pos.gx + a.pos.gy - b.pos.gx - b.pos.gy
      );
  }, [snapshot.parcels, layout, selectedGiftId, snapshot.cutoffReached, reducedMotion]);

  const selectedTrace = useMemo(() => {
    if (spoilerFree || !selectedGiftId) return null;
    return result.parcels.find((p) => p.order.id === selectedGiftId) ?? null;
  }, [result.parcels, selectedGiftId, spoilerFree]);

  const selectedLive = selectedTrace ? snapshot.parcels.find((p) => p.id === selectedGiftId) : undefined;
  const tracked = following ? selectedLive : undefined;
  const highlightedRoute = hideOutcome ? selectedLive?.path : selectedTrace?.path;
  const trackingStatus =
    tracked?.phase === 'not-arrived'
      ? 'Awaiting arrival'
      : tracked?.phase === 'loaded'
        ? 'On board'
        : tracked?.phase === 'stranded' && snapshot.cutoffReached
          ? 'Missed truck'
          : tracked?.stationId
            ? (tracked.phase === 'queued' ? 'Waiting · ' : 'Working · ') +
              getStationPos(layout, tracked.stationId).label
            : tracked
              ? 'In transit'
              : 'Awaiting arrival';
  const cameraTarget = useMemo(() => {
    const baseW = 920;
    const baseH = 556;
    const z = following && !reducedMotion ? 1.8 : Math.max(1, Math.min(2.2, zoom));
    const w = baseW / z;
    const h = baseH / z;
    let cx = baseW / 2;
    let cy = baseH / 2;
    if (tracked && !reducedMotion) {
      const pos = getParcelGridPos(tracked, layout, reducedMotion);
      const p = iso(pos.gx, pos.gy, pos.gz);
      cx = p.x;
      cy = p.y;
    } else if (focusStationId) {
      const st = getStationPos(layout, focusStationId);
      const p = iso(st.gridX, st.gridY + 0.8, 0.5);
      cx = p.x;
      cy = p.y;
    }
    const x = Math.max(0, Math.min(baseW - w, cx - w / 2 + (following ? 0 : pan.x)));
    const y = Math.max(0, Math.min(baseH - h, cy - h / 2 + (following ? 0 : pan.y)));
    return { x: x - 14, y: y - 28, w, h };
  }, [zoom, focusStationId, layout, pan, tracked, following, reducedMotion]);

  const mapRef = useRef<SVGSVGElement>(null);
  const lastFrame = useRef({ ...cameraTarget, sec: snapshot.simSec, id: selectedGiftId });
  useLayoutEffect(() => {
    const previous = lastFrame.current;
    const delta = snapshot.simSec - previous.sec;
    const continuous =
      following && !reducedMotion && previous.id === selectedGiftId && delta > 0 && delta <= 18;
    // Ease only along a running parcel timeline. Direct scrubbing stays instant.
    const blend = continuous ? 1 - Math.exp(-delta / 2.2) : 1;
    const x = previous.x + (cameraTarget.x - previous.x) * blend;
    const y = previous.y + (cameraTarget.y - previous.y) * blend;
    lastFrame.current = { ...cameraTarget, x, y, id: selectedGiftId, sec: snapshot.simSec };
    mapRef.current?.setAttribute(
      'viewBox',
      [x, y, cameraTarget.w, cameraTarget.h].map((n) => n.toFixed(2)).join(' ')
    );
  }, [cameraTarget, following, reducedMotion, snapshot.simSec, selectedGiftId]);

  const rollerSpeed = snapshot.powerOut ? 0 : snapshot.snowing ? 0.023 : 0.068;
  const rollerOffset = reducedMotion ? 0 : (snapshot.simSec * rollerSpeed) % 1;
  const departure = reducedMotion ? Number(snapshot.cutoffReached) : snapshot.truckProgress;
  const truckShiftX = departure * departure * 11 + approaching * approaching * 11;

  const totalQueuedNow = layout.stations.reduce(
    (sum, st) => sum + (snapshot.stations[st.id]?.queuedIds.length ?? 0),
    0
  );
  const bottleneckSnap = snapshot.stations[summary.bottleneckStation];
  const bottleneckBackedUp =
    !liveOnly &&
    Boolean(bottleneckSnap) &&
    (bottleneckSnap.queuedIds.length >= 4 ||
      (bottleneckSnap.hardwareCapped && bottleneckSnap.queuedIds.length >= 2) ||
      bottleneckSnap.failedUnits > 0);
  const shopBusy = totalQueuedNow >= 6;
  const anyRerouteActive = Object.values(snapshot.stations).some((s) => s.rerouteActive);
  const truckLoadBoxes = Math.min(
    8,
    Math.round((snapshot.loadedOnTimeCount / Math.max(1, summary.totalOrders)) * 8)
  );
  const shuttle = snapshot.parcels.find((p) => p.phase === 'conveyor-out');
  const shuttleT = !reducedMotion && shuttle ? shuttle.progress : 0;

  const badgeStyles: Record<string, string> = {
    amber: 'bg-[#C68122]/15 text-[#8A560F] border-[#C68122]/35',
    pine: 'bg-[#1E6B52]/15 text-[#16523E] border-[#1E6B52]/35',
    crimson: 'bg-[#C63F2C]/15 text-[#9E2E1D] border-[#C63F2C]/35',
    slate: 'bg-[#172126]/10 text-[#172126] border-[#172126]/20',
  };

  return (
    <div
      className={`world-card rounded-2xl border shadow-sm overflow-hidden flex flex-col transition-colors ${
        !spoilerFree && (bottleneckBackedUp || snapshot.powerOut)
          ? 'border-[#C63F2C]/55 bg-[#FCF9F2]'
          : 'border-[#DDD1BC] bg-[#FCF9F2]'
      }`}
    >
      {/* Card Header */}
      <div className="world-header px-4 py-3 border-b border-[#E8DEC9] flex flex-wrap items-center justify-between gap-2 bg-[#FBF7EE]">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="font-bold text-[15px] text-[#172126] truncate">{title}</h2>
            {badge && !hideOutcome && (
              <span
                className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${badgeStyles[badgeTone]}`}
              >
                {badge}
              </span>
            )}
            {branchPointSec !== null && !spoilerFree && (
              <span className="text-[10px] font-mono-num font-bold px-2 py-0.5 rounded-full bg-[#3B5B8A]/12 text-[#26416A] border border-[#3B5B8A]/30">
                ⑂ Forked {formatSimClock(config.startClockMin, branchPointSec).slice(0, 5)}
              </span>
            )}
          </div>
          <p className="text-xs text-[#596872] truncate mt-0.5">{subtitle ?? config.subtitle}</p>
        </div>

        <div className="flex items-center gap-2 font-mono-num text-xs">
          <div className="px-2.5 py-1 rounded-lg bg-[#172126] text-[#FCF9F2] flex items-center gap-1.5">
            <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#3DD598]" />
            <span>{liveClock}</span>
          </div>
          <div
            className={`px-2.5 py-1 rounded-lg border font-semibold ${
              snapshot.cutoffReached
                ? liveOnly
                  ? 'bg-[#C68122]/15 border-[#C68122]/40 text-[#8A560F]'
                  : summary.missedCutoff > 0
                    ? 'bg-[#C63F2C]/15 border-[#C63F2C]/40 text-[#9E2E1D]'
                    : 'bg-[#1E6B52]/15 border-[#1E6B52]/40 text-[#16523E]'
                : timeToCutoffSec <= 300
                  ? 'bg-[#C68122]/15 border-[#C68122]/40 text-[#8A560F]'
                  : 'bg-[#EDE4D3] border-[#DDD1BC] text-[#3B4952]'
            }`}
          >
            {snapshot.cutoffReached
              ? liveOnly
                ? `DEPARTED ${cutoffClock}`
                : summary.missedCutoff > 0
                  ? `LEFT · ${summary.missedCutoff} LATE`
                  : 'ALL SHIPPED ON TIME'
              : `CUTOFF ${cutoffClock} (-${formatDuration(timeToCutoffSec)})`}
          </div>
        </div>
      </div>

      {/* Isometric Living World Viewport */}
      <div
        className="world-viewport relative overflow-hidden select-none"
        style={{
          background: `linear-gradient(to bottom, ${pal.bgFrom}, ${pal.bgTo})`,
          containerType: 'inline-size',
        }}
      >
        <style>{`
          .world-viewport .beacon-blink,.world-viewport .parcel-path-flow,.world-viewport .parcel-selected-ring {animation:none}
          @container (max-width:580px) {
            .world-viewport .world-status {top:6px;left:6px;gap:2px;max-width:58%}
            .world-status > span {font-size:8px;padding:3px 5px;letter-spacing:0}
            .world-viewport .world-camera {top:4px;right:4px}
            .world-viewport .world-camera button {padding:6px}
            .world-viewport .world-map {margin-top:26px}
          }
        `}</style>
        <div className="world-status absolute top-3 left-3 z-10 pointer-events-none flex flex-wrap items-center gap-1.5 max-w-[72%]">
          {liveOnly ? (
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full border shadow-xs ${
                shopBusy
                  ? 'bg-[#C68122]/92 text-[#FCF9F2] border-[#8E5910]'
                  : 'bg-[#1E6B52]/90 text-[#FCF9F2] border-[#154E3B]'
              }`}
            >
              <span className="w-2 h-2 rounded-full bg-[#FFF0D1]" />
              {snapshot.powerOut
                ? 'POWER OUTAGE · BELTS HALTED'
                : shopBusy
                  ? `SURGE IN PROGRESS · ${totalQueuedNow} WAITING`
                  : 'FLOOR FLOWING'}
            </span>
          ) : (
            <span
              className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full border shadow-xs ${
                snapshot.powerOut
                  ? 'bg-[#172126]/95 text-[#F7C948] border-[#F7C948]/50'
                  : bottleneckBackedUp
                    ? 'bg-[#C63F2C]/92 text-[#FCF9F2] border-[#962818]'
                    : shopBusy
                      ? 'bg-[#C68122]/92 text-[#FCF9F2] border-[#8E5910]'
                      : 'bg-[#1E6B52]/90 text-[#FCF9F2] border-[#154E3B]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  bottleneckBackedUp || snapshot.powerOut ? 'bg-[#FFE0D9] beacon-blink' : 'bg-[#8BF0C6]'
                }`}
              />
              {snapshot.powerOut
                ? 'POWER OUTAGE · BELTS HALTED'
                : bottleneckBackedUp
                  ? `BLOCKED AT ${summary.perStation[summary.bottleneckStation].label.toUpperCase()}`
                  : shopBusy
                    ? 'QUEUE PRESSURE BUILDING'
                    : 'FLOWING SMOOTHLY'}
            </span>
          )}

          {early && !snapshot.cutoffReached && (
            <span className="text-[11px] font-bold px-2 py-1 rounded-full bg-[#993812] text-white">
              Truck in {formatDuration(timeToCutoffSec)}
            </span>
          )}
          {snapshot.activeDisasters
            .filter(
              (d, i, list) =>
                list.findIndex((o) => o.kind === d.kind) === i &&
                d.kind !== 'early_truck' &&
                d.kind !== 'power_outage'
            )
            .map((d) => (
              <span
                key={d.id}
                className={`text-[10px] font-mono-num font-bold px-2 py-0.5 rounded-full border shadow-xs ${
                  d.kind === 'viral_surge'
                    ? 'bg-[#B31F8A] text-white border-[#801262]'
                    : d.kind === 'snowstorm_delay'
                      ? 'bg-[#356280] text-white border-[#22445C]'
                      : 'bg-[#9E2E1D] text-white border-[#6E1A0E]'
                }`}
              >
                {d.label}
              </span>
            ))}
        </div>

        {/* Top-Right Camera Zoom / Focus Controls */}
        {following ? (
          <div className="parcel-cam">
            {selectedGiftId} · {trackingStatus}
          </div>
        ) : (
          <div className="world-camera absolute top-3 right-3 z-10 flex items-center gap-1 bg-[#FCF9F2]/92 backdrop-blur-xs border border-[#DDD1BC] rounded-lg p-0.5 shadow-xs">
            <button
              type="button"
              aria-label={`Zoom in ${title}`}
              onClick={() => setZoom((z) => Math.min(2.1, Math.round((z + 0.35) * 100) / 100))}
              className="p-1 rounded hover:bg-[#EDE4D3] text-[#172126] cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              aria-label={`Zoom out ${title}`}
              onClick={() => {
                setZoom((z) => {
                  const nxt = Math.max(1, Math.round((z - 0.35) * 100) / 100);
                  if (nxt === 1) {
                    setFocusStationId(null);
                    setPan({ x: 0, y: 0 });
                  }
                  return nxt;
                });
              }}
              className="p-1 rounded hover:bg-[#EDE4D3] text-[#172126] cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            {!liveOnly && (
              <button
                type="button"
                aria-label={`Focus bottleneck in ${title}`}
                title="Focus top bottleneck station"
                onClick={() => {
                  setFocusStationId(summary.bottleneckStation);
                  setZoom(1.65);
                  setPan({ x: 0, y: 0 });
                }}
                className="p-1 rounded hover:bg-[#EDE4D3] text-[#C63F2C] cursor-pointer"
              >
                <Focus className="w-3.5 h-3.5" />
              </button>
            )}
            {(zoom > 1 || focusStationId) && (
              <button
                type="button"
                aria-label={`Reset camera in ${title}`}
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                  setFocusStationId(null);
                }}
                className="p-1 rounded hover:bg-[#EDE4D3] text-[#4C5B64] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        <svg
          ref={mapRef}
          viewBox={`${cameraTarget.x} ${cameraTarget.y} ${cameraTarget.w} ${cameraTarget.h}`}
          data-weather={snapshot.snowing ? 'blizzard' : 'winter'}
          data-power={snapshot.powerOut ? 'blackout' : 'online'}
          data-truck={
            approaching > 0
              ? 'arriving'
              : departure >= 1
                ? 'departed'
                : snapshot.cutoffReached
                  ? 'leaving'
                  : 'loading'
          }
          onPointerDown={(e) => {
            if (following || zoom <= 1 || e.button !== 0) return;
            drag.current = { x: e.clientX, y: e.clientY, cx: pan.x, cy: pan.y, active: false };
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d || !e.buttons) return;
            const dx = e.clientX - d.x;
            const dy = e.clientY - d.y;
            if (!d.active && Math.hypot(dx, dy) < 5) return;
            if (!d.active) e.currentTarget.setPointerCapture(e.pointerId);
            d.active = true;
            const scale = e.currentTarget.getScreenCTM()?.a || 1;
            setPan({ x: d.cx - dx / scale, y: d.cy - dy / scale });
          }}
          onPointerCancel={() => {
            drag.current = null;
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
          style={{
            overflow: 'visible',
            touchAction: zoom > 1 ? 'none' : 'auto',
            cursor: zoom > 1 ? 'grab' : undefined,
          }}
          className={`world-map w-full block overflow-visible ${hero ? 'max-h-[560px]' : 'max-h-[420px]'}`}
          role="img"
          aria-label={`${title} animated isometric operations diorama`}
        >
          <WinterDistrict theme={layout.theme} />
          <DistrictLights night={night} time={time} viral={snapshot.viralActive} snowing={snapshot.snowing} />
          <StaticFacilityShell layout={layout} />
          <YardLift time={reducedMotion ? 0 : snapshot.simSec} />

          {/* Dynamic Conveyor Routes & Branching/Merging Junctions */}
          {layout.edges.map((edge, idx) => {
            const active = !edge.isBackupRoute
              ? edge.enabled !== false
              : Boolean(edge.enabled || anyRerouteActive);
            if (!active) return null;
            const a = getStationPos(layout, edge.from);
            const b = getStationPos(layout, edge.to);
            const pA = iso(a.gridX + 0.5, a.gridY + 0.85, 0.32);
            const pB = iso(b.gridX - 0.5, b.gridY + 0.85, 0.32);
            const dx = pB.x - pA.x;
            const dy = pB.y - pA.y;
            const steps = Math.max(4, Math.round(Math.hypot(dx, dy) / 22));

            return (
              <g key={`edge-${idx}`} pointerEvents="none">
                <line
                  x1={pA.x}
                  y1={pA.y + 5}
                  x2={pB.x}
                  y2={pB.y + 5}
                  stroke="#162d43"
                  opacity=".36"
                  strokeWidth={17}
                  strokeLinecap="round"
                />
                <line
                  x1={pA.x}
                  y1={pA.y}
                  x2={pB.x}
                  y2={pB.y}
                  stroke="#e59325"
                  strokeWidth={17}
                  strokeLinecap="round"
                />
                <line
                  x1={pA.x}
                  y1={pA.y}
                  x2={pB.x}
                  y2={pB.y}
                  stroke={edge.isBackupRoute ? '#1E6B52' : pal.beltTop}
                  strokeWidth={edge.isBackupRoute ? 10 : 14}
                  strokeLinecap="round"
                  opacity={edge.isBackupRoute ? 0.82 : 0.95}
                />
                <line
                  x1={pA.x}
                  y1={pA.y + 5}
                  x2={pB.x}
                  y2={pB.y + 5}
                  stroke="#162d43"
                  opacity=".36"
                  strokeWidth={17}
                  strokeLinecap="round"
                />
                <line
                  x1={pA.x}
                  y1={pA.y}
                  x2={pB.x}
                  y2={pB.y}
                  stroke="#e59325"
                  strokeWidth={17}
                  strokeLinecap="round"
                />
                <line
                  x1={pA.x}
                  y1={pA.y}
                  x2={pB.x}
                  y2={pB.y}
                  stroke={edge.isBackupRoute ? '#8BF0C6' : pal.railTop}
                  strokeWidth={edge.isBackupRoute ? 2 : 9}
                  strokeDasharray={edge.isBackupRoute ? '6 5' : '1 4'}
                  opacity={0.75}
                />
                {!edge.isBackupRoute &&
                  Array.from({ length: steps }).map((_, rIdx) => {
                    const frac = (rIdx + rollerOffset) / steps;
                    if (frac > 0.96) return null;
                    const rx = pA.x + dx * frac;
                    const ry = pA.y + dy * frac;
                    return (
                      <path
                        key={`r-${rIdx}`}
                        transform={`translate(${rx} ${ry}) rotate(${(Math.atan2(dy, dx) * 180) / Math.PI})`}
                        d="M-2 -3L1 0L-2 3"
                        fill="none"
                        stroke="#d7efff"
                        strokeWidth="1.5"
                        opacity=".9"
                      />
                    );
                  })}
              </g>
            );
          })}

          {/* Inbound Entry Belt & Outbound Exit Belt */}
          {(() => {
            const entry = getStationPos(layout, layout.entryStationId);
            const exit = getStationPos(layout, layout.exitStationId);
            const inStart = iso(-0.66, entry.gridY + 0.85, 0.32);
            const inEnd = iso(entry.gridX - 0.5, entry.gridY + 0.85, 0.32);
            const outStart = iso(exit.gridX + 0.5, exit.gridY + 0.85, 0.32);
            const outEnd = iso(21.6, 4.4, 0.32);
            return (
              <g pointerEvents="none">
                <line
                  x1={inStart.x}
                  y1={inStart.y}
                  x2={inEnd.x}
                  y2={inEnd.y}
                  stroke={pal.beltTop}
                  strokeWidth={14}
                  strokeLinecap="round"
                />
                <line
                  x1={outStart.x}
                  y1={outStart.y}
                  x2={outEnd.x}
                  y2={outEnd.y}
                  stroke={pal.beltTop}
                  strokeWidth={14}
                  strokeLinecap="round"
                />
                <line
                  x1={inStart.x}
                  y1={inStart.y}
                  x2={inEnd.x}
                  y2={inEnd.y}
                  stroke="#93aebb"
                  strokeWidth={10}
                  strokeDasharray="1 4"
                />
                <line
                  x1={outStart.x}
                  y1={outStart.y}
                  x2={outEnd.x}
                  y2={outEnd.y}
                  stroke="#93aebb"
                  strokeWidth={10}
                  strokeDasharray="1 4"
                />
              </g>
            );
          })()}

          {/* Selected Parcel Full Path Trajectory Highlight */}
          {highlightedRoute &&
            highlightedRoute.length >= 2 &&
            (() => {
              const pathPts = highlightedRoute.map((stId) => {
                const st = getStationPos(layout, stId);
                return iso(st.gridX, st.gridY + 0.85, 0.72);
              });
              return (
                <polyline
                  points={pts(pathPts)}
                  fill="none"
                  stroke="#C63F2C"
                  strokeWidth={3.5}
                  strokeDasharray="7 5"
                  strokeLinecap="round"
                  strokeDashoffset={-time * 0.32}
                  className="parcel-path-flow"
                  pointerEvents="none"
                />
              );
            })()}

          {/* Dynamic Station Floor Queue Zones */}
          {layout.stations.map((st) => {
            const snap = snapshot.stations[st.id];
            const qLen = snap?.queuedIds.length ?? 0;
            const hot =
              !liveOnly && (qLen >= 5 || (snap?.hardwareCapped && qLen >= 2) || (snap?.failedUnits ?? 0) > 0);
            const warm = qLen >= 2 && !hot;
            const qBaseY = st.gridY < 4.5 ? st.gridY + 1.3 : st.gridY + 1.1;
            const matPts = [
              iso(st.gridX - 1.6, qBaseY, 0.025),
              iso(st.gridX + 1.5, qBaseY, 0.025),
              iso(st.gridX + 1.5, Math.min(9.0, qBaseY + 2.3), 0.025),
              iso(st.gridX - 1.6, Math.min(9.0, qBaseY + 2.3), 0.025),
            ];
            return (
              <polygon
                key={`mat-${st.id}`}
                points={pts(matPts)}
                fill={hot ? 'rgba(198,63,44,0.24)' : warm ? 'rgba(198,129,34,0.16)' : 'rgba(30,107,82,0.08)'}
                stroke={hot ? 'rgba(198,63,44,0.7)' : warm ? 'rgba(198,129,34,0.5)' : 'rgba(30,107,82,0.24)'}
                strokeDasharray="4 3"
                strokeWidth={hot ? 1.5 : 0.95}
                pointerEvents="none"
              />
            );
          })}

          {/* Wall Digital Clock */}
          {(() => {
            const clk = iso(8.2, -0.34, 2.55);
            return (
              <g transform={`translate(${clk.x}, ${clk.y})`} pointerEvents="none">
                <rect
                  x={-40}
                  y={-14}
                  width={80}
                  height={26}
                  rx={5.5}
                  fill="#172126"
                  stroke="#C68122"
                  strokeWidth={1.35}
                />
                <text
                  x={0}
                  y={3.5}
                  textAnchor="middle"
                  fontSize={11.5}
                  fontWeight={700}
                  fill={snapshot.cutoffReached ? '#F37A67' : '#F6E6C2'}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {liveClock.slice(0, 5)}
                </text>
              </g>
            );
          })()}

          {/* Station Machinery + Expressive Traveling Workers */}
          {layout.stations.map((st) => {
            const stSnap = snapshot.stations[st.id];
            const backedUp =
              stSnap.queuedIds.length >= 4 || (stSnap.hardwareCapped && stSnap.queuedIds.length >= 2);

            return (
              <g key={`station-group-${st.id}`}>
                <StationMachinery
                  st={st}
                  effectiveUnits={stSnap.equipmentUnits}
                  failedUnits={stSnap.failedUnits}
                  activeSlots={stSnap.activeSlots}
                  powerOut={stSnap.powerOut}
                  spoilerFree={liveOnly}
                  backedUp={backedUp}
                />
              </g>
            );
          })}
          <FloorCrew
            config={config}
            snapshot={snapshot}
            project={iso}
            liveOnly={liveOnly}
            reducedMotion={reducedMotion}
          />
          {/* Animated Dock Pallet Cart / Forklift Shuttling to Vehicle */}
          {(() => {
            const cartX = 20.1 + shuttleT * 1.15;
            const cartY = 5.35;
            return (
              <g pointerEvents="none">
                <IsoBox
                  gx={cartX}
                  gy={cartY}
                  gz={0.05}
                  dx={0.65}
                  dy={0.48}
                  dz={0.22}
                  top="#E5A93B"
                  left="#C68820"
                  right="#9C6814"
                />
                <IsoBox
                  gx={cartX + 0.45}
                  gy={cartY + 0.08}
                  gz={0.27}
                  dx={0.14}
                  dy={0.32}
                  dz={0.48}
                  top="#2D3942"
                  left="#1F2930"
                  right="#151D22"
                />
              </g>
            );
          })()}

          {/* Delivery Vehicle (Holiday Truck / Bakery Van / Cargo Sprinter) */}
          {departure < 0.99 && (
            <g opacity={1 - departure ** 4} pointerEvents="none">
              <polygon
                points={pts([
                  iso(21 + truckShiftX, 3),
                  iso(26.45 + truckShiftX, 3),
                  iso(26.45 + truckShiftX, 5.9),
                  iso(21 + truckShiftX, 5.9),
                ])}
                fill="#242540"
                opacity=".35"
              />
              <polygon
                points={pts([
                  iso(25.9 + truckShiftX, 3.8, 0.5),
                  iso(28.4 + truckShiftX, 3.2, 0.05),
                  iso(28.4 + truckShiftX, 5.7, 0.05),
                  iso(25.9 + truckShiftX, 5.2, 0.5),
                ])}
                fill="#FFF1B8"
                opacity={0.26 + night * 0.56}
              />
              <IsoBox
                gx={21.6 + truckShiftX}
                gy={3.25}
                gz={0.36}
                dx={3.05}
                dy={2.45}
                dz={2.3}
                top={pal.truckBody}
                left="#E5DCCB"
                right="#CFC2AB"
              />
              {!snapshot.cutoffReached && approaching === 0 && (
                <g
                  transform={`translate(${iso(21.6, 5.7, 2.65).x} ${iso(21.6, 5.7, 2.65).y}) skewY(-26.565)`}
                >
                  <rect width={60} height={43} fill="#203346" stroke="#cfdee9" strokeWidth="3" />
                  <path d="M2 34L56 34M2 27L56 27M2 20L56 20" stroke="#415971" strokeWidth="2" />
                  {Array.from({ length: truckLoadBoxes }, (_, i) => (
                    <g
                      key={i}
                      transform={`translate(${10 + 14 * (i % 4)} ${34 - 14 * Math.floor(i / 4)}) scale(.59)`}
                    >
                      <ProductIcon kind={product} />
                    </g>
                  ))}
                  <rect x="0" y="0" width="60" height={7} fill="#deb77e" />
                </g>
              )}
              <IsoBox
                gx={21.65 + truckShiftX}
                gy={5.66}
                gz={1.14}
                dx={2.95}
                dy={0.08}
                dz={0.38}
                top={pal.truckStripe}
                left={pal.truckStripe}
                right="#16523E"
                stroke="none"
              />
              <IsoBox
                gx={24.65 + truckShiftX}
                gy={3.45}
                gz={0.36}
                dx={1.28}
                dy={2.05}
                dz={1.62}
                top={pal.truckCab}
                left={brand.color}
                right={brand.color}
              />
              <polygon
                points={pts([
                  iso(25.94 + truckShiftX, 3.65, 1.16),
                  iso(25.94 + truckShiftX, 5.3, 1.16),
                  iso(25.94 + truckShiftX, 5.3, 1.84),
                  iso(25.94 + truckShiftX, 3.65, 1.84),
                ])}
                fill="#244562"
                stroke="#172126"
                strokeWidth={0.75}
              />
              {(() => {
                const side = iso(24.65 + truckShiftX, 5.5, 1.95);
                const trailer = iso(21.6 + truckShiftX, 5.7, 2.62);
                return (
                  <>
                    <g transform={`translate(${side.x} ${side.y}) skewY(26.565)`}>
                      <path
                        d="M15 -4L19 -2"
                        stroke={early ? '#f8281f' : '#f8ae35'}
                        strokeWidth={5}
                        strokeLinecap="round"
                      />
                      <circle
                        cx="17"
                        cy="-3"
                        r="9"
                        fill={early ? '#ff2100' : '#ffce5f'}
                        opacity={0.38 + 0.18 * Math.cos(time * 0.18)}
                      />
                      <rect x="4" y="3" width="22" height="12" rx="2" fill="#123851" />
                      <path d="M10 3L5 12H10L14 3Z" fill="#a5cfde" />
                      <path d="M7 18H13" stroke="#102640" strokeWidth="2" />
                    </g>
                    <g transform={`translate(${trailer.x} ${trailer.y}) skewY(26.565)`}>
                      <rect width="75" height="41" rx="1" fill="#f4f7fa" />
                      <path d="M0 35H75" stroke={brand.color} strokeWidth="6" />
                      <path d="M7 8h17v17H7Z" fill={brand.color} />
                      <g transform="translate(15.5 16.5) scale(.6)">
                        <ProductIcon kind={product} />
                      </g>
                      <text x="27" y="20" fontSize="10" fontWeight="900" fill="#102642">
                        DOMINO
                      </text>
                    </g>
                  </>
                );
              })()}
              {[22.5, 24.94, 25.75].map((wx) => {
                const wh = iso(wx + truckShiftX, 5.72, 0.25);
                return (
                  <g key={`wh-${wx}`}>
                    <circle cx={wh.x} cy={wh.y} r={6.8} fill="#1E272C" stroke="#101518" strokeWidth={1} />
                    <circle cx={wh.x} cy={wh.y} r={2.6} fill="#BAC5CA" />
                  </g>
                );
              })}
              {(() => {
                const roof = iso(23.15 + truckShiftX, 4.45, 2.78);
                return (
                  <g transform={`translate(${roof.x}, ${roof.y})`}>
                    <rect x="-34" y="10.5" width="68" height="4" rx="2" fill="#233743" />
                    <rect
                      x="-34"
                      y="10.5"
                      rx="2"
                      width={(68 * snapshot.loadedOnTimeCount) / Math.max(1, summary.totalOrders)}
                      height="4"
                      fill="#4bf4ae"
                    />
                    <rect x={-32} y={-9.5} width={64} height={17.5} rx={4.5} fill="#172126" opacity={0.92} />
                    <text
                      x={0}
                      y={2.5}
                      textAnchor="middle"
                      fontSize={9.6}
                      fontWeight={700}
                      fill="#8BF0C6"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {snapshot.loadedOnTimeCount}/{summary.totalOrders}
                    </text>
                  </g>
                );
              })()}
            </g>
          )}

          {/* Clickable Isometric Parcels */}
          {visibleParcels.map(({ parcel, pos }) => {
            const isSelected = !spoilerFree && selectedGiftId === parcel.id;
            const showProduct =
              product !== 'gift' &&
              product !== 'box' &&
              parcel.phase !== 'stranded' &&
              parcel.stationId !== layout.exitStationId;
            const center = iso(pos.gx + 0.28, pos.gy + 0.28, pos.gz + 0.25);
            const isStranded = snapshot.cutoffReached && !liveOnly && parcel.phase === 'stranded';

            return (
              <g
                key={parcel.id}
                data-gift-id={parcel.id}
                data-viral={parcel.isViral ? 'true' : 'false'}
                data-phase={parcel.phase}
                onClick={() => {
                  if (!spoilerFree) onSelectGift(parcel.id);
                }}
                className={spoilerFree ? undefined : 'cursor-pointer'}
              >
                <title>
                  {spoilerFree
                    ? `${parcel.id} (${parcel.itemName})`
                    : `${parcel.id} (${parcel.itemName}) · Click to inspect full path & wait trace`}
                </title>
                {isSelected && (
                  <ellipse
                    cx={center.x}
                    cy={center.y + 4}
                    rx={15.5}
                    ry={9.8}
                    fill="none"
                    stroke="#C63F2C"
                    strokeWidth={2.5}
                    opacity={0.85 + 0.15 * Math.cos(time * 0.36)}
                    className="parcel-selected-ring"
                    pointerEvents="none"
                  />
                )}
                {showProduct ? (
                  <g
                    transform={`translate(${center.x} ${center.y}) scale(${parcel.phase === 'queued' ? 0.71 : 0.9})`}
                  >
                    <ellipse rx="14" ry="6" cy="6" fill="#1c2e45" opacity=".29" />
                    <ProductIcon kind={product} />
                  </g>
                ) : (
                  <>
                    <IsoBox
                      gx={pos.gx}
                      gy={pos.gy}
                      gz={pos.gz}
                      dx={0.54}
                      dy={0.54}
                      dz={0.42}
                      top={isStranded ? '#F3B4A8' : parcel.isViral ? '#F6B8E5' : '#E5BA84'}
                      left={isStranded ? '#D97260' : parcel.isViral ? '#D964B8' : '#C9965B'}
                      right={isStranded ? '#B44B39' : parcel.isViral ? '#A83889' : '#A67641'}
                      stroke={isSelected ? '#172126' : 'rgba(23,33,38,0.34)'}
                      strokeWidth={isSelected ? 1.5 : 0.7}
                    />
                    {(() => {
                      const rA = iso(pos.gx + 0.27, pos.gy, pos.gz + 0.43);
                      const rB = iso(pos.gx + 0.27, pos.gy + 0.54, pos.gz + 0.43);
                      const rC = iso(pos.gx, pos.gy + 0.27, pos.gz + 0.43);
                      const rD = iso(pos.gx + 0.54, pos.gy + 0.27, pos.gz + 0.43);
                      return (
                        <g pointerEvents="none">
                          <line
                            x1={rA.x}
                            y1={rA.y}
                            x2={rB.x}
                            y2={rB.y}
                            stroke={parcel.ribbonColor}
                            strokeWidth={1.7}
                          />
                          <line
                            x1={rC.x}
                            y1={rC.y}
                            x2={rD.x}
                            y2={rD.y}
                            stroke={parcel.ribbonColor}
                            strokeWidth={1.7}
                          />
                        </g>
                      );
                    })()}
                  </>
                )}
                {isSelected && (
                  <g transform={`translate(${center.x}, ${center.y - 21})`} pointerEvents="none">
                    <rect x={-32} y={-8.5} width={64} height={16} rx={4} fill="#172126" />
                    <text
                      x={0}
                      y={2.5}
                      textAnchor="middle"
                      fontSize={8.4}
                      fontWeight={700}
                      fill="#F7E3A8"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {parcel.id}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          <FloorLighting
            snapshot={snapshot}
            config={config}
            project={iso}
            night={night}
            reducedMotion={reducedMotion}
          />
          <Snowfall time={time} heavy={snapshot.snowing} />
          {/* Station Badges */}
          {layout.stations.map((st) => {
            const stSnap = snapshot.stations[st.id];
            const stSummary = summary.perStation[st.id];
            const qCount = stSnap.queuedIds.length;
            const hot =
              !liveOnly && (qCount >= 6 || (stSnap.hardwareCapped && qCount >= 3) || stSnap.failedUnits > 0);
            const lblY = st.gridY < 4.5 ? st.gridY + 4.0 : Math.min(9.5, st.gridY + 3.15);
            const labelPos = iso(st.gridX, lblY, 0.02);

            return (
              <g
                key={`lbl-${st.id}`}
                transform={`translate(${labelPos.x}, ${labelPos.y})`}
                pointerEvents="none"
              >
                {(stSnap.sickWorkers > 0 || stSnap.failedUnits > 0) && (
                  <g transform="translate(0 29)">
                    <rect
                      x="-37"
                      y="-9"
                      width="74"
                      height="16"
                      rx="4"
                      fill="#b33011"
                      stroke="#fff"
                      strokeWidth="1"
                    />
                    <text y="3" fontSize="9" fontWeight="800" fill="white" textAnchor="middle">
                      {stSnap.sickWorkers > 0
                        ? `${stSnap.sickWorkers} out sick`
                        : `${stSnap.failedUnits} jammed`}
                    </text>
                  </g>
                )}
                <rect x={-55} y={-9} width={110} height={33} rx={7} fill="#0a2438" opacity=".25" />
                <rect
                  x={-55}
                  y={-13}
                  width={110}
                  height={33}
                  rx={7}
                  fill={hot ? '#bf3d22' : '#102f49'}
                  stroke="#fff"
                  strokeWidth={1.15}
                />
                <text
                  x={0}
                  y={1}
                  textAnchor="middle"
                  fontSize={Math.min(12.1, 178 / st.label.length)}
                  fontWeight={750}
                  fill="white"
                >
                  {st.label}
                </text>
                <text
                  x={0}
                  y={13.5}
                  textAnchor="middle"
                  fontSize={10.5}
                  fontWeight={650}
                  fill={hot ? '#fff2ce' : '#93f4e0'}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {liveOnly ? `Queue ${qCount}` : `Q:${qCount} · ${stSummary.effectiveCapacityPerMin}/m`}
                </text>
              </g>
            );
          })}
        </svg>

        {!following && (!spoilerFree || zoom > 1) && (
          <div className="hidden sm:block absolute bottom-2.5 left-3 text-[11px] text-[#4C5B64] bg-[#FCF9F2]/92 backdrop-blur-xs px-2.5 py-0.5 rounded-md border border-[#DDD1BC]">
            {zoom > 1 ? 'Drag to pan the floor' : 'Select a parcel to trace its journey'}
          </div>
        )}
      </div>

      {/* Live Metrics Row */}
      {liveOnly ? (
        <div className="world-metrics grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E8DEC9] border-t border-[#E8DEC9] bg-[#FCF9F2] text-center">
          <div className="py-2.5 px-2">
            <div className="text-[10px] uppercase tracking-wider text-[#5E6D77] font-semibold">
              Arrived So Far
            </div>
            <div className="font-mono-num font-bold text-sm text-[#172126] mt-0.5">
              {snapshot.arrivedCount}/{summary.totalOrders}
            </div>
          </div>
          <div className="py-2.5 px-2">
            <div className="text-[10px] uppercase tracking-wider text-[#5E6D77] font-semibold">
              Waiting in Queues
            </div>
            <div
              className={`font-mono-num font-bold text-sm mt-0.5 ${totalQueuedNow >= 6 ? 'text-[#C68122]' : 'text-[#172126]'}`}
            >
              {totalQueuedNow} {totalQueuedNow === 1 ? 'parcel' : 'parcels'}
            </div>
          </div>
          <div className="py-2.5 px-2">
            <div className="text-[10px] uppercase tracking-wider text-[#5E6D77] font-semibold">
              Loaded on Vehicle
            </div>
            <div className="font-mono-num font-bold text-sm text-[#1E6B52] mt-0.5">
              {snapshot.loadedOnTimeCount}
            </div>
          </div>
          <div className="py-2.5 px-2">
            <div className="text-[10px] uppercase tracking-wider text-[#5E6D77] font-semibold">
              Carrier Cutoff
            </div>
            <div className="font-mono-num font-bold text-sm text-[#172126] mt-0.5">{cutoffClock}</div>
          </div>
        </div>
      ) : (
        <div className="world-metrics grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E8DEC9] border-t border-[#E8DEC9] bg-[#FCF9F2] text-center">
          <div className="py-2.5 px-2">
            <div className="text-[10px] uppercase tracking-wider text-[#5E6D77] font-semibold">
              Shipped On Time
            </div>
            <div className="font-mono-num font-bold text-sm text-[#1E6B52] mt-0.5">
              {summary.shippedOnTime}/{summary.totalOrders}{' '}
              <span className="text-[11px] font-medium text-[#5E6D77]">({summary.onTimeRate}%)</span>
            </div>
          </div>
          <div className="py-2.5 px-2">
            <div className="text-[10px] uppercase tracking-wider text-[#5E6D77] font-semibold">
              Missed Cutoff
            </div>
            <div
              className={`font-mono-num font-bold text-sm mt-0.5 ${summary.missedCutoff > 0 ? 'text-[#C63F2C]' : 'text-[#1E6B52]'}`}
            >
              {summary.missedCutoff}{' '}
              {summary.missedCutoff === 1
                ? layout.itemNoun
                : `${layout.itemNoun}${layout.itemNoun.endsWith('x') ? 'es' : 's'}`}
            </div>
          </div>
          <div className="py-2.5 px-2">
            <div className="text-[10px] uppercase tracking-wider text-[#5E6D77] font-semibold">
              Top Bottleneck
            </div>
            <div className="font-semibold text-xs text-[#172126] mt-1 truncate">
              {summary.perStation[summary.bottleneckStation].label}
              {summary.perStation[summary.bottleneckStation].hardwareCapped ? ' (Cap)' : ''}
            </div>
          </div>
          <div className="py-2.5 px-2">
            <div className="text-[10px] uppercase tracking-wider text-[#5E6D77] font-semibold">
              Avg Wait / Peak Q
            </div>
            <div className="font-mono-num font-bold text-xs text-[#172126] mt-1">
              {formatDuration(summary.avgTotalWaitSec)} · Q
              {summary.perStation[summary.bottleneckStation].peakQueue}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
