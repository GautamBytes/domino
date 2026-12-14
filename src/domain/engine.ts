import {
  type ActiveDisasterState,
  type DisasterIncident,
  type FacilityLayout,
  type GiftCategory,
  type IncidentImpact,
  type LiveParcelState,
  type LiveStationSnapshot,
  type ParcelOrder,
  type ParcelTrace,
  type RouteEdge,
  type ScenarioConfig,
  type SimulationResult,
  type SimulationSnapshot,
  type SimulationSummary,
  type StationNode,
  type StationSummary,
  type StationVisit,
  type TimedIntervention,
} from './types';

export const INBOUND_CONVEYOR_SEC = 5;
export const INTER_STATION_CONVEYOR_SEC = 8;
export const OUTBOUND_CONVEYOR_SEC = 5;
export const MAX_TOTAL_PARCELS_WITH_VIRAL = 25_000;

const CATALOG_BY_THEME: Record<
  FacilityLayout['theme'],
  ReadonlyArray<{ itemName: string; category: GiftCategory; ribbonColor: string }>
> = {
  'holiday-fulfilment': [
    { itemName: 'Cedar Train Set', category: 'toy', ribbonColor: '#C84B31' },
    { itemName: 'Merino Scarf', category: 'apparel', ribbonColor: '#2E6F5E' },
    { itemName: 'Brass Compass', category: 'home', ribbonColor: '#C98A2B' },
    { itemName: 'Winter Almanac', category: 'book', ribbonColor: '#3B5B8A' },
    { itemName: 'Spiced Cocoa Tin', category: 'home', ribbonColor: '#9E3E4B' },
    { itemName: 'Knit Mittens', category: 'apparel', ribbonColor: '#2F7D75' },
    { itemName: 'Glass Snowglobe', category: 'toy', ribbonColor: '#56649B' },
    { itemName: 'Pour-Over Kettle', category: 'home', ribbonColor: '#B85D3B' },
    { itemName: 'Fable Anthology', category: 'book', ribbonColor: '#486F4B' },
    { itemName: 'Pine Candle Trio', category: 'home', ribbonColor: '#A94F64' },
  ],
  'artisan-bakery': [
    { itemName: 'Sourdough Boule', category: 'home', ribbonColor: '#B86A2B' },
    { itemName: 'Cardamom Babka', category: 'home', ribbonColor: '#A94438' },
    { itemName: 'Almond Croissant Box', category: 'home', ribbonColor: '#C98A2B' },
    { itemName: 'Pear Frangipane Tart', category: 'home', ribbonColor: '#2E6F5E' },
    { itemName: 'Dark Chocolate Yule Log', category: 'home', ribbonColor: '#5B3A29' },
    { itemName: 'Gingerbread Tin', category: 'home', ribbonColor: '#9E3E4B' },
  ],
  'repair-lab': [
    { itemName: 'Pro Laptop 14"', category: 'home', ribbonColor: '#2F6E8A' },
    { itemName: 'Studio Headphones', category: 'home', ribbonColor: '#3B5B8A' },
    { itemName: 'Handheld Console', category: 'toy', ribbonColor: '#56649B' },
    { itemName: 'Mirrorless Camera', category: 'home', ribbonColor: '#2E6F5E' },
    { itemName: 'Tablet Digitizer', category: 'home', ribbonColor: '#B85D3B' },
    { itemName: 'Smart Watch Ultra', category: 'apparel', ribbonColor: '#7C4B8A' },
  ],
};

const ROUTE_TAGS = ['North Van', 'Express Air', 'City Courier', 'Harbour Bay', 'Overnight'] as const;

export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundTenth(value: number): number {
  return Math.round(value * 10) / 10;
}

export function computeEffectiveCutoffSec(config: ScenarioConfig, asOfSec = Infinity): number {
  let cutoffSec = config.cutoffMin * 60;
  const changes = [
    ...config.incidents
      .filter((i) => i.kind === 'early_truck')
      .map((i) => ({ time: i.startMin * 60, delta: -i.magnitude * 60 })),
    ...config.interventions
      .filter((i) => i.kind === 'extend_cutoff')
      .map((i) => ({ time: i.effectiveSec, delta: i.delta * 60 })),
  ].sort((a, b) => a.time - b.time);
  for (const { time, delta } of changes) {
    if (time > asOfSec || time >= cutoffSec) break;
    cutoffSec = Math.max(600, time, cutoffSec + delta);
  }
  return Math.max(10 * 60, cutoffSec);
}

function surgeVolume(base: number, windowMin: number, inc: DisasterIncident) {
  return Math.round((base * inc.durationMin * (inc.magnitude - 1)) / windowMin);
}

export function projectedOrderCount(config: ScenarioConfig): number {
  const base = Math.round(config.baseOrders * config.demandMultiplier);
  return config.incidents.reduce(
    (total, inc) =>
      inc.kind === 'viral_surge' ? total + surgeVolume(base, config.arrivalWindowMin, inc) : total,
    base
  );
}

