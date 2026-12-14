import { useRef, useState } from 'react';
import { ArrowRight, Check, Grip, X, Undo2 } from 'lucide-react';
import { validateFacilityLayout } from '../domain/graphValidator';
import type { FacilityLayout, StationNode } from '../domain/types';

type Props = { layout: FacilityLayout; apply: (value: FacilityLayout) => void; close: () => void };
const x = (s: StationNode) => 45 + s.gridX * 31;
const y = (s: StationNode) => 30 + s.gridY * 33;
export function FloorPlanner({ layout, apply, close }: Props) {
  const [draft, setDraft] = useState(layout);
  const [active, select] = useState(layout.entryStationId);
  const surface = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const { stations, edges } = draft;
  const station = (id: string) => stations.find((s) => s.id === id)!;
  const selected = station(active);
  const update = (id: string, patch: Partial<StationNode>) =>
    setDraft((d) => ({ ...d, stations: d.stations.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
  function point(e: React.PointerEvent) {
    return new DOMPoint(e.clientX, e.clientY).matrixTransform(surface.current!.getScreenCTM()!.inverse());
  }
  function position(id: string, gx: number, gy: number) {
    const bound = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(v * 10) / 10));
    update(id, { gridX: bound(gx, 0.5, 22), gridY: bound(gy, 0.8, 7.5) });
  }
  const check = validateFacilityLayout(draft);

  const error = !check.valid
    ? check.errors[0].message
    : stations.some((s) => !s.label.trim())
      ? 'Name this station.'
      : '';
  return (
    <div role="dialog" aria-modal="true" aria-label="Floor editor" className="planner-shell">
      <section className="planner">
        <div className="tool-line">
          <h2>Floor editor</h2>
          <button onClick={close} aria-label="Close floor editor">
            <X />
          </button>
        </div>
        <p>
          Drag stations to move them. Select a station to edit its name and outgoing routes. Arrow keys move
          the selected station.
        </p>
        <svg
          ref={surface}
          className="plan-map"
          viewBox="0 0 785 330"
          onPointerMove={(e) => {
            if (!drag.current) return;
            const p = point(e);
            const { id, dx, dy } = drag.current;
            position(id, (p.x - dx - 45) / 31, (p.y - dy - 30) / 33);
          }}
          onLostPointerCapture={() => {
            drag.current = null;
          }}
        >
          <defs>
            <pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1.25" fill="#a4becc" />
            </pattern>
            <marker id="head" markerWidth="8" markerHeight="6" refX="7" refY="3" orient="auto">
              <path d="M0 0L8 3L0 6Z" fill="#0c807a" />
            </marker>
          </defs>
          <rect width="100%" height="100%" fill="url(#dots)" />
          {edges.map((e, i) => {
            const a = station(e.from),
              b = station(e.to);
            const angle = Math.atan2(y(b) - y(a), x(b) - x(a));
            return (
              <line
                key={i}
                x1={x(a)}
                y1={y(a)}
                x2={x(b) - Math.cos(angle) * 29}
                y2={y(b) - Math.sin(angle) * 29}
                stroke="#0c807a"
                strokeWidth={3}
                strokeDasharray={e.isBackupRoute ? '6 5' : undefined}
                markerEnd="url(#head)"
              />
            );
          })}
          {stations.map((s, i) => (
            <g
              key={s.id}
              transform={`translate(${x(s)},${y(s)})`}
              role="button"
              aria-label={'Move ' + s.label}
              tabIndex={0}
              onFocus={() => select(s.id)}
              onKeyDown={(e) => {
                if (!e.key.startsWith('Arrow')) return;
                e.preventDefault();
                e.stopPropagation();
                position(
                  s.id,
                  s.gridX + (e.key === 'ArrowLeft' ? -0.5 : e.key === 'ArrowRight' ? 0.5 : 0),
                  s.gridY + (e.key === 'ArrowUp' ? -0.5 : e.key === 'ArrowDown' ? 0.5 : 0)
                );
              }}
              onPointerDown={(e) => {
                const p = point(e);
                select(s.id);
                drag.current = { id: s.id, dx: p.x - x(s), dy: p.y - y(s) };
                surface.current!.setPointerCapture(e.pointerId);
              }}
            >
              <circle r="25" fill={active === s.id ? '#087d70' : '#152e49'} stroke="white" strokeWidth="3" />
              <text textAnchor="middle" y="6" fill="white" fontSize="17" fontWeight="800">
                {i + 1}
              </text>
              <text
                y="43"
                textAnchor="middle"
                fontSize="14"
                fontWeight="700"
                stroke="#edf6fa"
                strokeWidth="5"
                paintOrder="stroke"
              >
                {s.label.slice(0, 16)}
              </text>
            </g>
          ))}
        </svg>
        <div className="station-pick">
          {stations.map((s, i) => (
            <button className={active === s.id ? 'chosen' : ''} key={s.id} onClick={() => select(s.id)}>
              {i + 1} · {s.label}
            </button>
          ))}
        </div>
        <div className="edit-row">
          <Grip size={18} />
          <input
            aria-label="Station name"
            value={selected.label}
            maxLength={36}
            onChange={(e) => update(active, { label: e.target.value })}
          />
          <span>
            Column {selected.gridX} · Row {selected.gridY}
          </span>
        </div>
        {active !== layout.exitStationId && (
          <div className="routes">
            <b>Send work to</b>
            {stations
              .filter((s) => s.id !== active && s.id !== layout.entryStationId)
              .map((s) => {
                const edge = edges.find((e) => e.from === active && e.to === s.id && !e.isBackupRoute);
                return (
                  <label key={s.id}>
                    <input
                      type="checkbox"
                      checked={!!edge}
                      onChange={() =>
                        setDraft({
                          ...draft,
                          edges: edge
                            ? edges.filter((e) => e !== edge)
                            : [
                                ...edges,
                                { from: active, to: s.id, weight: 1, enabled: true, isBackupRoute: false },
                              ],
                        })
                      }
                    />
                    {s.label}
                    {edge?.isBackupRoute ? ' (backup)' : ''}
                    {edge && !edge.isBackupRoute && (
                      <input
                        aria-label={'Routing weight to ' + s.label}
                        type="number"
                        min=".05"
                        max={10}
                        step=".05"
                        value={edge.weight}
                        onChange={(ev) =>
                          setDraft({
                            ...draft,
                            edges: edges.map((e) =>
                              e === edge ? { ...e, weight: Number(ev.target.value) } : e
                            ),
                          })
                        }
                      />
                    )}
                  </label>
                );
              })}
          </div>
        )}
        {edges
          .filter((e) => e.from === active && e.isBackupRoute)
          .map((e) => (
            <small key={e.to}>
              Backup lane to {station(e.to).label} · {Math.round(e.weight * 100)}% of orders eligible when
              rerouting
            </small>
          ))}
        <p className="plan-help" role="status">
          {error ||
            'Routing weights split arrivals proportionally. Dashed lines are backup routes. Applying starts a fresh shift with your current demand and staffing.'}
        </p>
        <div className="tool-line">
          <button onClick={() => setDraft(layout)}>
            <Undo2 size={16} /> Reset edits
          </button>
          <button className="save-plan" disabled={!!error} onClick={() => apply(draft)}>
            <Check size={16} />
            Apply layout
            <ArrowRight size={16} />
          </button>
        </div>
      </section>
    </div>
  );
}
