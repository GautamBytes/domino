import { FacilityLayoutSchema, type FacilityLayout } from './types';

export type GraphErrorCode =
  | 'schema-invalid'
  | 'duplicate-station'
  | 'missing-entry'
  | 'missing-exit'
  | 'invalid-edge-endpoint'
  | 'self-loop'
  | 'cycle-detected'
  | 'unreachable-station'
  | 'dead-end-station'
  | 'layout-collision';

export interface GraphValidationError {
  code: GraphErrorCode;
  message: string;
  stationIds?: string[];
}

export type GraphValidationResult =
  | { valid: true; layout: FacilityLayout }
  | { valid: false; errors: GraphValidationError[] };

const MIN_STATION_SPACING = 2.5;

export function validateFacilityLayout(raw: unknown): GraphValidationResult {
  const parsed = FacilityLayoutSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      valid: false,
      errors: parsed.error.issues.map((issue) => ({
        code: 'schema-invalid',
        message: `${issue.path.join('.') || 'layout'}: ${issue.message}`,
      })),
    };
  }

  const layout = parsed.data;
  const errors: GraphValidationError[] = [];
  const stationMap = new Map<string, (typeof layout.stations)[number]>();

  for (const st of layout.stations) {
    if (stationMap.has(st.id)) {
      errors.push({
        code: 'duplicate-station',
        message: `Duplicate station id "${st.id}".`,
        stationIds: [st.id],
      });
    }
    stationMap.set(st.id, st);
  }

  if (!stationMap.has(layout.entryStationId)) {
    errors.push({
      code: 'missing-entry',
      message: `Entry station "${layout.entryStationId}" does not exist.`,
    });
  }
  if (!stationMap.has(layout.exitStationId)) {
    errors.push({
      code: 'missing-exit',
      message: `Exit station "${layout.exitStationId}" does not exist.`,
    });
  }

  const adj = new Map<string, string[]>();
  const revAdj = new Map<string, string[]>();
  for (const id of stationMap.keys()) {
    adj.set(id, []);
    revAdj.set(id, []);
  }

  for (const edge of layout.edges) {
    if (!stationMap.has(edge.from) || !stationMap.has(edge.to)) {
      errors.push({
        code: 'invalid-edge-endpoint',
        message: `Route edge "${edge.from} -> ${edge.to}" references an unknown station.`,
        stationIds: [edge.from, edge.to],
      });
      continue;
    }
    if (edge.from === edge.to) {
      errors.push({
        code: 'self-loop',
        message: `Station "${edge.from}" cannot route to itself.`,
        stationIds: [edge.from],
      });
      continue;
    }
    adj.get(edge.from)!.push(edge.to);
    revAdj.get(edge.to)!.push(edge.from);
  }

  const color = new Map<string, 0 | 1 | 2>();
  for (const id of stationMap.keys()) color.set(id, 0);

  let cycleFound = false;
  const dfsCycle = (u: string) => {
    color.set(u, 1);
    for (const v of adj.get(u) ?? []) {
      const c = color.get(v) ?? 0;
      if (c === 1) {
        cycleFound = true;
        errors.push({
          code: 'cycle-detected',
          message: `Workflow graph contains a cycle involving "${u}" and "${v}".`,
          stationIds: [u, v],
        });
      } else if (c === 0) {
        dfsCycle(v);
      }
    }
    color.set(u, 2);
  };

  for (const id of stationMap.keys()) {
    if (color.get(id) === 0 && !cycleFound) dfsCycle(id);
  }

  // Check cycles across every possible route, but prove reachability with backup lanes off.
  for (const id of stationMap.keys()) {
    adj.set(id, []);
    revAdj.set(id, []);
  }
  for (const edge of layout.edges) {
    if (edge.isBackupRoute || !edge.enabled || !stationMap.has(edge.from) || !stationMap.has(edge.to))
      continue;
    adj.get(edge.from)?.push(edge.to);
    revAdj.get(edge.to)?.push(edge.from);
  }
  if (stationMap.has(layout.entryStationId)) {
    const reachable = new Set<string>();
    const queue = [layout.entryStationId];
    reachable.add(layout.entryStationId);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const nxt of adj.get(cur) ?? []) {
        if (!reachable.has(nxt)) {
          reachable.add(nxt);
          queue.push(nxt);
        }
      }
    }
    for (const id of stationMap.keys()) {
      if (!reachable.has(id)) {
        errors.push({
          code: 'unreachable-station',
          message: `Station "${id}" is unreachable from entry "${layout.entryStationId}".`,
          stationIds: [id],
        });
      }
    }
  }

  if (stationMap.has(layout.exitStationId)) {
    const canExit = new Set<string>();
    const queue = [layout.exitStationId];
    canExit.add(layout.exitStationId);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const prev of revAdj.get(cur) ?? []) {
        if (!canExit.has(prev)) {
          canExit.add(prev);
          queue.push(prev);
        }
      }
    }
    for (const id of stationMap.keys()) {
      if (!canExit.has(id)) {
        errors.push({
          code: 'dead-end-station',
          message: `Station "${id}" has no path to exit "${layout.exitStationId}".`,
          stationIds: [id],
        });
      }
    }
  }

  for (let i = 0; i < layout.stations.length; i++) {
    for (let j = i + 1; j < layout.stations.length; j++) {
      const a = layout.stations[i];
      const b = layout.stations[j];
      const dist = Math.hypot(a.gridX - b.gridX, a.gridY - b.gridY);
      if (dist < MIN_STATION_SPACING) {
        errors.push({
          code: 'layout-collision',
          message: `Stations "${a.label}" and "${b.label}" overlap in floor geometry (distance ${dist.toFixed(1)} < ${MIN_STATION_SPACING}).`,
          stationIds: [a.id, b.id],
        });
      }
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }
  return { valid: true, layout };
}