export function generateArrivals(config: ScenarioConfig): ParcelOrder[] {
  if (projectedOrderCount(config) > MAX_TOTAL_PARCELS_WITH_VIRAL) {
    throw new RangeError('This shift exceeds 25,000 parcels. Reduce the volume or remove a spike.');
  }
  const rng = mulberry32(config.seed);
  const routeRng = mulberry32((config.seed ^ 0x9e3779b9) >>> 0);
  const totalBase = Math.max(1, Math.round(config.baseOrders * config.demandMultiplier));
  const windowSec = config.arrivalWindowMin * 60;
  const products = CATALOG_BY_THEME[config.layout.theme];
  const catalog =
    config.layout.catalog?.map((itemName, i) => ({ ...products[i % products.length], itemName })) ?? products;

  const rawTimes: number[] = [];
  for (let i = 0; i < totalBase; i++) {
    const u = (i + 0.15 + rng() * 0.7) / totalBase;
    const waveWarp = 0.045 * Math.sin(u * Math.PI * 4);
    const clamped = Math.min(0.995, Math.max(0.002, u + waveWarp));
    rawTimes.push(roundTenth(clamped * windowSec));
  }
  rawTimes.sort((a, b) => a - b);

  const prefix = config.layout.catalog
    ? 'ORD'
    : config.layout.theme === 'artisan-bakery'
      ? 'BAKE'
      : config.layout.theme === 'repair-lab'
        ? 'RMA'
        : 'GIFT';

  const baseOrders: ParcelOrder[] = rawTimes.map((arrivalSec, idx) => {
    const catalogItem = catalog[Math.floor(rng() * catalog.length)];
    const routeTag = ROUTE_TAGS[Math.floor(rng() * ROUTE_TAGS.length)];
    const complexityFactor = roundTenth(0.88 + rng() * 0.24);
    const index = idx + 1;
    return {
      id: `${prefix}-${String(index).padStart(3, '0')}`,
      index,
      itemName: catalogItem.itemName,
      routeTag,
      category: catalogItem.category,
      ribbonColor: catalogItem.ribbonColor,
      arrivalSec,
      complexityFactor,
      routeRoll: routeRng(),
      isViral: false,
    };
  });

  const viralIncidents = config.incidents.filter((inc) => inc.kind === 'viral_surge');
  if (viralIncidents.length === 0) {
    return baseOrders;
  }

  const viralRng = mulberry32((config.seed ^ 0x5f3759df) >>> 0);
  const viralOrders: ParcelOrder[] = [];
  let viralCounter = 0;

  for (const inc of viralIncidents) {
    const startSec = inc.startMin * 60;
    const durSec = Math.max(60, inc.durationMin * 60);
    const count = surgeVolume(totalBase, config.arrivalWindowMin, inc);

    const times: number[] = [];
    for (let j = 0; j < count; j++) {
      const frac = (j + 0.1 + viralRng() * 0.8) / Math.max(1, count);
      times.push(roundTenth(startSec + frac * durSec));
    }
    times.sort((a, b) => a - b);

    for (const arrivalSec of times) {
      viralCounter++;
      const catalogItem = catalog[Math.floor(viralRng() * catalog.length)];
      const routeTag = ROUTE_TAGS[Math.floor(viralRng() * ROUTE_TAGS.length)];
      viralOrders.push({
        id: `VIRAL-${String(viralCounter).padStart(3, '0')}`,
        index: baseOrders.length + viralCounter,
        itemName: catalogItem.itemName,
        routeTag,
        category: catalogItem.category,
        ribbonColor: '#D926A9',
        arrivalSec,
        complexityFactor: roundTenth(0.9 + viralRng() * 0.2),
        routeRoll: viralRng(),
        isViral: true,
        sourceIncidentId: inc.id,
      });
    }
  }

  return [...baseOrders, ...viralOrders].sort((a, b) => a.arrivalSec - b.arrivalSec || a.index - b.index);
}

interface EffectiveStationAtTime {
  workers: number;
  equipmentUnits: number;
  effectiveServers: number;
  failedUnits: number;
  sickWorkers: number;
  powerOut: boolean;
  snowing: boolean;
  serviceMultiplier: number;
  rerouteActive: boolean;
  activeIncidentIds: string[];
}

export function getEffectiveStationAtTime(
  station: StationNode,
  nowSec: number,
  incidents: DisasterIncident[],
  interventions: TimedIntervention[]
): EffectiveStationAtTime {
  let addedStaff = 0;
  let removedStaff = 0;
  let addedEquipment = 0;
  let rerouteActive = false;

  for (const iv of interventions) {
    if (iv.effectiveSec > nowSec + 1e-6) continue;
    if (iv.kind === 'add_staff' && iv.targetStationId === station.id) {
      addedStaff += iv.delta;
    } else if (iv.kind === 'add_equipment' && iv.targetStationId === station.id) {
      addedEquipment += iv.delta;
    } else if (iv.kind === 'reassign_staff') {
      if (iv.targetStationId === station.id) addedStaff += iv.delta;
      if (iv.sourceStationId === station.id) removedStaff += iv.delta;
    } else if (iv.kind === 'enable_reroute') {
      rerouteActive = true;
    }
  }

  let failedUnits = 0;
  let sickWorkers = 0;
  let powerOut = false;
  let snowing = false;
  const activeIncidentIds: string[] = [];

  for (const inc of incidents) {
    const startSec = inc.startMin * 60;
    const endSec = (inc.startMin + inc.durationMin) * 60;
    if (nowSec < startSec || nowSec >= endSec) continue;

    if (inc.kind === 'equipment_failure' && inc.targetStationId === station.id) {
      failedUnits += inc.magnitude;
      activeIncidentIds.push(inc.id);
    } else if (inc.kind === 'workforce_illness' && inc.targetStationId === station.id) {
      sickWorkers += inc.magnitude;
      activeIncidentIds.push(inc.id);
    } else if (inc.kind === 'power_outage' && station.powerRequired) {
      powerOut = true;
      activeIncidentIds.push(inc.id);
    } else if (inc.kind === 'snowstorm_delay') {
      snowing = true;
      if (station.archetype === 'dock') {
        activeIncidentIds.push(inc.id);
      }
    }
  }

  const workers = Math.max(0, station.workers + addedStaff - removedStaff - sickWorkers);
  const equipmentUnits = Math.max(0, station.equipmentUnits + addedEquipment - failedUnits);
  let effectiveServers = powerOut ? 0 : Math.min(workers, equipmentUnits);
  if (snowing && station.archetype === 'dock' && effectiveServers > 1) {
    effectiveServers = Math.max(1, effectiveServers - 1);
  }
  const serviceMultiplier = snowing && station.archetype === 'dock' ? 2.6 : 1.0;

  return {
    workers,
    equipmentUnits,
    effectiveServers,
    failedUnits,
    sickWorkers,
    powerOut,
    snowing,
    serviceMultiplier,
    rerouteActive,
    activeIncidentIds,
  };
}

