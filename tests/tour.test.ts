import { expect, it } from 'vitest';
import { tourFrame, tourRun } from '../src/domain/tour';
import { getSnapshotAt } from '../src/domain/engine';
it('plays the actual incident, rewinds, splits on identical history, follows the right order, then celebrates', () => {
  const { a, b, story } = tourRun();
  expect(tourFrame(4,story).simSec).toBe(840);
  expect(tourFrame(8,story).simSec).toBeGreaterThan(tourFrame(11,story).simSec);
  expect(tourFrame(11,story).simSec).toBe(b.config.branchPointSec);
  expect(getSnapshotAt(a, 1079)).toEqual(getSnapshotAt(b, 1079));
  expect(tourFrame(17,story).simSec).toBeCloseTo(story.early.order.arrivalSec, 0);
  expect(tourFrame(23.9,story).done).toBe(false);
  expect(tourFrame(24,story).simSec).toBeGreaterThan(story.late.loadedOnTruckSec);
  expect(story.delta).toBe(34);
  expect(tourFrame(30,story).done).toBe(true);
});
