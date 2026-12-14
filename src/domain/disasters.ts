import type { DisasterIncident, DisasterKind, FacilityLayout, TimedIntervention } from './types';

export interface DisasterTemplate {
  kind: DisasterKind;
  name: string;
  shortLabel: string;
  description: string;
  defaultStartMin: number;
  defaultDurationMin: number;
  defaultMagnitude: number;
  needsTargetStation: boolean;
}

export const DISASTER_CATALOG: ReadonlyArray<DisasterTemplate> = [
  {
    kind: 'equipment_failure',
    name: 'Equipment Failure',
    shortLabel: 'Machine Jam',
    description: 'Takes 1 machine offline at the target station until repaired or bypassed.',
    defaultStartMin: 16,
    defaultDurationMin: 12,
    defaultMagnitude: 1,
    needsTargetStation: true,
  },
  {
    kind: 'snowstorm_delay',
    name: 'Snowstorm Delay',
    shortLabel: 'Snowstorm',
    description: 'Icy loading bay closes 1 dock lane and slows truck loading by 2.6×.',
    defaultStartMin: 18,
    defaultDurationMin: 22,
    defaultMagnitude: 1,
    needsTargetStation: false,
  },
  {
    kind: 'viral_surge',
    name: 'Viral 10× Demand',
    shortLabel: '10× Viral Spike',
    description: 'Adds nine extra waves of demand for six minutes.',
    defaultStartMin: 14,
    defaultDurationMin: 6,
    defaultMagnitude: 10,
    needsTargetStation: false,
  },
  {
    kind: 'workforce_illness',
    name: 'Workforce Illness',
    shortLabel: 'Staff Out Sick',
    description: 'Takes one worker off the selected station for 35 minutes.',
    defaultStartMin: 12,
    defaultDurationMin: 35,
    defaultMagnitude: 1,
    needsTargetStation: true,
  },
  {
    kind: 'early_truck',
    name: 'Early Truck Departure',
    shortLabel: 'Early Truck (-12m)',
    description: 'Carrier pulls departure 12 minutes earlier due to storm route closure.',
    defaultStartMin: 20,
    defaultDurationMin: 40,
    defaultMagnitude: 12,
    needsTargetStation: false,
  },
  {
    kind: 'power_outage',
    name: 'Temporary Power Outage',
    shortLabel: 'Power Outage (6m)',
    description: 'Halts all powered stations and motorized belts for 6 minutes until backup restores.',
    defaultStartMin: 18,
    defaultDurationMin: 6,
    defaultMagnitude: 1,
    needsTargetStation: false,
  },
];

export function pickDefaultTargetStation(layout: FacilityLayout, kind: DisasterKind): string | undefined {
  if (kind === 'equipment_failure') {
    const capped = layout.stations.find((s) => s.equipmentUnits < s.workers);
    if (capped) return capped.id;
    const powered = layout.stations.find((s) => s.powerRequired && s.id !== layout.exitStationId);
    return powered?.id ?? layout.stations[Math.min(1, layout.stations.length - 1)].id;
  }
  if (kind === 'workforce_illness') {
    const busy = layout.stations.find((s) => s.workers >= 2 && s.id !== layout.entryStationId);
    return busy?.id ?? layout.stations[0].id;
  }
  return undefined;
}

export function createDisasterIncident(
  kind: DisasterKind,
  layout: FacilityLayout,
  overrides?: Partial<DisasterIncident>
): DisasterIncident {
  const tmpl = DISASTER_CATALOG.find((d) => d.kind === kind)!;
  const targetStationId =
    overrides?.targetStationId ??
    (tmpl.needsTargetStation ? pickDefaultTargetStation(layout, kind) : undefined);

  const targetName = targetStationId
    ? (layout.stations.find((s) => s.id === targetStationId)?.label ?? targetStationId)
    : '';

  const startMin = overrides?.startMin ?? tmpl.defaultStartMin;
  const durationMin = overrides?.durationMin ?? tmpl.defaultDurationMin;
  const magnitude = overrides?.magnitude ?? tmpl.defaultMagnitude;

  const label =
    overrides?.label ??
    (targetName
      ? `${tmpl.name} (${targetName})`
      : kind === 'viral_surge'
        ? `Viral ${magnitude}× Demand Spike`
        : kind === 'early_truck'
          ? `Early Truck (-${magnitude}m)`
          : tmpl.name);

  return {
    id: overrides?.id ?? `inc-${kind}-${Math.round(startMin * 10)}-${targetStationId ?? 'all'}`,
    kind,
    label: label.slice(0, 64),
    startMin,
    durationMin,
    targetStationId,
    magnitude,
  };
}

export function buildRemedyOptions(
  layout: FacilityLayout,
  bottleneckStationId: string,
  forkSec: number
): TimedIntervention[] {
  const bottleneck =
    layout.stations.find((s) => s.id === bottleneckStationId) ??
    layout.stations[Math.min(2, layout.stations.length - 1)];

  const donor =
    layout.stations.find((s) => s.id !== bottleneck.id && s.workers >= 2 && s.id !== layout.exitStationId) ??
    layout.stations.find((s) => s.id !== bottleneck.id && s.workers >= 2);

  const hasBackupRoute = layout.edges.some((e) => e.isBackupRoute);
  const options: TimedIntervention[] = [
    {
      id: `rem-equip-${bottleneck.id}-${Math.round(forkSec)}`,
      label: `Activate +1 Backup ${bottleneck.equipmentLabel.replace(/ches$/, 'ch').replace(/s$/, '')} (${bottleneck.label})`,
      effectiveSec: forkSec,
      kind: 'add_equipment',
      targetStationId: bottleneck.id,
      delta: 1,
    },
    {
      id: `rem-staff-${bottleneck.id}-${Math.round(forkSec)}`,
      label: `Call In +1 Relief Worker (${bottleneck.label})`,
      effectiveSec: forkSec,
      kind: 'add_staff',
      targetStationId: bottleneck.id,
      delta: 1,
    },
  ];

  if (donor) {
    options.push({
      id: `rem-reassign-${donor.id}-${bottleneck.id}-${Math.round(forkSec)}`,
      label: `Move one worker from ${donor.label} → ${bottleneck.label}`,
      effectiveSec: forkSec,
      kind: 'reassign_staff',
      sourceStationId: donor.id,
      targetStationId: bottleneck.id,
      delta: 1,
    });
  }

  if (hasBackupRoute) {
    const backupEdge = layout.edges.find((e) => e.isBackupRoute)!;
    options.push({
      id: `rem-reroute-${Math.round(forkSec)}`,
      label: `Open Overflow Bypass (${backupEdge.laneLabel ?? 'Backup Lane'})`,
      effectiveSec: forkSec,
      kind: 'enable_reroute',
      delta: 1,
    });
  }

  options.push({
    id: `rem-cutoff-${Math.round(forkSec)}`,
    label: `Delay the truck by 12 minutes`,
    effectiveSec: forkSec,
    kind: 'extend_cutoff',
    delta: 12,
  });

  return options.map((option) => ({
    ...option,
    id: option.id.slice(0, 48),
    label: option.label.slice(0, 80),
  }));
}
