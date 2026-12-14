import { branchAt } from './branch';
import { buildRemedyOptions, createDisasterIncident } from './disasters';
import { simulateShop } from './engine';
import { createBaseHolidayConfig } from './presets';
import { dispatchStory } from './story';

export function drillSetup() {
  const floor = createBaseHolidayConfig();
  floor.incidents = [
    createDisasterIncident('equipment_failure', floor.layout, {
      startMin: 14,
      durationMin: 12,
      targetStationId: 'label',
    }),
  ];
  return floor;
}
export function tourRun() {
  const floor = drillSetup();
  const backup = buildRemedyOptions(floor.layout, 'label', 1080).find((r) => r.kind === 'add_equipment')!;
  const [a, b] = branchAt(floor, backup).map(simulateShop);
  const story = dispatchStory(a, b);
  if (!story) throw new Error('The tour must demonstrate a real rescue.');
  return { a, b, story };
}

export const chapters = [
  {
    at: 0,
    name: 'The shift',
    heading: '112 gifts. One last truck.',
    copy: 'Orders have doubled. Every gift needs a label before the truck leaves at 16:00.',
  },
  {
    at: 4,
    name: 'The jam',
    heading: 'The printer jams at 15:14.',
    copy: 'Packing continues, but the labels stop. Watch the boxes pile up.',
  },
  {
    at: 8,
    name: 'Rewind',
    heading: 'Go back to 15:18.',
    copy: 'Freeze the shift. Try a backup printer while the original crew waits for repairs.',
  },
  {
    at: 11,
    name: 'The split',
    heading: 'Same orders. One change.',
    copy: 'A waits for repairs. B activates a backup printer. Both shifts have the same staff.',
  },
  {
    at: 17,
    name: 'The parcel',
    heading: 'Follow the knitted mittens.',
    copy: 'Watch the same pair travel through both timelines. Which truck will it catch?',
  },
  { at: 24, name: 'Dispatch', heading: 'The trucks have left.', copy: '' },
];
export function tourFrame(seconds: number, story: ReturnType<typeof tourRun>['story']) {
  const t = Math.max(0, Math.min(30, seconds));
  const index = chapters.reduce((n, c, i) => (t >= c.at ? i : n), 0);
  const clock = [360, 840, 1350, 1080, story.early.order.arrivalSec, story.late.loadedOnTruckSec + 1, story.late.loadedOnTruckSec + 100];
  const local = (t - chapters[index].at) / ((chapters[index + 1]?.at ?? 30) - chapters[index].at);
  const simSec = clock[index] + (clock[index + 1] - clock[index]) * local;
  return { index, simSec, split: index >= 3, focus: index === 4, done: index === 5 };
}
