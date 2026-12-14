import { assignTeam, describedBusiness, identifiesBusiness, naturalRoute } from './business';
import { deriveSafeConfigSummaryName } from './comparison';
import { createDisasterIncident } from './disasters';
import { validateFacilityLayout, type GraphValidationError } from './graphValidator';
import { cloneLayout, createArtisanBakeryLayout, createRepairLabLayout } from './layouts';
import { cloneConfig, createBakeryConfig, createBaseHolidayConfig, createRepairLabConfig } from './presets';
import {
  ScenarioConfigSchema,
  type FacilityLayout,
  type ScenarioConfig,
  type StationArchetype,
  type StationNode,
} from './types';

export type AiExecutionMode =
  | 'on-device'
  | 'netlify-ai-gateway'
  | 'custom-provider-api'
  | 'local-layout-builder';

export interface ParsedScenarioOutput {
  config: ScenarioConfig;
  extractedNotes: string[];
  mode: AiExecutionMode;
  model?: string;
  routedHost?: string;
  validationWarnings?: GraphValidationError[];
}

export interface ExplicitPromptConstraints {
  team: number | null;
  explicitTotalOrders: number | null;
  explicitBaseOrders: number | null;
  explicitMultiplier: number | null;
  explicitCutoffMin: number | null;
  viral10xRequested: boolean;
  workersByArchetypeOrId: Record<string, number>;
  equipmentByArchetypeOrId: Record<string, number>;
  serviceTimeByArchetypeOrId: Record<string, number>;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function roundTenth(n: number): number {
  return Math.round(n * 10) / 10;
}

function roundFourDecimals(n: number): number {
  return Math.round(n * 10000) / 10000;
}

const NUMBER_WORDS: ReadonlyArray<[RegExp, string]> = [
  [/\btwo and a half\b/gi, '2.5'],
  [/\bone and a half\b/gi, '1.5'],
  [/\bthree and a half\b/gi, '3.5'],
  [/\bfifty[- ]five\b/gi, '55'],
  [/\bforty[- ]five\b/gi, '45'],
  [/\bsixty\b/gi, '60'],
  [/\bfifty\b/gi, '50'],
  [/\bforty\b/gi, '40'],
  [/\bthirty\b/gi, '30'],
  [/\btwenty\b/gi, '20'],
  [/\btwelve\b/gi, '12'],
  [/\beleven\b/gi, '11'],
  [/\bninety\b/gi, '90'],
  [/\beighty\b/gi, '80'],
  [/\bseventy\b/gi, '70'],
  [/\bnineteen\b/gi, '19'],
  [/\beighteen\b/gi, '18'],
  [/\bseventeen\b/gi, '17'],
  [/\bsixteen\b/gi, '16'],
  [/\bfifteen\b/gi, '15'],
  [/\bfourteen\b/gi, '14'],
  [/\bthirteen\b/gi, '13'],
  [/\bten\b/gi, '10'],
  [/\bnine\b/gi, '9'],
  [
    /\b(?:a|an|single)\s+(?=(?:delivery )?(?:van|vehicle|truck|oven|printer|rider|machine|mechanic|florist|driver|chef|workbench|bench)\b)/gi,
    '1 ',
  ],
  [/\beight\b/gi, '8'],
  [/\bseven\b/gi, '7'],
  [/\bsix\b/gi, '6'],
  [/\bfive\b/gi, '5'],
  [/\bfour\b/gi, '4'],
  [/\bthree\b/gi, '3'],
  [/\btwo\b/gi, '2'],
  [/\bone\b/gi, '1'],
];

function normalizePromptNumbers(text: string): string {
  let out = text
    .toLowerCase()
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(/(\d)-(?=[a-z])/g, '$1 ');
  for (const [re, replacement] of NUMBER_WORDS) {
    out = out.replace(re, replacement);
  }
  return out
    .replace(/\b([2-9]0)[ -](\d)\b/g, (_, a, b) => String(Number(a) + Number(b)))
    .replace(/\b(\d)\s+hundred(?:\s+(?:and\s+)?(\d{1,2})\b)?/g, (_, a, b) =>
      String(Number(a) * 100 + Number(b ?? 0))
    );
}

function matchCount(text: string, patterns: RegExp[]): number | null {
  for (const re of patterns) {
    const m = text.match(re);
    if (m && m[1]) {
      const val = Number(m[1]);
      if (Number.isFinite(val)) return val;
    }
  }
  return null;
}

export function extractExplicitPromptConstraints(
  prompt: string,
  baseConfig: ScenarioConfig
): ExplicitPromptConstraints {
  const normalized = normalizePromptNumbers(prompt);

  const viral10xRequested = /\bviral\b|\b10\s*(?:x|×)\s*(?:spike|burst)\b/.test(normalized);
  const team = matchCount(normalized, [
    /(\d+)\s*(?:employees|team members|people|workers|staff(?: members)?)\b/,
    /team of (\d+)\b/,
  ]);

  let explicitBaseOrders = matchCount(normalized, [
    /(\d+)\s+(?:daily|normal|usual|regular|baseline)\s+(?:orders|packages|shipments|parcels|pizzas|bouquets|bicycles|repairs|bikes|returns|deliveries|jobs)\b/,
    /(\d+)\s+(?:orders|packages|shipments|parcels|pizzas|bouquets|bicycles|repairs|bikes|returns|deliveries|jobs)\s*(?:daily|each day|every day|per day|a day|\/day|on a normal day)\b/,
    /(?:daily orders|orders per day)\s*(?:of|:|=)?\s*(\d+)/,
    /(\d+)\s+base\s+(?:orders|parcels|gifts|packages|boxes|devices)\b/,
    /\bbase\s*(?:orders|volume|load)\s*(?:of\s*|at\s*|=\s*)?(\d+)\b/,
  ]);

  let explicitTotalOrders: number | null = null;
  if (explicitBaseOrders === null) {
    explicitTotalOrders = matchCount(normalized, [
      /(\d+)\s+(?:total\s+)?(?:holiday\s+)?(?:orders|parcels|gifts|packages|boxes|pastries|devices|returns|shipments|pizzas|bouquets|bicycles|repairs|bikes|jobs|deliveries)\b/,
      /\btotal\s*(?:of\s*)?(\d+)\s*(?:orders|parcels|gifts|packages|boxes|devices)?\b/,
    ]);
  }

  let explicitMultiplier: number | null = null;
  if (!viral10xRequested) {
    explicitMultiplier = matchCount(normalized, [
      /(\d+(?:\.\d+)?)\s*(?:x|×)\s*(?:surge|demand|orders|volume|rush|load|normal)?/,
      /(\d+(?:\.\d+)?)\s*times\s*(?:normal|baseline|usual|the)?/,
      /(?:surge|demand|volume)\s*(?:of\s*)?(\d+(?:\.\d+)?)\s*(?:x|×)/,
    ]);
    if (explicitMultiplier === null) {
      if (/\btripl(?:e|es|ed|ing)\b/.test(normalized)) explicitMultiplier = 3.0;
      else if (/\bdoubl(?:e|es|ed|ing)\b/.test(normalized)) explicitMultiplier = 2.0;
    }
  }

  if (explicitTotalOrders !== null && explicitMultiplier !== null && !/\btotal\b/.test(normalized)) {
    explicitBaseOrders = explicitTotalOrders;
    explicitTotalOrders = null;
  }
  if (explicitBaseOrders !== null && (explicitBaseOrders < 6 || explicitBaseOrders > 560))
    throw new Error('Use 6–560 daily orders. Model extra demand separately with a multiplier up to 10×.');
  if (explicitMultiplier !== null && (explicitMultiplier < 0.5 || explicitMultiplier > 10))
    throw new Error('Use a demand multiplier between 0.5× and 10×.');
  let explicitCutoffMin = matchCount(normalized, [
    /(\d+)\s*(?:-|\s)?(?:min|minute|minutes)\s*(?:carrier\s*)?(?:truck\s*|van\s*)?(?:cutoff|deadline)/,
    /(?:cutoff|deadline)\s*(?:at|in|of)?\s*(\d+)\s*(?:min|minute|minutes)/,
  ]);
  if (explicitCutoffMin === null) {
    const clockCutoff = normalized.match(/(?:cutoff|deadline)\s*(?:at\s*)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
    if (clockCutoff) {
      let hour = Number(clockCutoff[1]);
      const min = clockCutoff[2] ? Number(clockCutoff[2]) : 0;
      const meridiem = clockCutoff[3];
      if (meridiem === 'pm' && hour < 12) hour += 12;
      if (meridiem === 'am' && hour === 12) hour = 0;
      const diff = hour * 60 + min - baseConfig.startClockMin;
      if (diff >= 20 && diff <= 150) explicitCutoffMin = diff;
    }
  }

  const workersByArchetypeOrId: Record<string, number> = {};
  const equipmentByArchetypeOrId: Record<string, number> = {};
  const serviceTimeByArchetypeOrId: Record<string, number> = {};

  const rules: Array<{
    key: string;
    workerPatterns: RegExp[];
    equipPatterns: RegExp[];
    secPatterns: RegExp[];
  }> = [
    {
      key: 'prep',
      workerPatterns: [/(\d+)\s*(?:pizza\s+)?(?:chefs?|cooks?|pizza makers?)\b/],
      equipPatterns: [],
      secPatterns: [],
    },
    {
      key: 'arrange',
      workerPatterns: [/(\d+)\s*(?:florists?|flower arrangers?)\b/],
      equipPatterns: [],
      secPatterns: [],
    },
    {
      key: 'pick',
      workerPatterns: [/(\d+)\s*(?:shelf\s*)?(?:pickers?|pick\s*staff|pick\s*workers?)/],
      equipPatterns: [/(\d+)\s*(?:pick\s*carts?|carts?|scanners?)/],
      secPatterns: [/pick(?:ing)?\s*(?:takes?|at)?\s*(\d+)\s*s\b/],
    },
    {
      key: 'pack',
      workerPatterns: [/(\d+)\s*(?:gift\s*)?(?:packers?|pack\s*staff|pack\s*workers?|wrappers?)/],
      equipPatterns: [
        /(\d+)\s*(?:pack(?:ing)?\s*(?:bench(?:es)?|tables?|stations?)|benches\b(?!.*\bmechanics?))/,
      ],
      secPatterns: [/pack(?:ing)?\s*(?:takes?|at)?\s*(\d+)\s*s\b/],
    },
    {
      key: 'label',
      workerPatterns: [/(\d+)\s*(?:labelers?|label\s*staff|label\s*workers?)/],
      equipPatterns: [
        /(\d+)\s*(?:single\s*)?(?:slow\s*|fast\s*)?(?:thermal\s*)?(?:label\s*)?printers?\b/,
        /printer\s*(?:cap(?:ped)?\s*(?:at)?|limit)\s*(\d+)\b/,
      ],
      secPatterns: [/(?:label|printer|print)(?:ing)?\s*(?:takes?|at)?\s*(\d+)\s*s\b/],
    },
    {
      key: 'dispatch',
      workerPatterns: [
        /(\d+)\s*(?:delivery\s+)?(?:riders?|drivers?|couriers?|loaders?|dispatch(?:ers?)?|dock\s*workers?|dock\s*staff)/,
      ],
      equipPatterns: [
        /(\d+)\s*(?:delivery\s+)?(?:vans?|trucks?|vehicles?|riders?|docks?|chutes?|bays?|ramps?)/,
      ],
      secPatterns: [/(?:dispatch|load(?:ing)?)\s*(?:takes?|at)?\s*(\d+)\s*s\b/],
    },
    {
      key: 'oven',
      workerPatterns: [/(\d+)\s*(?:bakers?|oven\s*staff)/],
      equipPatterns: [/(\d+)\s*(?:deck\s*|stone\s*)?ovens?\b/],
      secPatterns: [/(?:bake|baking|oven)\s*(?:takes?|at)?\s*(\d+)\s*s\b/],
    },
    {
      key: 'repair',
      workerPatterns: [/(\d+)\s*(?:mechanics?|technicians?|repair\s*techs?|engineers?)/],
      equipPatterns: [
        /(\d+)\s*(?:solder(?:ing)?\s*(?:scopes?|stations?|bays?)|repair\s*bays?|(?:repair\s*)?bench(?:es)?)\b/,
      ],
      secPatterns: [/(?:repair|solder)\s*(?:takes?|at)?\s*(\d+)\s*s\b/],
    },
  ];

  for (const r of rules) {
    const w = matchCount(normalized, r.workerPatterns);
    if (w !== null) workersByArchetypeOrId[r.key] = w;
    const eq = matchCount(normalized, r.equipPatterns);
    if (eq !== null) equipmentByArchetypeOrId[r.key] = eq;
    if ([eq, w].some((n) => n !== null && (n < 1 || n > 12)))
      throw new Error('Each station can have 1–12 people and 1–12 equipment units.');
    const sec = matchCount(normalized, r.secPatterns);
    if (sec !== null) serviceTimeByArchetypeOrId[r.key] = clamp(Math.round(sec), 6, 240);
  }

  return {
    team,
    explicitTotalOrders,
    explicitBaseOrders,
    explicitMultiplier: explicitMultiplier !== null ? clamp(roundTenth(explicitMultiplier), 0.5, 10) : null,
    explicitCutoffMin: explicitCutoffMin !== null ? clamp(Math.round(explicitCutoffMin), 20, 150) : null,
    viral10xRequested,
    workersByArchetypeOrId,
    equipmentByArchetypeOrId,
    serviceTimeByArchetypeOrId,
  };
}

export function solveOrdersAndMultiplier(
  targetTotal: number,
  explicitMultiplier: number | null
): { baseOrders: number; demandMultiplier: number } {
  if (targetTotal < 6 || targetTotal > 5600) throw new Error('Use 6–5,600 total orders per shift.');
  const multiplier = explicitMultiplier ?? Math.max(1, Math.ceil(targetTotal / 560));
  const baseOrders = clamp(Math.round(targetTotal / multiplier), 6, 560);
  const demandMultiplier = roundFourDecimals(targetTotal / baseOrders);
  if (demandMultiplier < 0.5 || demandMultiplier > 10)
    throw new Error('The total and demand multiplier conflict. Try specifying a daily order count.');
  return { baseOrders, demandMultiplier };
}

export function hasExplicitRoute(prompt: string): boolean {
  return /(?:→|->|>)/.test(prompt);
}

const stationPatterns: Array<[RegExp, StationArchetype, string, string]> = [
  [/print|label/i, 'printer', 'label', 'Printers'],
  [/pack|wrap|box/i, 'bench', 'pack', 'Benches'],
  [/pick|receive|intake/i, 'shelf', 'pick', 'Carts'],
  [/bake|oven|roast|dry/i, 'oven', 'oven', 'Ovens'],
  [/wash|mix|blend/i, 'mixer', 'mix', 'Machines'],
  [/repair|solder/i, 'repair', 'repair', 'Tools'],
  [/check|inspect|test|quality/i, 'qa', 'qa', 'Stations'],
  [/sort|triage/i, 'triage', 'sort', 'Lanes'],
  [/dispatch|ship|dock|deliver/i, 'dock', 'dispatch', 'Bays'],
];

function buildExplicitRoute(prompt: string): FacilityLayout {
  const chain = prompt.split(/[,;\n]/).find(hasExplicitRoute)!;
  const parts = chain.split(/\s*(?:→|->|>)\s*/).map((part) => part.trim());
  const title = parts[0].match(/^(.+?)\s*:\s*(.*)$/);
  const name = title?.[1].trim() || 'Custom workshop';
  if (title) parts[0] = title[2].trim();
  if (parts.length > 8 || parts.some((label) => !label || label.length > 36) || name.length > 48) {
    throw new Error(
      'Use 2 to 8 named stations, up to 36 characters each. Keep the facility name under 49 characters.'
    );
  }
  const lanes = parts.map((label) => label.split('|').map((name) => name.trim()));
  if (
    lanes[0].length !== 1 ||
    lanes[lanes.length - 1].length !== 1 ||
    lanes.flat().length > 8 ||
    lanes.some((lane) => lane.length > 2 || lane.includes(''))
  ) {
    throw new Error(
      'Use one entry, one exit and at most eight stations. Separate two parallel steps with a vertical bar.'
    );
  }
  const used = new Set<string>();
  const stages = lanes.map((lane, i) =>
    lane.map((label, laneIndex) => {
      const matched = stationPatterns.find(([pattern]) => pattern.test(label));
      const last = i === parts.length - 1;
      const archetype = matched?.[1] ?? (last ? 'dock' : i === 0 ? 'shelf' : 'bench');
      const key = matched?.[2] ?? (last ? 'dispatch' : 'step');
      const id = used.has(key) ? key + '-' + (used.size + 1) : key;
      used.add(id);
      const x = 2.5 + (i * 18) / (parts.length - 1);
      const y = lane.length === 2 ? 1.45 + 4.5 * laneIndex : i === 0 || last ? 3.4 : i % 2 ? 2.2 : 4.6;
      const station = createEditableStationNode(id, label, archetype, x, y);
      station.equipmentLabel = matched?.[3] ?? 'Units';
      if (i === 0) station.workers = 3;
      if (i === parts.length - 2) station.equipmentUnits = 1;
      return station;
    })
  );
  const stations = stages.flat();
  const layoutKey = JSON.stringify([name, parts])
    .split('')
    .reduce((hash, char) => (Math.imul(31, hash) + char.charCodeAt(0)) >>> 0, 0);
  const bakery = /cake|baker|dough|roast|pastry/i.test(chain);
  const repair = /repair|electronics|returns|solder/i.test(chain);
  return {
    id: 'route-' + layoutKey.toString(36),
    name,
    itemNoun: 'order',
    catalog: ['Standard order', 'Priority order', 'Custom order'],
    theme: bakery ? 'artisan-bakery' : repair ? 'repair-lab' : 'holiday-fulfilment',
    vehicleKind: bakery ? 'bakery-van' : repair ? 'cargo-sprinter' : 'holiday-truck',
    entryStationId: stations[0].id,
    exitStationId: stations[stations.length - 1].id,
    stations,
    edges: stages.slice(1).flatMap((lane, i) =>
      stages[i].flatMap((from) =>
        lane.map((to) => ({
          from: from.id,
          to: to.id,
          weight: 1 / lane.length,
          isBackupRoute: false,
          enabled: true,
        }))
      )
    ),
  };
}

function buildCustomWorkflowFromPrompt(prompt: string): FacilityLayout | null {
  if (hasExplicitRoute(prompt)) return buildExplicitRoute(prompt);
  const route = naturalRoute(prompt);
  if (route) return buildExplicitRoute(route);
  if (identifiesBusiness(prompt)) return describedBusiness(prompt) ?? null;
  const lower = prompt.toLowerCase();

  if (
    lower.includes('bakery') ||
    lower.includes('pastry') ||
    lower.includes('croissant') ||
    lower.includes('oven') ||
    lower.includes('dough')
  ) {
    return createArtisanBakeryLayout();
  }

  if (
    lower.includes('repair') ||
    lower.includes('returns') ||
    lower.includes('rma') ||
    lower.includes('solder') ||
    lower.includes('refurb') ||
    lower.includes('triage')
  ) {
    return createRepairLabLayout();
  }

  if (lower.includes('roastery') || lower.includes('coffee') || lower.includes('espresso')) {
    return {
      id: 'coffee-roastery',
      catalog: ['House blend', 'Cold brew', 'Single origin'],
      name: 'Small-Batch Coffee Roastery',
      theme: 'artisan-bakery',
      vehicleKind: 'bakery-van',
      itemNoun: 'roast bag',
      entryStationId: 'beans',
      exitStationId: 'van',
      stations: [
        {
          id: 'beans',
          label: 'Green Bean Intake',
          archetype: 'shelf',
          equipmentLabel: 'Hoppers',
          workers: 2,
          equipmentUnits: 4,
          serviceTimeSec: 24,
          powerRequired: false,
          gridX: 3.0,
          gridY: 3.8,
        },
        {
          id: 'roast',
          label: 'Drum Roasters',
          archetype: 'oven',
          equipmentLabel: 'Roast Drums',
          workers: 2,
          equipmentUnits: 1,
          serviceTimeSec: 46,
          powerRequired: true,
          gridX: 8.6,
          gridY: 2.0,
        },
        {
          id: 'coldbrew',
          label: 'Cold Brew Line',
          archetype: 'counter',
          equipmentLabel: 'Steep Tanks',
          workers: 2,
          equipmentUnits: 3,
          serviceTimeSec: 32,
          powerRequired: false,
          gridX: 8.6,
          gridY: 5.8,
        },
        {
          id: 'bag',
          label: 'Grind & Bag',
          archetype: 'bench',
          equipmentLabel: 'Sealers',
          workers: 2,
          equipmentUnits: 4,
          serviceTimeSec: 28,
          powerRequired: true,
          gridX: 14.4,
          gridY: 3.8,
        },
        {
          id: 'van',
          label: 'Cafe Delivery Van',
          archetype: 'dock',
          equipmentLabel: 'Van Bays',
          workers: 2,
          equipmentUnits: 3,
          serviceTimeSec: 20,
          powerRequired: false,
          gridX: 19.6,
          gridY: 3.8,
        },
      ],
      edges: [
        {
          from: 'beans',
          to: 'roast',
          weight: 0.7,
          laneLabel: 'Whole Bean 70%',
          isBackupRoute: false,
          enabled: true,
        },
        {
          from: 'beans',
          to: 'coldbrew',
          weight: 0.3,
          laneLabel: 'Cold Brew 30%',
          isBackupRoute: false,
          enabled: true,
        },
        {
          from: 'roast',
          to: 'bag',
          weight: 1,
          laneLabel: 'Cooling Tray',
          isBackupRoute: false,
          enabled: true,
        },
        {
          from: 'coldbrew',
          to: 'bag',
          weight: 1,
          laneLabel: 'Bottling Line',
          isBackupRoute: false,
          enabled: true,
        },
        { from: 'bag', to: 'van', weight: 1, laneLabel: 'Crate Belt', isBackupRoute: false, enabled: true },
        {
          from: 'beans',
          to: 'coldbrew',
          weight: 0.5,
          laneLabel: 'Cold Brew Overflow',
          isBackupRoute: true,
          enabled: false,
        },
      ],
    };
  }

  return describedBusiness(normalizePromptNumbers(prompt)) ?? null;
}

export function reconcileScenarioWithPrompt(
  prompt: string,
  candidate: ScenarioConfig,
  baseConfig: ScenarioConfig,
  initialNotes: string[]
): { config: ScenarioConfig; extractedNotes: string[]; validationWarnings: GraphValidationError[] } {
  const constraints = extractExplicitPromptConstraints(prompt, baseConfig);
  const next = cloneConfig(candidate);
  let notes = [...initialNotes];
  const validationWarnings: GraphValidationError[] = [];

  const layoutCheck = validateFacilityLayout(next.layout);
  if (!layoutCheck.valid) {
    validationWarnings.push(...layoutCheck.errors);
    next.layout = cloneLayout(baseConfig.layout);
    notes.unshift('Reverted invalid workflow graph to verified floor layout.');
  }

  next.seed = baseConfig.seed;
  next.startClockMin = baseConfig.startClockMin;
  next.arrivalWindowMin = clamp(Math.round(baseConfig.arrivalWindowMin), 15, 90);
  next.cutoffMin = clamp(Math.round(next.cutoffMin), 20, 150);

  if (constraints.explicitBaseOrders !== null) {
    next.baseOrders = constraints.explicitBaseOrders;
    next.demandMultiplier = constraints.explicitMultiplier ?? 1;
  } else if (constraints.explicitTotalOrders !== null) {
    const solved = solveOrdersAndMultiplier(constraints.explicitTotalOrders, constraints.explicitMultiplier);
    const prevTotal = Math.round(next.baseOrders * next.demandMultiplier);
    next.baseOrders = solved.baseOrders;
    next.demandMultiplier = solved.demandMultiplier;
    const finalTotal = Math.round(next.baseOrders * next.demandMultiplier);
    if (prevTotal !== finalTotal) {
      notes = notes.filter((n) => !/demandMultiplier|multiplier|baseOrders/i.test(n));
      notes.unshift(
        `Total orders locked to ${finalTotal} (${next.baseOrders} base × ${next.demandMultiplier}×)`
      );
    }
  } else if (constraints.explicitMultiplier !== null) {
    next.baseOrders = baseConfig.baseOrders;
    next.demandMultiplier = constraints.explicitMultiplier;
  } else {
    next.baseOrders = clamp(Math.round(next.baseOrders), 6, 560);
    next.demandMultiplier = clamp(roundFourDecimals(next.demandMultiplier), 0.5, 10);
  }

  if (constraints.explicitCutoffMin !== null) {
    next.cutoffMin = constraints.explicitCutoffMin;
  }

  if (constraints.viral10xRequested && !next.incidents.some((i) => i.kind === 'viral_surge')) {
    next.incidents.push(createDisasterIncident('viral_surge', next.layout, { magnitude: 10 }));
    notes.unshift('Added Viral 10× Demand Spike incident (unclamped burst).');
  }

  const lockedStaff = new Set<string>();
  for (const st of next.layout.stations) {
    st.workers = clamp(Math.round(st.workers), 1, 12);
    st.equipmentUnits = clamp(Math.round(st.equipmentUnits), 1, 12);
    st.serviceTimeSec = clamp(Math.round(st.serviceTimeSec), 6, 240);

    const wOverride =
      constraints.workersByArchetypeOrId[st.id] ?? constraints.workersByArchetypeOrId[st.archetype];
    if (wOverride !== undefined) {
      st.workers = wOverride;
      lockedStaff.add(st.id);
    }

    const eqOverride =
      constraints.equipmentByArchetypeOrId[st.id] ?? constraints.equipmentByArchetypeOrId[st.archetype];
    if (eqOverride !== undefined) {
      if (st.equipmentUnits !== eqOverride) {
        notes.unshift(`${st.label} ${st.equipmentLabel.toLowerCase()} locked to ${eqOverride}`);
      }
      st.equipmentUnits = eqOverride;
    }

    const secOverride =
      constraints.serviceTimeByArchetypeOrId[st.id] ?? constraints.serviceTimeByArchetypeOrId[st.archetype];
    if (secOverride !== undefined) st.serviceTimeSec = secOverride;
  }

  next.baseOrders = clamp(Math.round(next.baseOrders), 6, 560);
  next.demandMultiplier = clamp(roundFourDecimals(next.demandMultiplier), 0.5, 10);
  for (const key of new Set([
    ...Object.keys(constraints.workersByArchetypeOrId),
    ...Object.keys(constraints.equipmentByArchetypeOrId),
    ...Object.keys(constraints.serviceTimeByArchetypeOrId),
  ])) {
    if (
      !next.layout.stations.some((st) => st.id === key || st.archetype === key) &&
      !(key === 'pack' && next.layout.id === 'bike-repair') &&
      !(key === 'repair' && next.layout.stations.some((s) => s.id === 'pack'))
    ) {
      notes.unshift(`No matching station for "${key}". Check the route before launching.`);
    }
  }
  if (constraints.team !== null) {
    assignTeam(next.layout.stations, constraints.team, lockedStaff);
    notes.unshift(`Allocated ${constraints.team} staff across ${next.layout.stations.length} stations.`);
  }
  next.name = `Custom · ${deriveSafeConfigSummaryName(next)}`.slice(0, 80);
  next.subtitle = `${Math.round(next.baseOrders * next.demandMultiplier)} orders · ${next.cutoffMin}m cutoff`;

  const validated = ScenarioConfigSchema.parse(next);
  const dedupedNotes = Array.from(new Set(notes)).slice(0, 8);
  return {
    config: validated,
    extractedNotes:
      dedupedNotes.length > 0
        ? dedupedNotes
        : [
            `Configured ${validated.layout.name} (${Math.round(validated.baseOrders * validated.demandMultiplier)} orders)`,
          ],
    validationWarnings,
  };
}

export function parseScenarioLocally(prompt: string, baseConfig?: ScenarioConfig): ParsedScenarioOutput {
  const detectedLayout = buildCustomWorkflowFromPrompt(prompt);
  let base: ScenarioConfig;
  if (detectedLayout) {
    if (detectedLayout.id === 'artisan-bakery') {
      base = createBakeryConfig({ layout: detectedLayout });
    } else if (detectedLayout.id === 'repair-lab') {
      base = createRepairLabConfig({ layout: detectedLayout });
    } else {
      base = createBaseHolidayConfig({ layout: detectedLayout, baseOrders: 88, demandMultiplier: 1 });
    }
  } else {
    base = baseConfig ? cloneConfig(baseConfig) : createBaseHolidayConfig();
  }

  const cfg = cloneConfig(base);
  const normalized = normalizePromptNumbers(prompt);
  const constraints = extractExplicitPromptConstraints(prompt, base);
  const notes: string[] = [];
  if (detectedLayout) {
    notes.push(`Built ${detectedLayout.name} with ${detectedLayout.stations.length} stations.`);
  }

  if (
    !detectedLayout &&
    !/^[\s\d]/.test(normalized) &&
    /\b(?:shop|lab|company|business|studio|kitchen|service|store|hospital|school|factory|agency)\b/.test(
      normalized
    )
  ) {
    notes.unshift(
      'No matching business found. Changes apply to the current floor. Use arrows for a new route.'
    );
  }
  if (constraints.explicitBaseOrders !== null) {
    cfg.baseOrders = constraints.explicitBaseOrders;
    cfg.demandMultiplier = constraints.explicitMultiplier ?? 1;
    notes.push(
      `Base orders set to ${cfg.baseOrders} (${Math.round(cfg.baseOrders * cfg.demandMultiplier)} total at ${cfg.demandMultiplier}×)`
    );
  } else if (constraints.explicitTotalOrders !== null) {
    const solved = solveOrdersAndMultiplier(constraints.explicitTotalOrders, constraints.explicitMultiplier);
    cfg.baseOrders = solved.baseOrders;
    cfg.demandMultiplier = solved.demandMultiplier;
    notes.push(`Total orders set to ${Math.round(cfg.baseOrders * cfg.demandMultiplier)}`);
  } else if (constraints.explicitMultiplier !== null) {
    cfg.demandMultiplier = constraints.explicitMultiplier;
    notes.push(`Demand load set to ${cfg.demandMultiplier}×`);
  } else if (normalized.includes('black friday')) {
    cfg.demandMultiplier = 3.0;
    notes.push('Demand load set to 3.0×');
  } else if (
    normalized.includes('normal') ||
    normalized.includes('quiet') ||
    normalized.includes('baseline')
  ) {
    cfg.demandMultiplier = 1.0;
    notes.push('Demand load set to 1.0×');
  }

  if (constraints.explicitCutoffMin !== null) {
    cfg.cutoffMin = constraints.explicitCutoffMin;
    notes.push(`Cutoff set to +${cfg.cutoffMin} min`);
  }

  if (normalized.includes('power outage') || normalized.includes('blackout')) {
    cfg.incidents.push(createDisasterIncident('power_outage', cfg.layout));
    notes.push('Added Temporary Power Outage incident');
  }
  if (normalized.includes('snowstorm') || normalized.includes('blizzard')) {
    cfg.incidents.push(createDisasterIncident('snowstorm_delay', cfg.layout));
    notes.push('Added Snowstorm Delay incident');
  }
  if (
    normalized.includes('printer jam') ||
    normalized.includes('equipment fail') ||
    normalized.includes('oven fail')
  ) {
    cfg.incidents.push(createDisasterIncident('equipment_failure', cfg.layout));
    notes.push('Added Equipment Failure incident');
  }
  if (normalized.includes('sick') || normalized.includes('illness')) {
    cfg.incidents.push(createDisasterIncident('workforce_illness', cfg.layout));
    notes.push('Added Workforce Illness incident');
  }
  if (normalized.includes('early truck') || normalized.includes('early van')) {
    cfg.incidents.push(createDisasterIncident('early_truck', cfg.layout));
    notes.push('Added Early Truck Departure incident');
  }

  const labelStation = cfg.layout.stations.find((s) => s.id === 'label' || s.archetype === 'printer');
  if (labelStation) {
    if (normalized.includes('slow printer') || normalized.includes('jammed printer')) {
      labelStation.serviceTimeSec = clamp(labelStation.serviceTimeSec + 14, 6, 240);
      notes.push(`Label printer slowed to ${labelStation.serviceTimeSec}s/parcel`);
    }
    if (normalized.includes('fast printer') || normalized.includes('upgraded printer')) {
      labelStation.serviceTimeSec = clamp(Math.round(labelStation.serviceTimeSec * 0.65), 6, 240);
      notes.push(`Label printer sped up to ${labelStation.serviceTimeSec}s/parcel`);
    }
  }

  if (
    !detectedLayout &&
    !notes.length &&
    !Object.keys(constraints.workersByArchetypeOrId).length &&
    !Object.keys(constraints.equipmentByArchetypeOrId).length &&
    !Object.keys(constraints.serviceTimeByArchetypeOrId).length &&
    constraints.team === null &&
    !constraints.viral10xRequested
  ) {
    throw new Error(
      'No matching settings found. Name a template or enter a station chain such as Receive > Wash > Sort > Dispatch.'
    );
  }
  const reconciled = reconcileScenarioWithPrompt(prompt, cfg, base, notes);
  return {
    config: reconciled.config,
    extractedNotes: reconciled.extractedNotes,
    mode: 'local-layout-builder',
    validationWarnings: reconciled.validationWarnings,
  };
}

export function getSupportedArchetypes(): ReadonlyArray<StationArchetype> {
  return ['shelf', 'bench', 'printer', 'dock', 'mixer', 'oven', 'counter', 'triage', 'repair', 'qa'];
}

export function createEditableStationNode(
  id: string,
  label: string,
  archetype: StationArchetype,
  gridX: number,
  gridY: number
): StationNode {
  return {
    id,
    label,
    archetype,
    equipmentLabel: 'Units',
    workers: 2,
    equipmentUnits: 2,
    serviceTimeSec: 32,
    powerRequired: archetype !== 'bench' && archetype !== 'shelf' && archetype !== 'counter',
    gridX,
    gridY,
  };
}
