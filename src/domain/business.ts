import type { FacilityLayout, StationArchetype, StationNode } from './types';

type Step = [
  id: string,
  label: string,
  archetype: StationArchetype,
  equipment: string,
  staff: number,
  units: number,
  seconds: number,
];

interface Business {
  match: RegExp;
  id: string;
  name: string;
  theme: FacilityLayout['theme'];
  item: string;
  products: string[];
  steps: Step[];
}

const businesses: Business[] = [
  {
    match: /\b(pizzerias?|pizza(?:s)?|pizza[- ]?delivery)\b/i,
    id: 'pizza-shop',
    name: 'Pizza Kitchen',
    theme: 'artisan-bakery',
    item: 'pizza',
    products: ['Margherita', 'Pepperoni', 'Garden pizza', 'Mushroom pizza'],
    steps: [
      ['dough', 'Dough mixing', 'mixer', 'Mixers', 2, 2, 21],
      ['prep', 'Pizza chefs', 'bench', 'Prep boards', 3, 4, 47],
      ['oven', 'Pizza ovens', 'oven', 'Ovens', 3, 2, 64],
      ['pack', 'Cut & box', 'counter', 'Cutting boards', 2, 3, 26],
      ['dispatch', 'Delivery riders', 'dock', 'Bikes', 4, 4, 92],
    ],
  },
  {
    match: /\b(flowers?|florists?|floral|bouquets?)\b/i,
    id: 'flower-shop',
    name: 'Flower Shop',
    theme: 'holiday-fulfilment',
    item: 'bouquet',
    products: ['Tulip bunch', 'Rose bouquet', 'Orchid spray', 'Daisy basket'],
    steps: [
      ['pick', 'Stem selection', 'shelf', 'Stem carts', 2, 2, 31],
      ['arrange', 'Florists', 'bench', 'Worktables', 2, 3, 76],
      ['wrap', 'Ribbon & wrap', 'counter', 'Wrap stations', 1, 2, 31],
      ['dispatch', 'Van loading', 'dock', 'Vans', 2, 1, 36],
    ],
  },
  {
    match: /\b(bicycle|bike|cycle)s?\b/i,
    id: 'bike-repair',
    name: 'Bicycle Workshop',
    theme: 'repair-lab',
    item: 'bicycle',
    products: ['City bike', 'Touring bike', 'Cargo bike', 'Trail bike'],
    steps: [
      ['intake', 'Check-in', 'counter', 'Counters', 1, 1, 19],
      ['diagnose', 'Wheel inspection', 'triage', 'Stands', 2, 2, 42],
      ['repair', 'Mechanics', 'repair', 'Benches', 3, 2, 126],
      ['qa', 'Brake test', 'qa', 'Test rigs', 1, 1, 35],
      ['dispatch', 'Bike handover', 'dock', 'Bays', 1, 1, 17],
    ],
  },
  {
    match: /\b(e[ -]?commerce|online (?:store|shop|retailer)|fulfil+l?ment|warehouse|packing stations?)\b/i,
    id: 'ecommerce',
    name: 'Online Store',
    theme: 'holiday-fulfilment',
    item: 'order',
    products: ['Canvas tote', 'Travel mug', 'Desk clock', 'Notebook'],
    steps: [
      ['pick', 'Order picking', 'shelf', 'Carts', 1, 4, 18],
      ['pack', 'Packing stations', 'bench', 'Pack benches', 2, 2, 43],
      ['label', 'Shipping labels', 'printer', 'Printers', 1, 2, 13],
      ['dispatch', 'Dispatch fleet', 'dock', 'Vehicles', 1, 1, 24],
    ],
  },
];

export function naturalRoute(prompt: string): string | undefined {
  const sequence = prompt.split(/[.!?\n;]/).find((s) => /\b(?:then|followed by|next)\b/i.test(s));
  if (!sequence) return;
  const title = businessName(prompt);
  const parts = sequence
    .trim()
    .replace(/^.*?(?:\bwe\s+|\b(?:workflow|steps|process)\s*[:=]\s*|\bfirst\s+)/i, '')
    .split(
      /\s*(?:,\s*(?:(?:and\s+)?(?:then|next|followed by)\s+)?|\s+(?:and then|then|and|next|followed by)\s+)\s*/i
    )
    .map((text) => text.trim())
    .filter(Boolean);
  if (parts.length < 2 || parts.some((s) => /\d/.test(s))) return;
  return (title ? title + ': ' : '') + parts.join(' > ');
}

function businessName(prompt: string): string | undefined {
  const intro = prompt
    .split(/[.,:;\n]|\s+(?:with|that|where|and|has|using|running|employing|which|we|handles)\b/i)[0]
    .trim()
    .replace(/^(?:(?:i|we)\s+(?:run|own|manage|operate|have)|simulate|create|model|my|our)\s+/i, '')
    .replace(/^(?:(?:an?|small|local|busy|new)\s+)+/i, '');
  if (!intro || intro.length > 42 || /\d/.test(intro)) return;
  if (
    !/\b(shop|studio|mill|garage|lab|workshop|service|store|business|plant|factory|kitchen|laundry|kiosk|cafe|restaurant|company|boutique|depot|agency|center|centre|hub|office|salon|farm|stall|shopfront|bar|press|clinic|counter|market|warehouse|line|works|atelier|florist|pizzeria|bakery)\b/i.test(
      intro
    )
  )
    return;
  return intro.replace(/\b\w/g, (c) => c.toUpperCase());
}