interface InternalEvent {
  timeSec: number;
  priority: number;
  kind: 'STATION_COMPLETE' | 'STATION_ARRIVAL' | 'STATE_CHANGE';
  parcelIdx: number;
  stationId: string;
  workerSlot?: number;
}

function insertEvent(events: InternalEvent[], ev: InternalEvent): void {
  let lo = 0;
  let hi = events.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    const cur = events[mid];
    if (
      cur.timeSec < ev.timeSec ||
      (cur.timeSec === ev.timeSec &&
        (cur.priority < ev.priority || (cur.priority === ev.priority && cur.parcelIdx < ev.parcelIdx)))
    ) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  events.splice(lo, 0, ev);
}

function chooseNextStationId(
  order: ParcelOrder,
  fromStationId: string,
  edges: RouteEdge[],
  rerouteActive: boolean,
  queues: Map<string, number[]>
): string | null {
  const outgoing = edges.filter((e) => e.from === fromStationId);
  if (outgoing.length === 0) return null;

  const primaryEdges = outgoing.filter((e) => !e.isBackupRoute && e.enabled !== false);
  const backupEdges = outgoing.filter((e) => e.isBackupRoute && (e.enabled || rerouteActive));

  if (backupEdges.length > 0 && primaryEdges.length > 0) {
    const primaryTargetQ = queues.get(primaryEdges[0].to)?.length ?? 0;
    if (primaryTargetQ >= 4 && order.routeRoll < backupEdges[0].weight) {
      return backupEdges[0].to;
    }
  }

  const active = primaryEdges.length > 0 ? primaryEdges : backupEdges;
  if (active.length === 0) return null;
  if (active.length === 1) return active[0].to;

  const totalWeight = active.reduce((s, e) => s + e.weight, 0);
  let cursor = order.routeRoll * totalWeight;
  for (const edge of active) {
    cursor -= edge.weight;
    if (cursor <= 0) return edge.to;
  }
  return active[active.length - 1].to;
}

// One power clock drives event deadlines, in-flight animation and utilization.
function powerClock(incidents: DisasterIncident[]) {
  const outages = incidents
    .filter((inc) => inc.kind === 'power_outage')
    .map((inc) => ({
      start: roundTenth(inc.startMin * 60),
      end: roundTenth((inc.startMin + inc.durationMin) * 60),
    }))
    .sort((a, b) => a.start - b.start);
  const windows: typeof outages = [];
  for (const outage of outages) {
    const prev = windows[windows.length - 1];
    if (prev && prev.end >= outage.start) prev.end = Math.max(prev.end, outage.end);
    else windows.push(outage);
  }

  function finish(start: number, seconds: number): number {
    let end = roundTenth(start + seconds);
    for (const w of windows) {
      if (w.start >= end) break;
      if (w.end > start) end = roundTenth(end + w.end - Math.max(start, w.start));
    }
    return end;
  }

  function elapsed(start: number, end: number): number {
    let seconds = end - start;
    for (const w of windows) {
      if (w.start >= end) break;
      if (w.end > start) seconds -= Math.min(end, w.end) - Math.max(start, w.start);
    }
    return Math.max(0, seconds);
  }

  function progress(start: number, now: number, end: number): number {
    return elapsed(start, now) / Math.max(0.1, elapsed(start, end));
  }
  return { finish, elapsed, progress };
}

function isSnowingAt(nowSec: number, incidents: DisasterIncident[]): boolean {
  return incidents.some(
    (inc) =>
      inc.kind === 'snowstorm_delay' &&
      nowSec >= inc.startMin * 60 &&
      nowSec < (inc.startMin + inc.durationMin) * 60
  );
}

