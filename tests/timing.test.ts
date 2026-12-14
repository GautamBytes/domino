import { describe, expect, it } from 'vitest';
import { buildRemedyOptions, createDisasterIncident } from '../src/domain/disasters';
import { getSnapshotAt, simulateFacility } from '../src/domain/engine';
import { createBaseHolidayConfig } from '../src/domain/presets';

describe('Shift timing', () => {
  it('suspends the active print job across overlapping outages without double-charging the overlap', () => {
    const config = createBaseHolidayConfig();
    const baseline = simulateFacility(config);
    const job = baseline.parcels.find(
      (p) => p.visits.label.startedServiceSec < 1200 && p.visits.label.completedServiceSec > 1200
    )!;
    config.incidents = [24, 20].map((startMin) =>
      createDisasterIncident('power_outage', config.layout, { startMin, durationMin: 6 })
    );
    const dark = simulateFacility(config);
    const after = dark.parcels.find((p) => p.order.id === job.order.id)!.visits.label;
    expect(after.completedServiceSec).toBeCloseTo(job.visits.label.completedServiceSec + 600);
    const progress = (t: number) =>
      getSnapshotAt(dark, t).parcels.find((p) => p.id === job.order.id)!.progress;
    expect(progress(1201)).toBeCloseTo(progress(1799));
    expect(progress(1805)).toBeGreaterThan(progress(1201));
  });

  it('holds incoming, intermediate and outgoing parcels at their actual belt positions until power returns', () => {
    const config = createBaseHolidayConfig();
    const baseline = simulateFacility(config);
    const job = baseline.parcels[0];
    const moves = [
      [job.order.arrivalSec, job.visits.pick.enteredQueueSec],
      [job.visits.pack.completedServiceSec, job.visits.label.enteredQueueSec],
      [job.visits.dispatch.completedServiceSec, job.loadedOnTruckSec],
    ];
    for (const [start, end] of moves) {
      const at = start + 2;
      config.incidents = [
        createDisasterIncident('power_outage', config.layout, { startMin: at / 60, durationMin: 1 }),
      ];
      const dark = simulateFacility(config);
      const parcel = (t: number) => getSnapshotAt(dark, t).parcels.find((p) => p.id === job.order.id)!;
      expect(parcel(at + 58).phase).toBe(parcel(at - 1).phase);
      expect(parcel(at + 58).progress).toBeCloseTo(2 / (end - start));
      expect(parcel(end + 60.1).phase).not.toBe(parcel(at - 1).phase);
    }
  });

  it('counts every arrival from two 10× surges and reports both separately', () => {
    const config = createBaseHolidayConfig({ baseOrders: 160, demandMultiplier: 3.5 });
    config.incidents = [12, 20].map((startMin) =>
      createDisasterIncident('viral_surge', config.layout, { startMin })
    );
    const { summary } = simulateFacility(config);
    expect(summary.totalOrders).toBe(1904);
    expect(summary.incidentImpacts.map((i) => i.extraViralOrders)).toEqual([672, 672]);
  });

  it('runs the maximum twelve standard spikes and rejects oversized custom shocks instead of truncating', () => {
    const config = createBaseHolidayConfig({ baseOrders: 160, demandMultiplier: 3.5, arrivalWindowMin: 15 });
    config.incidents = Array.from({ length: 12 }, (_, startMin) =>
      createDisasterIncident('viral_surge', config.layout, { startMin })
    );
    const result = simulateFacility(config);
    expect(result.summary.totalOrders).toBe(24_752);
    expect(result.summary.incidentImpacts.every((i) => i.extraViralOrders === 2016)).toBe(true);
    const end = getSnapshotAt(result, result.summary.horizonSec);
    expect(end.loadedOnTimeCount + end.lateAfterCutoffCount).toBe(24_752);
    config.incidents[0].durationMin = 10;
    expect(() => simulateFacility(config)).toThrow(/25,000 parcels/);
  });

  it('does not reveal future routes or a changed truck schedule in the pre-branch replay', () => {
    const base = createBaseHolidayConfig({ branchPointSec: 1800 });
    const original = simulateFacility(base);
    for (const remedy of buildRemedyOptions(base.layout, 'label', 1800)) {
      const variant = simulateFacility({ ...base, interventions: [remedy] });
      expect(getSnapshotAt(variant, 1799)).toEqual(getSnapshotAt(original, 1799));
    }
  });
});