export function describedBusiness(prompt: string): FacilityLayout | undefined {
  const profile = businesses.find((b) => b.match.test(prompt));
  const name = businessName(prompt) ?? profile?.name;
  if (!name) return;
  const steps: Step[] = profile
    ? [...profile.steps]
    : [
        ['intake', 'Intake', 'counter', 'Counters', 1, 1, 18],
        ['work', 'Work floor', 'bench', 'Benches', 2, 2, 48],
        ['dispatch', 'Handover', 'dock', 'Bays', 1, 1, 22],
      ];
  const options: [RegExp, Step][] = [
    [/\b(?:wash|washing|washers?)\b/i, ['wash', 'Washing', 'mixer', 'Washers', 2, 2, 59]],
    [/\b(?:dry|drying|dryers?)\b/i, ['dry', 'Drying', 'oven', 'Dryers', 2, 1, 73]],
    [/\b(?:engrave|engraving|lasers?)\b/i, ['engrave', 'Engraving', 'repair', 'Lasers', 2, 2, 61]],
    [
      /\b(?:inspect|inspection|qa|quality (?:check|control))\b/i,
      ['qa', 'Quality check', 'qa', 'Test rigs', 1, 2, 32],
    ],
    [/\b(?:packaging|packing|packers?|boxing)\b/i, ['pack', 'Packing', 'bench', 'Packing tables', 2, 2, 31]],
    [
      /\b(?:printing|printers?|label(?:ling|ing)?)\b/i,
      ['label', 'Printing', 'printer', 'Printers', 2, 1, 23],
    ],
  ];
  for (const [pattern, step] of options) {
    if (!pattern.test(prompt) || steps.some(([id]) => id === step[0])) continue;
    if (steps.length === 8)
      throw new Error('This route needs more than eight stations. Split it into two workflows.');
    steps.splice(steps.length - 1, 0, step);
  }
  if (!profile) {
    const custom = Array.from(
      prompt.matchAll(/\b(\d+)\s+([a-z-]{3,24})\s+(?:stations?|machines?|tables?|units?|bays?)\b/gi)
    );
    for (const [, count, verb] of custom) {
      if (/pack|repair|print/.test(verb)) continue;
      if (Number(count) < 1 || Number(count) > 12) throw new Error('Each station supports 1–12 units.');
      const step: Step = [
        'stage-' + steps.length,
        verb[0].toUpperCase() + verb.slice(1),
        'bench',
        'Units',
        2,
        Number(count),
        45,
      ];
      if (steps.length === 3 && steps[1][0] === 'work') steps[1] = step;
      else if (steps.length < 8) steps.splice(steps.length - 1, 0, step);
      else throw new Error('A workflow supports up to eight stations.');
    }
  }
  if (
    !profile &&
    steps[1][0] === 'work' &&
    steps.length === 3 &&
    !/\b(?:intake|work|handover)\b/i.test(prompt)
  ) {
    throw new Error(
      `Describe the steps for ${name}, for example “${name}: Receive > Prepare > Inspect > Dispatch”.`
    );
  }
  const theme = profile?.theme ?? 'holiday-fulfilment';
  const stations: StationNode[] = steps.map(
    ([id, label, archetype, equipmentLabel, workers, equipmentUnits, serviceTimeSec], i) => ({
      id,
      label,
      archetype,
      equipmentLabel,
      workers,
      equipmentUnits,
      serviceTimeSec,
      powerRequired: !['shelf', 'counter', 'bench'].includes(archetype),
      gridX: 2.5 + (17 * i) / (steps.length - 1),
      gridY: i === 0 || i === steps.length - 1 ? 3.4 : i % 2 ? 2.1 : 4.8,
    })
  );
  return {
    id: profile?.id ?? 'work-' + name.toLowerCase().replace(/\W+/g, '-'),
    name,
    theme,
    itemNoun: profile?.item ?? 'order',
    catalog: profile?.products.slice() ?? ['Standard order', 'Custom order'],
    vehicleKind:
      theme === 'holiday-fulfilment'
        ? 'holiday-truck'
        : theme === 'artisan-bakery'
          ? 'bakery-van'
          : 'cargo-sprinter',
    entryStationId: stations[0].id,
    exitStationId: stations[stations.length - 1].id,
    stations,
    edges: stations
      .slice(1)
      .map((s, i) => ({ from: stations[i].id, to: s.id, enabled: true, isBackupRoute: false, weight: 1 })),
  };
}

export function identifiesBusiness(prompt: string): boolean {
  return businesses.some((b) => b.match.test(prompt));
}

export function assignTeam(stations: StationNode[], team: number, locked: Set<string>) {
  const adjustable = stations.filter((st) => !locked.has(st.id));
  let remaining = team - stations.reduce((sum, st) => sum + (locked.has(st.id) ? st.workers : 1), 0);
  if (remaining < 0 || remaining > adjustable.length * 12 - adjustable.length) {
    throw new Error(
      `This floor cannot divide ${team} staff across ${stations.length} stations. Each needs 1–12 staff. Check individual roles too.`
    );
  }
  const targets = adjustable.map((st) => st.workers);
  adjustable.forEach((st) => {
    st.workers = 1;
  });
  while (remaining-- > 0) {
    const scores = adjustable.map((s, i) => (s.workers === 12 ? -1 : targets[i] / (s.workers + 1)));
    adjustable[scores.indexOf(Math.max(...scores))].workers++;
  }
}