export function simulateFacility(config: ScenarioConfig): SimulationResult {
  const { layout, incidents, interventions } = config;
  const orders = generateArrivals(config);
  const power = powerClock(incidents);
  const baseCutoffSec = config.cutoffMin * 60;
  const effectiveCutoffSec = computeEffectiveCutoffSec(config);

  const stationMap = new Map<string, StationNode>();
  const queues = new Map<string, number[]>();
  const busySlots = new Map<string, Set<number>>();
  const peakQueueAcc = new Map<string, number>();
  const incidentPeakQueue = new Map<string, number>();

  for (const st of layout.stations) {
    stationMap.set(st.id, st);
    queues.set(st.id, []);
    busySlots.set(st.id, new Set<number>());
    peakQueueAcc.set(st.id, 0);
  }
  for (const inc of incidents) {
    incidentPeakQueue.set(inc.id, 0);
  }

  const parcelPaths: string[][] = orders.map(() => []);
  const parcelVisits: Array<Record<string, StationVisit>> = orders.map(() => ({}));
  const parcelLoadedSec: number[] = orders.map(() => 0);

  const eventQueue: InternalEvent[] = [];

  // The inbound belt preserves arrival order. Only its next drop belongs in the event queue.
  const scheduleInbound = (parcelIdx: number) => {
    if (parcelIdx >= orders.length) return;
    insertEvent(eventQueue, {
      timeSec: power.finish(orders[parcelIdx].arrivalSec, INBOUND_CONVEYOR_SEC),
      priority: 1,
      kind: 'STATION_ARRIVAL',
      parcelIdx,
      stationId: layout.entryStationId,
    });
  };
  scheduleInbound(0);

  for (const inc of incidents) {
    const startSec = roundTenth(inc.startMin * 60);
    const endSec = roundTenth((inc.startMin + inc.durationMin) * 60);
    insertEvent(eventQueue, {
      timeSec: startSec,
      priority: 2,
      kind: 'STATE_CHANGE',
      parcelIdx: -1,
      stationId: '*',
    });
    insertEvent(eventQueue, {
      timeSec: endSec,
      priority: 2,
      kind: 'STATE_CHANGE',
      parcelIdx: -1,
      stationId: '*',
    });
  }

  for (const iv of interventions) {
    insertEvent(eventQueue, {
      timeSec: roundTenth(iv.effectiveSec),
      priority: 2,
      kind: 'STATE_CHANGE',
      parcelIdx: -1,
      stationId: '*',
    });
  }

  // Recovery requires two or fewer parcels waiting at every affected station.
  // Save only the crossings so a long backlog never needs to rescan the parcel history.
  const congestion = new Map<string, Array<{ start: number; end: number }>>();
  const recordIncidentQueues = (nowSec: number) => {
    if (!incidents.length) return;
    for (const [id, queue] of queues) {
      const spans = congestion.get(id);
      const last = spans?.[spans.length - 1];
      if (queue.length > 2) {
        if (last?.end === Infinity) continue;
        const span = { start: nowSec, end: Infinity };
        if (spans) spans.push(span);
        else congestion.set(id, [span]);
      } else if (last?.end === Infinity) {
        last.end = nowSec;
      }
    }

    for (const inc of incidents) {
      const s = inc.startMin * 60;
      const e = (inc.startMin + inc.durationMin) * 60;
      if (nowSec < s || nowSec > e) continue;
      let relevantMax = 0;
      for (const st of layout.stations) {
        const applies =
          inc.kind === 'viral_surge' ||
          inc.kind === 'snowstorm_delay' ||
          (inc.kind === 'power_outage' && st.powerRequired) ||
          inc.targetStationId === st.id;
        if (applies) {
          relevantMax = Math.max(relevantMax, queues.get(st.id)?.length ?? 0);
        }
      }
      if (relevantMax > (incidentPeakQueue.get(inc.id) ?? 0)) {
        incidentPeakQueue.set(inc.id, relevantMax);
      }
    }
  };

  const startNextIfPossible = (stationId: string, nowSec: number): void => {
    const st = stationMap.get(stationId)!;
    const q = queues.get(stationId)!;
    const busy = busySlots.get(stationId)!;
    const eff = getEffectiveStationAtTime(st, nowSec, incidents, interventions);

    while (q.length > 0 && busy.size < eff.effectiveServers) {
      let freeSlot = 0;
      while (busy.has(freeSlot)) freeSlot++;
      if (freeSlot >= eff.effectiveServers) break;

      const parcelIdx = q.shift()!;
      busy.add(freeSlot);

      const visit = parcelVisits[parcelIdx][stationId];
      const serviceSec = roundTenth(
        st.serviceTimeSec * orders[parcelIdx].complexityFactor * eff.serviceMultiplier
      );
      const completedSec = st.powerRequired
        ? power.finish(nowSec, serviceSec)
        : roundTenth(nowSec + serviceSec);

      visit.workerSlot = freeSlot;
      visit.startedServiceSec = nowSec;
      visit.completedServiceSec = completedSec;
      visit.waitSec = roundTenth(nowSec - visit.enteredQueueSec);
      visit.serviceSec = serviceSec;

      const overlappingIncs = new Set<string>(visit.delayedByIncidents);
      for (const inc of incidents) {
        const s = inc.startMin * 60;
        const e = (inc.startMin + inc.durationMin) * 60;
        if (visit.completedServiceSec > s && visit.enteredQueueSec < e) {
          if (
            inc.kind === 'viral_surge' ||
            (inc.kind === 'power_outage' && st.powerRequired) ||
            (inc.kind === 'snowstorm_delay' && st.archetype === 'dock') ||
            inc.targetStationId === stationId
          ) {
            overlappingIncs.add(inc.id);
          }
        }
      }
      visit.delayedByIncidents = Array.from(overlappingIncs);

      insertEvent(eventQueue, {
        timeSec: completedSec,
        priority: 0,
        kind: 'STATION_COMPLETE',
        parcelIdx,
        stationId,
        workerSlot: freeSlot,
      });
    }
  };

  while (eventQueue.length > 0) {
    const ev = eventQueue.shift()!;

    if (ev.kind === 'STATE_CHANGE') {
      for (const st of layout.stations) {
        startNextIfPossible(st.id, ev.timeSec);
      }
      recordIncidentQueues(ev.timeSec);
      continue;
    }

    if (ev.kind === 'STATION_ARRIVAL') {
      if (ev.stationId === layout.entryStationId) scheduleInbound(ev.parcelIdx + 1);
      const st = stationMap.get(ev.stationId)!;
      const eff = getEffectiveStationAtTime(st, ev.timeSec, incidents, interventions);
      parcelPaths[ev.parcelIdx].push(ev.stationId);
      parcelVisits[ev.parcelIdx][ev.stationId] = {
        stationId: ev.stationId,
        workerSlot: 0,
        enteredQueueSec: ev.timeSec,
        startedServiceSec: ev.timeSec,
        completedServiceSec: ev.timeSec,
        waitSec: 0,
        serviceSec: 0,
        delayedByIncidents: [...eff.activeIncidentIds],
      };

      const q = queues.get(ev.stationId)!;
      q.push(ev.parcelIdx);
      startNextIfPossible(ev.stationId, ev.timeSec);

      if (q.length > (peakQueueAcc.get(ev.stationId) ?? 0)) {
        peakQueueAcc.set(ev.stationId, q.length);
      }
      recordIncidentQueues(ev.timeSec);
    } else {
      const busy = busySlots.get(ev.stationId)!;
      busy.delete(ev.workerSlot!);
      startNextIfPossible(ev.stationId, ev.timeSec);

      const st = stationMap.get(ev.stationId)!;
      const eff = getEffectiveStationAtTime(st, ev.timeSec, incidents, interventions);
      const nextId =
        ev.stationId === layout.exitStationId
          ? null
          : chooseNextStationId(orders[ev.parcelIdx], ev.stationId, layout.edges, eff.rerouteActive, queues);

      const snowMult = isSnowingAt(ev.timeSec, incidents) ? 1.5 : 1.0;

      if (nextId) {
        const transitEnd = power.finish(ev.timeSec, INTER_STATION_CONVEYOR_SEC * snowMult);
        insertEvent(eventQueue, {
          timeSec: transitEnd,
          priority: 1,
          kind: 'STATION_ARRIVAL',
          parcelIdx: ev.parcelIdx,
          stationId: nextId,
        });
      } else {
        parcelLoadedSec[ev.parcelIdx] = power.finish(ev.timeSec, OUTBOUND_CONVEYOR_SEC * snowMult);
      }
    }
  }

  const parcels: ParcelTrace[] = orders.map((order, idx) => {
    const path = parcelPaths[idx];
    const visits = parcelVisits[idx];
    const loadedOnTruckSec = parcelLoadedSec[idx];
    const totalCycleSec = roundTenth(loadedOnTruckSec - order.arrivalSec);

    let totalWaitSec = 0;
    let longestWaitStation = path[0] ?? layout.entryStationId;
    let longestWait = -1;
    const affectedSet = new Set<string>();
    if (order.sourceIncidentId) affectedSet.add(order.sourceIncidentId);
    for (const inc of incidents) {
      if (inc.kind !== 'power_outage') continue;
      const start = inc.startMin * 60;
      const end = (inc.startMin + inc.durationMin) * 60;
      const lastDone = visits[path[path.length - 1]].completedServiceSec;
      if (
        (lastDone < end && loadedOnTruckSec > start) ||
        path.some((id, i) => {
          const depart = i === 0 ? order.arrivalSec : visits[path[i - 1]].completedServiceSec;
          return depart < end && visits[id].enteredQueueSec > start;
        })
      )
        affectedSet.add(inc.id);
    }

    for (const stId of path) {
      const v = visits[stId];
      totalWaitSec += v.waitSec;
      if (v.waitSec > longestWait) {
        longestWait = v.waitSec;
        longestWaitStation = stId;
      }
      for (const incId of v.delayedByIncidents) {
        affectedSet.add(incId);
      }
    }
    totalWaitSec = roundTenth(totalWaitSec);

    const missedCutoff = loadedOnTruckSec > effectiveCutoffSec;
    const latenessSec = missedCutoff ? roundTenth(loadedOnTruckSec - effectiveCutoffSec) : 0;

    if (missedCutoff) {
      for (const inc of incidents) {
        if (inc.kind === 'early_truck' && loadedOnTruckSec <= baseCutoffSec) {
          affectedSet.add(inc.id);
        }
      }
    }

    return {
      order,
      path,
      visits,
      loadedOnTruckSec,
      totalCycleSec,
      totalWaitSec,
      missedCutoff,
      latenessSec,
      longestWaitStation,
      affectedByIncidents: Array.from(affectedSet),
    };
  });

  const lastParcelLoadedSec = parcels.reduce((acc, p) => Math.max(acc, p.loadedOnTruckSec), 0);
  const horizonSec = Math.max(
    Math.max(baseCutoffSec, effectiveCutoffSec) + 20 * 60,
    Math.ceil(lastParcelLoadedSec / 60) * 60 + 120
  );
  const shippedOnTime = parcels.filter((p) => !p.missedCutoff).length;
  const missedCutoff = parcels.length - shippedOnTime;
  const viralOrdersCount = parcels.filter((p) => p.order.isViral).length;
  const activeWindowSec = Math.max(60, Math.min(effectiveCutoffSec, lastParcelLoadedSec));

  const perStation: Record<string, StationSummary> = {};
  let bottleneckStation = layout.stations[0].id;
  let bottleneckScore = -1;

  for (const st of layout.stations) {
    const endEff = getEffectiveStationAtTime(st, horizonSec, [], interventions);
    const effectiveServers = Math.max(1, endEff.effectiveServers);
    const hardwareCapped = endEff.equipmentUnits < endEff.workers;
    const effectiveCapacityPerMin = roundTenth((effectiveServers * 60) / st.serviceTimeSec);

    let waitSum = 0;
    let maxWaitSec = 0;
    let processedBeforeCutoff = 0;
    let busyBeforeCutoff = 0;
    let totalVisited = 0;

    for (const p of parcels) {
      const v = p.visits[st.id];
      if (!v) continue;
      totalVisited++;
      waitSum += v.waitSec;
      if (v.waitSec > maxWaitSec) maxWaitSec = v.waitSec;
      if (v.completedServiceSec <= effectiveCutoffSec) processedBeforeCutoff++;
      const overlapStart = Math.min(effectiveCutoffSec, v.startedServiceSec);
      const overlapEnd = Math.min(effectiveCutoffSec, v.completedServiceSec);
      if (overlapEnd > overlapStart) {
        busyBeforeCutoff += st.powerRequired
          ? power.elapsed(overlapStart, overlapEnd)
          : overlapEnd - overlapStart;
      }
    }

    const avgWaitSec = totalVisited > 0 ? roundTenth(waitSum / totalVisited) : 0;
    const utilization = Math.min(
      1,
      roundTenth((busyBeforeCutoff / (activeWindowSec * effectiveServers)) * 100) / 100
    );
    const peakQ = peakQueueAcc.get(st.id) ?? 0;

    perStation[st.id] = {
      stationId: st.id,
      label: st.label,
      archetype: st.archetype,
      equipmentLabel: st.equipmentLabel,
      workers: endEff.workers,
      equipmentUnits: endEff.equipmentUnits,
      effectiveServers,
      hardwareCapped,
      effectiveCapacityPerMin,
      utilization,
      avgWaitSec,
      maxWaitSec: roundTenth(maxWaitSec),
      peakQueue: peakQ,
      totalProcessedBeforeCutoff: processedBeforeCutoff,
      totalVisited,
    };

    const score = avgWaitSec * 2 + peakQ * 8 + utilization * 40;
    if (score > bottleneckScore) {
      bottleneckScore = score;
      bottleneckStation = st.id;
    }
  }

  const incidentImpacts: IncidentImpact[] = incidents.map((inc) => {
    const startSec = roundTenth(inc.startMin * 60);
    const endSec = roundTenth((inc.startMin + inc.durationMin) * 60);
    const affectedStations =
      inc.kind === 'equipment_failure' || inc.kind === 'workforce_illness'
        ? inc.targetStationId
          ? [inc.targetStationId]
          : []
        : inc.kind === 'power_outage'
          ? layout.stations.filter((s) => s.powerRequired).map((s) => s.id)
          : inc.kind === 'snowstorm_delay'
            ? layout.stations.filter((s) => s.archetype === 'dock').map((s) => s.id)
            : layout.stations.map((s) => s.id);

    const affectedOrders = parcels.filter((p) => p.affectedByIncidents.includes(inc.id));
    const extraViralOrders = parcels.filter((p) => p.order.sourceIncidentId === inc.id).length;

    let recoveredAtSec: number | null = null;
    if (affectedStations.length > 0 && inc.kind !== 'early_truck') {
      const backlogs = affectedStations
        .flatMap((id) => congestion.get(id) ?? [])
        .sort((a, b) => a.start - b.start);
      let sample = endSec;
      for (const span of backlogs) {
        if (span.start > sample) break;
        if (span.end > sample) {
          sample = roundTenth(endSec + 30 * Math.ceil(roundTenth(span.end - endSec) / 30));
        }
      }
      if (sample <= horizonSec) recoveredAtSec = sample;
    }

    return {
      incidentId: inc.id,
      kind: inc.kind,
      label: inc.label,
      startSec,
      endSec,
      affectedStations,
      affectedOrderCount: affectedOrders.length,
      extraViralOrders,
      downtimeSec:
        inc.kind === 'power_outage' || inc.kind === 'equipment_failure' ? roundTenth(endSec - startSec) : 0,
      peakQueueDuring: incidentPeakQueue.get(inc.id) ?? 0,
      recoveredAtSec,
    };
  });

  const avgCycleSec = roundTenth(
    parcels.reduce((s, p) => s + p.totalCycleSec, 0) / Math.max(1, parcels.length)
  );
  const avgTotalWaitSec = roundTenth(
    parcels.reduce((s, p) => s + p.totalWaitSec, 0) / Math.max(1, parcels.length)
  );
  const maxTotalWaitSec = roundTenth(parcels.reduce((m, p) => Math.max(m, p.totalWaitSec), 0));

  const summary: SimulationSummary = {
    totalOrders: parcels.length,
    baselineOrders: parcels.length - viralOrdersCount,
    viralOrders: viralOrdersCount,
    shippedOnTime,
    missedCutoff,
    onTimeRate: roundTenth((shippedOnTime / Math.max(1, parcels.length)) * 100),
    baseCutoffSec,
    effectiveCutoffSec,
    horizonSec,
    lastParcelLoadedSec,
    avgCycleSec,
    avgTotalWaitSec,
    maxTotalWaitSec,
    bottleneckStation,
    perStation,
    incidentImpacts,
  };

  return { config, parcels, summary };
}

export const simulateShop = simulateFacility;

export function getSnapshotAt(result: SimulationResult, rawSimSec: number): SimulationSnapshot {
  const { config, summary } = result;
  const { layout, incidents, interventions } = config;
  const simSec = Math.max(0, Math.min(summary.horizonSec, rawSimSec));
  const effectiveCutoffSec = computeEffectiveCutoffSec(config, simSec);
  const power = powerClock(incidents);
  const poweredStations = new Set(layout.stations.filter((s) => s.powerRequired).map((s) => s.id));
  const cutoffReached = simSec >= effectiveCutoffSec;
  const truckProgress = cutoffReached ? Math.min(1, (simSec - effectiveCutoffSec) / 90) : 0;

  const activeDisasters: ActiveDisasterState[] = [];
  let powerOut = false;
  let snowing = false;
  let viralActive = false;

  for (const inc of incidents) {
    const startSec = inc.startMin * 60;
    const endSec = (inc.startMin + inc.durationMin) * 60;
    if (simSec >= startSec && simSec < endSec) {
      activeDisasters.push({
        id: inc.id,
        kind: inc.kind,
        label: inc.label,
        targetStationId: inc.targetStationId,
        progress: Math.min(1, Math.max(0, (simSec - startSec) / Math.max(1, endSec - startSec))),
      });
      if (inc.kind === 'power_outage') powerOut = true;
      if (inc.kind === 'snowstorm_delay') snowing = true;
      if (inc.kind === 'viral_surge') viralActive = true;
    }
  }

  const stations: Record<string, LiveStationSnapshot> = {};
  for (const st of layout.stations) {
    const eff = getEffectiveStationAtTime(st, simSec, incidents, interventions);
    const slotCount = Math.max(eff.effectiveServers, st.workers, st.equipmentUnits);
    stations[st.id] = {
      stationId: st.id,
      queuedIds: [],
      activeSlots: Array.from({ length: slotCount }, (_, slot) => ({
        slot,
        parcelId: null,
        progress: 0,
      })),
      processedCount: 0,
      hardwareCapped: eff.equipmentUnits < eff.workers,
      effectiveServers: eff.effectiveServers,
      workers: eff.workers,
      equipmentUnits: eff.equipmentUnits,
      failedUnits: eff.failedUnits,
      sickWorkers: eff.sickWorkers,
      powerOut: eff.powerOut,
      rerouteActive: eff.rerouteActive,
    };
  }

  let arrivedCount = 0;
  let loadedOnTimeCount = 0;
  let lateAfterCutoffCount = 0;
  let inSystemCount = 0;

  const liveParcels: LiveParcelState[] = [];

  for (const p of result.parcels) {
    const { order, path, visits } = p;
    if (simSec < order.arrivalSec) break;
    arrivedCount++;

    for (const stId of path) {
      if (simSec >= visits[stId].completedServiceSec) {
        stations[stId].processedCount++;
      }
    }

    if (simSec >= p.loadedOnTruckSec) {
      if (p.missedCutoff) lateAfterCutoffCount++;
      else loadedOnTimeCount++;
      liveParcels.push({
        id: order.id,
        index: order.index,
        itemName: order.itemName,
        routeTag: order.routeTag,
        ribbonColor: order.ribbonColor,
        isViral: order.isViral,
        phase: p.missedCutoff ? 'stranded' : 'loaded',
        stationId: layout.exitStationId,
        fromStation: layout.exitStationId,
        toStation: null,
        workerSlot: null,
        queuePosition: 0,
        progress: 1,
        missedCutoff: p.missedCutoff,
        currentWaitSec: p.totalWaitSec,
        path,
      });
      continue;
    }

    inSystemCount++;

    const firstId = path[0];
    const firstVisit = visits[firstId];
    if (simSec < firstVisit.enteredQueueSec) {
      const progress = power.progress(order.arrivalSec, simSec, firstVisit.enteredQueueSec);
      liveParcels.push({
        id: order.id,
        index: order.index,
        itemName: order.itemName,
        routeTag: order.routeTag,
        ribbonColor: order.ribbonColor,
        isViral: order.isViral,
        phase: 'conveyor-in',
        stationId: null,
        fromStation: null,
        toStation: firstId,
        workerSlot: null,
        queuePosition: 0,
        progress: Math.max(0, Math.min(1, progress)),
        missedCutoff: cutoffReached,
        currentWaitSec: 0,
        path: [firstId],
      });
      continue;
    }

    let placed = false;
    for (let i = 0; i < path.length; i++) {
      const stId = path[i];
      const v = visits[stId];

      if (simSec >= v.enteredQueueSec && simSec < v.startedServiceSec) {
        const queuePosition = stations[stId].queuedIds.length;
        stations[stId].queuedIds.push(order.id);
        liveParcels.push({
          id: order.id,
          index: order.index,
          itemName: order.itemName,
          routeTag: order.routeTag,
          ribbonColor: order.ribbonColor,
          isViral: order.isViral,
          phase: 'queued',
          stationId: stId,
          fromStation: null,
          toStation: stId,
          workerSlot: null,
          queuePosition,
          progress: 0,
          missedCutoff: cutoffReached,
          currentWaitSec: roundTenth(simSec - v.enteredQueueSec),
          path: path.slice(0, i + 1),
        });
        placed = true;
        break;
      }

      if (simSec >= v.startedServiceSec && simSec < v.completedServiceSec) {
        const worked = poweredStations.has(stId)
          ? power.elapsed(v.startedServiceSec, simSec)
          : simSec - v.startedServiceSec;
        const progress = worked / Math.max(0.1, v.serviceSec);
        const slotObj = stations[stId].activeSlots[v.workerSlot];
        if (slotObj) {
          slotObj.parcelId = order.id;
          slotObj.progress = Math.max(0, Math.min(1, progress));
        }
        liveParcels.push({
          id: order.id,
          index: order.index,
          itemName: order.itemName,
          routeTag: order.routeTag,
          ribbonColor: order.ribbonColor,
          isViral: order.isViral,
          phase: 'processing',
          stationId: stId,
          fromStation: stId,
          toStation: stId,
          workerSlot: v.workerSlot,
          queuePosition: 0,
          progress: Math.max(0, Math.min(1, progress)),
          missedCutoff: cutoffReached,
          currentWaitSec: v.waitSec,
          path: path.slice(0, i + 1),
        });
        placed = true;
        break;
      }

      if (i < path.length - 1) {
        const nextId = path[i + 1];
        const nextV = visits[nextId];
        if (simSec >= v.completedServiceSec && simSec < nextV.enteredQueueSec) {
          const progress = power.progress(v.completedServiceSec, simSec, nextV.enteredQueueSec);
          liveParcels.push({
            id: order.id,
            index: order.index,
            itemName: order.itemName,
            routeTag: order.routeTag,
            ribbonColor: order.ribbonColor,
            isViral: order.isViral,
            phase: 'conveyor-between',
            stationId: null,
            fromStation: stId,
            toStation: nextId,
            workerSlot: null,
            queuePosition: 0,
            progress: Math.max(0, Math.min(1, progress)),
            missedCutoff: cutoffReached,
            currentWaitSec: v.waitSec,
            path: path.slice(0, i + 2),
          });
          placed = true;
          break;
        }
      }
    }

    if (!placed) {
      const lastId = path[path.length - 1];
      const lastDone = visits[lastId].completedServiceSec;
      const progress = power.progress(lastDone, simSec, p.loadedOnTruckSec);
      liveParcels.push({
        id: order.id,
        index: order.index,
        itemName: order.itemName,
        routeTag: order.routeTag,
        ribbonColor: order.ribbonColor,
        isViral: order.isViral,
        phase: 'conveyor-out',
        stationId: lastId,
        fromStation: lastId,
        toStation: null,
        workerSlot: null,
        queuePosition: 0,
        progress: Math.max(0, Math.min(1, progress)),
        missedCutoff: cutoffReached,
        currentWaitSec: p.totalWaitSec,
        path,
      });
    }
  }

  return {
    simSec,
    cutoffReached,
    effectiveCutoffSec,
    truckProgress,
    arrivedCount,
    loadedOnTimeCount,
    lateAfterCutoffCount,
    inSystemCount,
    activeDisasters,
    powerOut,
    snowing,
    viralActive,
    stations,
    parcels: liveParcels,
  };
}

export function formatSimClock(startClockMin: number, simSec: number): string {
  const totalSec = Math.round(startClockMin * 60 + simSec);
  const hours = Math.floor(totalSec / 3600) % 24;
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const day = Math.floor(totalSec / 86400);
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}${day ? ' +' + day + 'd' : ''}`;
}

export function formatDuration(sec: number): string {
  const rounded = Math.round(sec);
  if (rounded < 60) return `${rounded}s`;
  const m = Math.floor(rounded / 60);
  const s = rounded % 60;
  return s === 0 ? `${m}m` : `${m}m ${String(s).padStart(2, '0')}s`;
}

export function pickFeaturedLateGift(resultA: SimulationResult, resultB: SimulationResult): string {
  const mapB = new Map(resultB.parcels.map((p) => [p.order.id, p]));
  let bestId: string | null = null;
  let bestDelta = -Infinity;

  for (const pA of resultA.parcels) {
    const pB = mapB.get(pA.order.id);
    if (!pB) continue;
    if (pA.missedCutoff && !pB.missedCutoff) {
      const delta = pA.totalWaitSec - pB.totalWaitSec;
      if (delta > bestDelta) {
        bestDelta = delta;
        bestId = pA.order.id;
      }
    }
  }

  if (bestId) return bestId;
  const firstLate = resultA.parcels.find((p) => p.missedCutoff);
  if (firstLate) return firstLate.order.id;
  return (
    resultA.parcels[Math.floor(resultA.parcels.length * 0.75)]?.order.id ??
    resultA.parcels[0]?.order.id ??
    'GIFT-001'
  );
}
