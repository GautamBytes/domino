import { drillSetup } from './domain/tour';
const GuidedTour = lazy(() => import('./components/GuidedTour').then((m) => ({ default: m.GuidedTour })));
import { useSoundstage } from './useSoundstage';
import { AudioLines, VolumeOff, ChartNoAxesCombined, Timer, RotateCcw as Replay } from 'lucide-react';
import { DEFAULT_ECONOMY } from './domain/financeSettings';
import { lazy, Suspense } from 'react';
const OperationsAdvisor = lazy(() =>
  import('./components/OperationsAdvisor').then((x) => ({ default: x.OperationsAdvisor }))
);
import { DispatchFinish } from './components/DispatchFinish';
import './cinema.css';
import { LiveRace } from './components/LiveRace';
const FloorPlanner = lazy(() =>
  import('./components/FloorPlanner').then((m) => ({ default: m.FloorPlanner }))
);
import { branchAt } from './domain/branch';
import { projectedOrderCount, MAX_TOTAL_PARCELS_WITH_VIRAL } from './domain/engine';
import {
  Warehouse,
  Croissant,
  Wrench,
  Network,
  Split,
  Compass,
  PackagePlus,
  Printer,
  MoveRight,
  Radio,
  CirclePlay,
  X,
} from 'lucide-react';
import './studio.css';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  GitFork,
  Sparkles,
  FileText,
  SlidersHorizontal,
  Share2,
  AlertTriangle,
  ArrowRight,
  ArrowLeftRight,
  Clock,
  Scale,
  History,
  Trash2,
  SkipBack,
  SkipForward,
  FastForward,
} from 'lucide-react';
const AiScenarioModal = lazy(() =>
  import('./components/AiScenarioModal').then((x) => ({ default: x.AiScenarioModal }))
);
import { BranchModal } from './components/BranchModal';
import { DisasterDeck } from './components/DisasterDeck';
import { GiftTracePanel } from './components/GiftTracePanel';
import { IsometricShop } from './components/IsometricShop';
const ReportModal = lazy(() => import('./components/ReportModal').then((x) => ({ default: x.ReportModal })));
import { ShareModal } from './components/ShareModal';
import { ShopControls } from './components/ShopControls';
import {
  buildInterventionReveal,
  deriveDynamicShopName,
  deriveSafeConfigSummaryName,
  evaluateComparison,
  formatDemandMultiplier,
  matchWorkloadFromSource,
} from './domain/comparison';
import { buildRemedyOptions, createDisasterIncident } from './domain/disasters';
import { formatDuration, formatSimClock, getSnapshotAt, simulateShop } from './domain/engine';
import { getBuiltinLayouts } from './domain/layouts';
import {
  cloneConfig,
  createBakeryConfig,
  createBaseHolidayConfig,
  createExtraPackerFork,
  createPrinterUpgradeFork,
  createRepairLabConfig,
  getPresetPairs,
} from './domain/presets';
import type { DisasterKind, ScenarioConfig, SimulationResult, TimedIntervention } from './domain/types';
import { fetchComparisonById, saveComparison, type StorageMode } from './lib/api';
import {
  clearPrivateHistory,
  loadPrivateHistory,
  savePrivateHistoryEntry,
  type PrivateHistoryEntry,
} from './lib/localHistory';

type ViewMode = 'discover' | 'race';
type DiscoverChoice = 'packer' | 'printer' | null;

const SPEEDS = [1, 4, 12, 30] as const;

function pickFeaturedLateGift(resultA: SimulationResult, resultB: SimulationResult): string {
  const onTimeB = new Set(resultB.parcels.filter((p) => !p.missedCutoff).map((p) => p.order.id));
  const rescued = resultA.parcels.find((pA) => {
    return pA.missedCutoff && onTimeB.has(pA.order.id);
  });
  if (rescued) return rescued.order.id;
  const anyLateA = resultA.parcels.find((p) => p.missedCutoff);
  if (anyLateA) return anyLateA.order.id;
  const anyLateB = resultB.parcels.find((p) => p.missedCutoff);
  if (anyLateB) return anyLateB.order.id;
  return resultA.parcels[0]?.order.id ?? 'GIFT-001';
}

function getLayoutSwitchConfig(layoutId: string): ScenarioConfig {
  if (layoutId === 'artisan-bakery') return createBakeryConfig();
  if (layoutId === 'repair-lab') return createRepairLabConfig();
  return createBaseHolidayConfig();
}

function getDiscoverChoicesForLayout(config: ScenarioConfig): {
  choice1: { key: 'packer'; label: string; apply: (base: ScenarioConfig) => ScenarioConfig };
  choice2: { key: 'printer'; label: string; apply: (base: ScenarioConfig) => ScenarioConfig };
} {
  if (
    config.layout.id === 'holiday-fulfilment' &&
    config.layout.stations.some((s) => s.id === 'pack') &&
    config.layout.stations.some((s) => s.id === 'label')
  ) {
    return {
      choice1: {
        key: 'packer',
        label: 'Add +1 Gift Packer',
        apply: (base) => createExtraPackerFork(base),
      },
      choice2: {
        key: 'printer',
        label: 'Add +1 Label Printer',
        apply: (base) => createPrinterUpgradeFork(base),
      },
    };
  }
  const stEquip =
    config.layout.stations.find((s) => s.equipmentUnits < s.workers) ??
    config.layout.stations[Math.min(2, config.layout.stations.length - 1)];
  const stStaff =
    config.layout.stations.find((s) => s.id !== stEquip.id && s.id !== config.layout.exitStationId) ??
    config.layout.stations[0];
  return {
    choice1: {
      key: 'packer',
      label: `Add +1 Staff at ${stStaff.label}`,
      apply: (base) => {
        const next = cloneConfig(base);
        const target = next.layout.stations.find((s) => s.id === stStaff.id);
        if (target) target.workers = Math.min(12, target.workers + 1);
        next.name = `Branch B · +1 ${stStaff.label} Staff`;
        return next;
      },
    },
    choice2: {
      key: 'printer',
      label: `Add +1 Unit at ${stEquip.label}`,
      apply: (base) => {
        const next = cloneConfig(base);
        const target = next.layout.stations.find((s) => s.id === stEquip.id);
        if (target) target.equipmentUnits = Math.min(12, target.equipmentUnits + 1);
        next.name = `Branch B · +1 ${stEquip.label} Unit`;
        return next;
      },
    },
  };
}

export function App() {
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const [advisor, setAdvisor] = useState(false);
  const [economy, setEconomy] = useState(DEFAULT_ECONOMY);
  const [instant, setInstant] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('discover');
  const [discoverChoice, setDiscoverChoice] = useState<DiscoverChoice>(null);
  const [editingFloor, setEditingFloor] = useState(false);
  const [following, setFollowing] = useState(false);
  const [tour, setTour] = useState(() => new URLSearchParams(location.search).get('tour') === '1');
  const [drill, setDrill] = useState(false);
  const [branchSource, setBranchSource] = useState<'A' | 'B'>('A');
  const [eventDuration, setEventDuration] = useState(0);
  const [target, setTarget] = useState('');
  const [branchTarget, setBranchTarget] = useState('');
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const [shopA, setShopA] = useState<ScenarioConfig>(() => createBaseHolidayConfig());
  const [shopB, setShopB] = useState<ScenarioConfig>(() => createPrinterUpgradeFork());

  const [simSec, setSimSec] = useState<number>(21 * 60);
  const [isPlaying, setIsPlaying] = useState<boolean>(() => !reducedMotion);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(4);

  const [selectedGiftId, setSelectedGiftId] = useState<string | null>(null);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [branchModalOpen, setBranchModalOpen] = useState(false);
  const [branchForkSec, setBranchForkSec] = useState<number>(1080);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [forkTransitioning, setForkTransitioning] = useState(false);

  const [savingShare, setSavingShare] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [permalinkUrl, setPermalinkUrl] = useState<string | null>(null);
  const [storageMode, setStorageMode] = useState<StorageMode | null>(null);
  const [loadBanner, setLoadBanner] = useState<string | null>(null);
  const [privateHistory, setPrivateHistory] = useState<PrivateHistoryEntry[]>(() =>
    typeof window !== 'undefined' ? loadPrivateHistory() : []
  );

  const rafRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number | null>(null);
  const forkTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (ev: MediaQueryListEvent) => {
      setReducedMotion(ev.matches);
      if (ev.matches) {
        setIsPlaying(false);
        setForkTransitioning(false);
      }
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const resultA = useMemo(() => simulateShop(shopA), [shopA]);
  const resultB = useMemo(() => simulateShop(shopB), [shopB]);
  const verdict = useMemo(() => evaluateComparison(resultA, resultB), [resultA, resultB]);

  const maxTimelineSec = useMemo(() => {
    if (viewMode === 'discover') {
      return Math.max(resultA.summary.effectiveCutoffSec + 900, resultA.summary.lastParcelLoadedSec + 180);
    }
    return Math.max(
      resultA.summary.effectiveCutoffSec + 900,
      resultB.summary.effectiveCutoffSec + 900,
      resultA.summary.lastParcelLoadedSec + 180,
      resultB.summary.lastParcelLoadedSec + 180
    );
  }, [resultA, resultB, viewMode]);

  useEffect(() => {
    setSimSec((cur) => Math.min(cur, maxTimelineSec));
  }, [maxTimelineSec]);

  useEffect(() => {
    if (selectedGiftId && resultA.parcels.some((p) => p.order.id === selectedGiftId)) return;
    setSelectedGiftId(pickFeaturedLateGift(resultA, resultB));
  }, [resultA, resultB, selectedGiftId]);

  // Load shared comparison from ?c=<id>
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('c') ?? params.get('run');
    if (!id) return;
    let active = true;
    fetchComparisonById(id)
      .then(({ record, storageMode: mode }) => {
        if (!active) return;
        setEconomy(record.economy ?? DEFAULT_ECONOMY);
        setShopA(record.shopA);
        setShopB(record.shopB);
        setViewMode('race');
        setDiscoverChoice(null);
        setStorageMode(mode);
        setPermalinkUrl(`${window.location.origin}/?c=${record.id}`);
        const maxCutoff = Math.max(record.shopA.cutoffMin, record.shopB.cutoffMin) * 60;
        setInstant(true);
        setSimSec(maxCutoff);
        setIsPlaying(false);
        setLoadBanner(
          `Loaded shared comparison #${record.id.slice(0, 8)} (${
            mode === 'netlify-database' ? 'Netlify Database' : 'Local Preview Storage'
          })`
        );
      })
      .catch((err) => {
        if (!active) return;
        setLoadBanner(err instanceof Error ? err.message : 'Could not load shared comparison');
      });
    return () => {
      active = false;
    };
  }, []);

  // Deterministic playback loop
  useEffect(() => {
    if (
      !isPlaying ||
      tour ||
      advisor ||
      forkTransitioning ||
      editingFloor ||
      aiModalOpen ||
      shareModalOpen ||
      reportModalOpen ||
      branchModalOpen
    ) {
      lastFrameRef.current = null;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      return;
    }

    const tick = (now: number) => {
      if (lastFrameRef.current === null) {
        lastFrameRef.current = now;
      }
      const dtSec = Math.min(0.1, (now - lastFrameRef.current) / 1000);
      lastFrameRef.current = now;
      const simDelta = dtSec * 6 * speed;

      setSimSec((prev) => {
        const next = prev + simDelta;
        if (next >= maxTimelineSec) {
          setIsPlaying(false);
          return maxTimelineSec;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [
    tour,
    isPlaying,
    speed,
    maxTimelineSec,
    forkTransitioning,
    editingFloor,
    advisor,
    aiModalOpen,
    shareModalOpen,
    reportModalOpen,
    branchModalOpen,
  ]);

  const snapA = useMemo(() => getSnapshotAt(resultA, simSec), [resultA, simSec]);
  const snapB = useMemo(
    () => (viewMode === 'race' ? getSnapshotAt(resultB, simSec) : snapA),
    [viewMode, resultB, simSec, snapA]
  );

  const triggerForkAnimation = useCallback(() => {
    setInstant(false);
    if (reducedMotion) {
      setForkTransitioning(false);
      return;
    }
    if (forkTimerRef.current !== null) window.clearTimeout(forkTimerRef.current);
    setForkTransitioning(true);
    forkTimerRef.current = window.setTimeout(() => {
      setForkTransitioning(false);
      forkTimerRef.current = null;
    }, 1650);
  }, [reducedMotion]);

  const source = branchSource === 'B' && viewMode === 'race' ? shopB : shopA;
  const previousLink = useRef<string | null>(null);
  useEffect(() => {
    if (previousLink.current && !permalinkUrl) {
      window.history.replaceState({}, '', window.location.pathname);
      setLoadBanner((current) => (current?.startsWith('Loaded shared') ? null : current));
    }
    previousLink.current = permalinkUrl;
  }, [permalinkUrl]);
  useEffect(() => {
    setTarget('');
  }, [shopA.layout.id]);
  const openFreezeAndBranch = useCallback(() => {
    setIsPlaying(false);
    setDrill(false);
    setBranchTarget('');
    setBranchSource('A');
    const maxFork = Math.min(14400, Math.max(0, resultA.summary.effectiveCutoffSec - 1));
    const clamped = Math.max(0, Math.min(maxFork, Math.floor(simSec)));
    setBranchForkSec(clamped);
    setBranchModalOpen(true);
  }, [resultA.summary.effectiveCutoffSec, simSec]);

  // Keyboard accessibility shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (tour) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        e.key !== 'Escape' &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'Escape') {
        setAdvisor(false);
        setEditingFloor(false);
        setAiModalOpen(false);
        setBranchModalOpen(false);
        setReportModalOpen(false);
        setShareModalOpen(false);
        return;
      }
      if (advisor || editingFloor || aiModalOpen || branchModalOpen || reportModalOpen || shareModalOpen)
        return;

      if (e.key === ' ' && target?.closest('button')) return;
      if (e.key === ' ') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setIsPlaying(false);
        setSimSec((cur) => Math.max(0, cur - 60));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setIsPlaying(false);
        setSimSec((cur) => Math.min(maxTimelineSec, cur + 60));
      } else if (e.key.toLowerCase() === 'b') {
        e.preventDefault();
        openFreezeAndBranch();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    editingFloor,
    advisor,
    aiModalOpen,
    branchModalOpen,
    reportModalOpen,
    shareModalOpen,
    maxTimelineSec,
    tour,
    openFreezeAndBranch,
  ]);

  const handleSwitchLayout = (layoutId: string) => {
    setInstant(false);
    setSpeed(4);
    setTarget('');
    setEventDuration(0);
    setCustomizeOpen(false);

    const nextBase = getLayoutSwitchConfig(layoutId);
    const choices = getDiscoverChoicesForLayout(nextBase);
    setShopA(nextBase);
    setShopB(choices.choice2.apply(nextBase));
    setViewMode('discover');
    setDiscoverChoice(null);
    setPermalinkUrl(null);
    setLoadBanner(null);
    setSimSec(20 * 60);
    setIsPlaying(!reducedMotion);
  };

  const handleDiscoverIntervention = (choice: 'packer' | 'printer') => {
    const choices = getDiscoverChoicesForLayout(shopA);
    setCustomizeOpen(false);
    const baseline = cloneConfig(shopA);
    baseline.interventions = [];
    baseline.branchPointSec = null;
    baseline.name =
      baseline.layout.id === 'holiday-fulfilment'
        ? 'Shop A · Baseline Layout'
        : `Branch A · ${baseline.layout.name}`;

    const forked = choice === 'packer' ? choices.choice1.apply(baseline) : choices.choice2.apply(baseline);

    window.scrollTo(0, 0);
    setSelectedGiftId(null);
    setShopA(baseline);
    setShopB(forked);
    setDiscoverChoice(choice);
    setViewMode('race');
    setPermalinkUrl(null);
    setLoadBanner(null);
    triggerForkAnimation();
    setSimSec(5 * 60);
    setSpeed(30);
    setIsPlaying(!reducedMotion);
  };

  const handleRacePackerVsPrinter = () => {
    const base = createBaseHolidayConfig({
      layout: shopA.layout,
      seed: shopA.seed,
      baseOrders: shopA.baseOrders,
      demandMultiplier: shopA.demandMultiplier,
      arrivalWindowMin: shopA.arrivalWindowMin,
      startClockMin: shopA.startClockMin,
      cutoffMin: shopA.cutoffMin,
      incidents: shopA.incidents.map((i) => ({ ...i })),
    });
    setSelectedGiftId(null);
    setShopA(createExtraPackerFork(base));
    setShopB(createPrinterUpgradeFork(base));
    setDiscoverChoice(null);
    setViewMode('race');
    setPermalinkUrl(null);
    setCustomizeOpen(false);
    triggerForkAnimation();
    setSimSec(5 * 60);
    setSpeed(30);
    setIsPlaying(!reducedMotion);
  };

  const handlePickBranchRemedy = (remedy: TimedIntervention) => {
    if (remedy.kind === 'reassign_staff' && remedy.sourceStationId) {
      const donor = getSnapshotAt(source === shopB ? resultB : resultA, branchForkSec).stations[
        remedy.sourceStationId
      ];
      if (!donor || donor.workers < 2) {
        setBranchModalOpen(false);
        setLoadBanner('That station has no spare workers at this time. Choose another change.');
        return;
      }
    }
    setSpeed(30);
    const [branchA, branchB] = branchAt(source, remedy);
    if (branchB.interventions.length > 12) {
      setBranchModalOpen(false);
      setLoadBanner(
        'This plan already has 12 changes. Rewind to an earlier point to try a different decision.'
      );
      return;
    }
    setCustomizeOpen(false);
    setSelectedGiftId(null);
    setShopA(branchA);
    setShopB(branchB);
    setDiscoverChoice(null);
    setViewMode('race');
    setBranchModalOpen(false);
    setPermalinkUrl(null);
    setLoadBanner(null);
    triggerForkAnimation();
    // Rewind slightly before branch point so user sees identical history cross the fork and diverge
    setSimSec(Math.max(0, branchForkSec - 90));
    window.scrollTo(0, 0);
    setIsPlaying(!reducedMotion);
  };

  const handleResetBranch = () => {
    const clean = cloneConfig(shopA);
    clean.interventions = [];
    clean.branchPointSec = null;
    clean.name = deriveDynamicShopName('A', clean);
    setShopA(clean);
    setCustomizeOpen(false);
    setShopB(getDiscoverChoicesForLayout(clean).choice2.apply(clean));
    setViewMode('discover');
    setDiscoverChoice(null);
    setPermalinkUrl(null);
    setSimSec(18 * 60);
    setIsPlaying(!reducedMotion);
  };

  const handleSwapBranches = () => {
    const prevA = cloneConfig(shopA);
    const prevB = cloneConfig(shopB);
    prevB.name = prevB.name.replace(/^(Shop|Branch) B/, '$1 A');
    prevA.name = prevA.name.replace(/^(Shop|Branch) A/, '$1 B');
    setDiscoverChoice(null);
    setShopA(prevB);
    setShopB(prevA);
    setPermalinkUrl(null);
  };

  const triggerMin = Math.max(0, Math.min(120, shopA.cutoffMin - 1, Math.floor(simSec / 60)));
  const canRun = (cfg: ScenarioConfig) => {
    if (cfg.incidents.length > 12 || projectedOrderCount(cfg) > MAX_TOTAL_PARCELS_WITH_VIRAL) {
      setLoadBanner(
        'A shift can include 12 disruptions and 25,000 orders. Remove an incident or lower demand first.'
      );
      return false;
    }
    return true;
  };
  const handleInjectDisaster = (kind: DisasterKind) => {
    const inc = createDisasterIncident(kind, shopA.layout, {
      startMin: triggerMin,
      durationMin: kind !== 'early_truck' && eventDuration ? eventDuration : undefined,
      id: 'inc-' + crypto.randomUUID(),
      targetStationId:
        (kind === 'equipment_failure' || kind === 'workforce_illness') && target ? target : undefined,
    });

    const addTo = (cfg: ScenarioConfig): ScenarioConfig => {
      const next = cloneConfig(cfg);
      next.incidents = [...next.incidents, { ...inc }];
      return next;
    };

    if (!canRun(addTo(shopA)) || (viewMode === 'race' && verdict.kind === 'fair' && !canRun(addTo(shopB))))
      return;
    setDiscoverChoice(null);
    setInstant(false);
    setShopA((cur) => addTo(cur));
    if (viewMode === 'race' && verdict.kind === 'fair') {
      setShopB((cur) => addTo(cur));
    }
    setPermalinkUrl(null);
    setSimSec(inc.startMin * 60);
    setIsPlaying(!reducedMotion);
  };

  const handleRemoveDisaster = (id: string) => {
    const strip = (cfg: ScenarioConfig): ScenarioConfig => {
      const next = cloneConfig(cfg);
      next.incidents = next.incidents.filter((i) => i.id !== id);
      return next;
    };
    setDiscoverChoice(null);
    setShopA((cur) => strip(cur));
    if (viewMode === 'race' && verdict.kind === 'fair') {
      setShopB((cur) => strip(cur));
    }
    setPermalinkUrl(null);
  };

  const handleClearDisasters = () => {
    const clear = (cfg: ScenarioConfig): ScenarioConfig => {
      const next = cloneConfig(cfg);
      next.incidents = [];
      return next;
    };
    setDiscoverChoice(null);
    setShopA((cur) => clear(cur));
    if (viewMode === 'race' && verdict.kind === 'fair') {
      setShopB((cur) => clear(cur));
    }
    setPermalinkUrl(null);
  };

  const handleApplyPreset = (presetId: string) => {
    setCustomizeOpen(false);
    const preset = getPresetPairs().find((p) => p.id === presetId);
    if (!preset) return;
    setShopA(cloneConfig(preset.shopA));
    setShopB(cloneConfig(preset.shopB));
    setDiscoverChoice(null);
    setViewMode('race');
    setPermalinkUrl(null);
    setCustomizeOpen(false);
    triggerForkAnimation();
    setSimSec(5 * 60);
    setSpeed(30);
    setIsPlaying(!reducedMotion);
  };

  const handleUpdateSharedInputs = (patch: Partial<ScenarioConfig>) => {
    const applyPatch = (slot: 'A' | 'B', cfg: ScenarioConfig): ScenarioConfig => {
      const next = cloneConfig(cfg);
      Object.assign(next, patch);
      const total = Math.round(next.baseOrders * next.demandMultiplier);
      const cutoffClock = formatSimClock(next.startClockMin, next.cutoffMin * 60).slice(0, 5);
      next.subtitle = `${total} orders (${formatDemandMultiplier(next.demandMultiplier)}× load) before the ${cutoffClock} cutoff`;
      next.name = deriveDynamicShopName(slot, next);
      return next;
    };
    if (!canRun(applyPatch('A', shopA)) || !canRun(applyPatch('B', shopB))) return;
    setDiscoverChoice(null);
    setShopA((cur) => applyPatch('A', cur));
    setShopB((cur) => applyPatch('B', cur));
    setPermalinkUrl(null);
  };

  const handleMatchWorkloads = (source: 'A' | 'B') => {
    if (source === 'A') {
      setShopB((curB) => {
        const matched = matchWorkloadFromSource(shopA, curB);
        matched.name = deriveDynamicShopName('B', matched);
        return matched;
      });
    } else {
      setShopA((curA) => {
        const matched = matchWorkloadFromSource(shopB, curA);
        matched.name = deriveDynamicShopName('A', matched);
        return matched;
      });
    }
    setPermalinkUrl(null);
  };

  const handleApplyAiConfig = (cfg: ScenarioConfig, target: 'A' | 'B' | 'both') => {
    setInstant(false);
    setSpeed(4);
    setLoadBanner(null);
    setCustomizeOpen(false);
    setTarget('');
    if (target === 'both') {
      const a = cloneConfig(cfg);
      a.name = deriveDynamicShopName('A', a);
      const choices = getDiscoverChoicesForLayout(a);
      const b = choices.choice2.apply(a);
      setShopA(a);
      setShopB(b);
      setDiscoverChoice(null);
      setViewMode('race');
      triggerForkAnimation();
      setSimSec(0);
      setSpeed(30);
      setIsPlaying(!reducedMotion);
    } else if (target === 'A') {
      const a = cloneConfig(cfg);
      a.name = a.layout.name;
      setShopA(a);
      {
        const choices = getDiscoverChoicesForLayout(a);
        setShopB(choices.choice2.apply(a));
      }
      setViewMode('discover');
      setDiscoverChoice(null);
      setSimSec(Math.min(18 * 60, a.cutoffMin * 30));
      setIsPlaying(!reducedMotion);
    } else {
      const b = cloneConfig(cfg);
      b.name = deriveDynamicShopName('B', b);
      setShopB(b);
      setDiscoverChoice(null);
      setViewMode('race');
      setSimSec(0);
      setSpeed(30);
      setIsPlaying(!reducedMotion);
    }
    setPermalinkUrl(null);
  };

  const handleConfirmShare = async () => {
    setSavingShare(true);
    setShareError(null);
    try {
      const title =
        verdict.kind === 'fair'
          ? `${deriveSafeConfigSummaryName(shopA)} vs ${deriveSafeConfigSummaryName(shopB)}`
          : `Unmatched · ${deriveSafeConfigSummaryName(shopA)} vs ${deriveSafeConfigSummaryName(shopB)}`;
      const { record, storageMode: mode } = await saveComparison({
        title: title.slice(0, 96),
        economy,
        shopA,
        shopB,
        selectedGiftId,
        publicShareOptIn: true,
      });
      const url = `${window.location.origin}/?c=${record.id}`;
      setPermalinkUrl(url);
      setStorageMode(mode);
      window.history.replaceState({}, '', `/?c=${record.id}`);
      setPrivateHistory(savePrivateHistoryEntry(record, url));
    } catch (err) {
      setShareError(err instanceof Error ? err.message : 'Could not create shareable link');
    } finally {
      setSavingShare(false);
    }
  };

  const discoverChoices = useMemo(() => getDiscoverChoicesForLayout(shopA), [shopA]);
  const branchRemedies = useMemo(
    () =>
      buildRemedyOptions(
        source.layout,
        branchTarget || (source === shopB ? resultB : resultA).summary.bottleneckStation,
        branchForkSec
      ),
    [source, shopB, branchTarget, resultA, resultB, branchForkSec]
  );

  const reveal = useMemo(() => {
    if (viewMode !== 'race' || !discoverChoice || verdict.kind !== 'fair') return null;
    return buildInterventionReveal(resultA, resultB, discoverChoice);
  }, [viewMode, discoverChoice, verdict.kind, resultA, resultB]);

  const effectiveCutoffA = resultA.summary.effectiveCutoffSec;
  const cutoffClockA = formatSimClock(shopA.startClockMin, effectiveCutoffA).slice(0, 5);
  const startClockA = formatSimClock(shopA.startClockMin, 0).slice(0, 5);
  const activeBranchPoint = shopB.branchPointSec ?? shopA.branchPointSec ?? null;
  const isSpoilerFreeDiscover = viewMode === 'discover';

  const pluralNoun = (noun: string, count = 2) =>
    count === 1 ? noun : noun.endsWith('x') ? `${noun}es` : `${noun}s`;

  const liveSubtitle = (res: SimulationResult) => {
    const { config, summary } = res;
    const cutoffStr = formatSimClock(config.startClockMin, summary.effectiveCutoffSec).slice(0, 5);
    const loadDetail =
      summary.viralOrders > 0
        ? `${summary.baselineOrders} base + ${summary.viralOrders} viral`
        : `${formatDemandMultiplier(config.demandMultiplier)}× load`;
    return `${summary.totalOrders} ${pluralNoun(config.layout.itemNoun, summary.totalOrders)} (${loadDetail}) before the ${cutoffStr} cutoff`;
  };

  const race = viewMode === 'race';
  const finished = race && snapA.cutoffReached && snapB.cutoffReached;
  const racing = race && !instant && !finished;
  const fairRace = race && verdict.kind === 'fair';
  const remaining = Math.ceil(Math.max(snapA.effectiveCutoffSec, snapB.effectiveCutoffSec) - simSec);
  const wasRunning = useRef(false);
  useEffect(() => {
    if (finished && wasRunning.current && !instant && !following && !reducedMotion) {
      document.querySelector('.dispatch-ticket')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    wasRunning.current = race && !finished && isPlaying;
  }, [finished, race, isPlaying, instant, following, reducedMotion]);
  const audio = useSoundstage(
    snapA,
    race ? snapB : undefined,
    isPlaying &&
      !tour &&
      !advisor &&
      !branchModalOpen &&
      !editingFloor &&
      !shareModalOpen &&
      !reportModalOpen &&
      !aiModalOpen,
    speed,
    race && forkTransitioning,
    finished
  );
  const raceCaption =
    activeBranchPoint !== null
      ? 'Branched at ' + formatSimClock(shopA.startClockMin, activeBranchPoint) + '. '
      : '';
  const atFinish = remaining <= 540;
  const featured = useMemo(() => pickFeaturedLateGift(resultA, resultB), [resultA, resultB]);
  useEffect(() => {
    setFollowing(false);
  }, [shopA, shopB, viewMode]);
  const replayOrder = (id: string) => {
    const parcel = resultA.parcels.find((p) => p.order.id === id);
    if (!parcel) return;
    setInstant(false);
    setSelectedGiftId(id);
    setSimSec(parcel.order.arrivalSec);
    setFollowing(true);
    setSpeed(12);
    setIsPlaying(!reducedMotion);
    requestAnimationFrame(() => document.querySelector('.stage')?.scrollIntoView({ block: 'center' }));
  };
  const follow = () => {
    if (following) {
      setFollowing(false);
      return;
    }
    const selected = resultA.parcels.find((p) => p.order.id === selectedGiftId) ?? resultA.parcels[0];
    setSelectedGiftId(selected.order.id);
    setInstant(false);
    setSimSec(selected.order.arrivalSec);
    setFollowing(true);
    setSpeed(1);
    setIsPlaying(!reducedMotion);
    document.querySelector('.stage')?.scrollIntoView({ block: 'center' });
  };
  const traceParcel = (id: string) => {
    if (racing) {
      setSelectedGiftId(id);
      setFollowing(true);
      return;
    }
    setFollowing(false);
    setSelectedGiftId(id);
    setIsPlaying(false);
    requestAnimationFrame(() =>
      document
        .querySelector('[aria-label="Parcel Wait-Trace Inspector"]')
        ?.scrollIntoView({ block: 'center' })
    );
  };
  const seeFinish = () => {
    setForkTransitioning(false);
    setSimSec(Math.max(resultA.summary.effectiveCutoffSec, resultB.summary.effectiveCutoffSec) + 90);
    setIsPlaying(false);
  };
  const clearStaleComparison = () => {
    setDiscoverChoice(null);
    setPermalinkUrl(null);
    setLoadBanner(null);
  };

  const forecast = resultA.summary.missedCutoff;
  const quickStart = () => {
    const c = drillSetup();
    setInstant(false);
    setDrill(true);
    setBranchTarget('label');
    setShopA(c);
    setShopB(createPrinterUpgradeFork(c));
    setDiscoverChoice(null);
    setLoadBanner(null);
    setTarget('');
    setEventDuration(0);
    setPermalinkUrl(null);
    setSimSec(18 * 60);
    setBranchForkSec(18 * 60);
    setBranchSource('A');
    setSpeed(30);
    setIsPlaying(false);
    setCustomizeOpen(false);
    setBranchModalOpen(true);
  };
  function closeTour() {
    setTour(false);
    if (new URLSearchParams(location.search).has('tour')) history.replaceState({}, '', location.pathname);
    window.scrollTo(0, 0);
  }
  if (tour)
    return (
      <Suspense fallback={<p className="opening-panel">Loading the rescue drill…</p>}>
        <GuidedTour
          reduced={reducedMotion}
          exit={closeTour}
          play={() => {
            closeTour();
            quickStart();
          }}
          explore={(a, b, action, id) => {
            closeTour();
            setShopA(a);
            setShopB(b);
            setViewMode('race');
            setInstant(false);
            setSelectedGiftId(id);
            setFollowing(false);
            setDiscoverChoice(null);
            setPermalinkUrl(null);
            setLoadBanner(null);
            setCustomizeOpen(false);
            setEconomy(DEFAULT_ECONOMY);
            setSimSec(3690);
            setIsPlaying(false);
            if (action === 'costs') setAdvisor(true);
            if (action === 'trace')
              requestAnimationFrame(() =>
                document
                  .querySelector('[aria-label="Parcel Wait-Trace Inspector"]')
                  ?.scrollIntoView({ block: 'center' })
              );
            if (action === 'replay')
              requestAnimationFrame(() => {
                const p = simulateShop(a).parcels.find((p) => p.order.id === id);
                if (p) {
                  setSimSec(p.order.arrivalSec);
                  setFollowing(true);
                  setSpeed(12);
                  setIsPlaying(!reducedMotion);
                }
              });
          }}
        />
      </Suspense>
    );
  return (
    <div className={'studio ' + viewMode}>
      <header className="mast">
        <div>
          <div className="wordmark">
            <svg width="36" height="36" viewBox="0 0 40 40" aria-hidden="true">
              <g transform="rotate(24 20 20)">
                <rect x="9" y="2" width="22" height="36" rx="5" fill="#ff7546" />
                <path stroke="#102642" strokeWidth="2" d="M9 20H31" />
                {[
                  [15, 8],
                  [25, 14],
                  [20, 29],
                ].map(([x, y]) => (
                  <circle key={x} cx={x} cy={y} r="2.55" fill="white" />
                ))}
              </g>
            </svg>
            DOMINO <small className="edition">V5</small>
          </div>
          <nav aria-label="Facility Workflows">
            {getBuiltinLayouts().map((layout, i) => {
              const Icon = [Warehouse, Croissant, Wrench][i];
              return (
                <button
                  key={layout.id}
                  onClick={() => handleSwitchLayout(layout.id)}
                  aria-pressed={shopA.layout.id === layout.id}
                >
                  <Icon size={16} />
                  {['Holiday Shop', 'Artisan Bakery', 'Repair Lab'][i]}
                </button>
              );
            })}
          </nav>
          <div className="mast-actions">
            <button
              onClick={audio.toggle}
              className="sound-toggle"
              aria-label={audio.enabled ? 'Mute sound' : 'Enable sound'}
              title={audio.enabled ? 'Mute sound' : 'Enable sound'}
              aria-pressed={audio.enabled}
            >
              {audio.enabled ? <AudioLines size={18} /> : <VolumeOff size={18} />}
            </button>
            <button onClick={() => setEditingFloor(true)} aria-label="Floor editor" title="Floor editor">
              <Network size={17} />
              <span>Floor editor</span>
            </button>
            <button
              aria-label="Customize"
              title="Customize"
              aria-expanded={customizeOpen}
              onClick={() => {
                setCustomizeOpen(!customizeOpen);
                if (!customizeOpen) setIsPlaying(false);
              }}
            >
              <SlidersHorizontal size={17} />
              <span>Customize</span>
            </button>
            <button className="ai-launch" onClick={() => setAiModalOpen(true)}>
              <Sparkles size={16} />
              AI Scenario
            </button>
          </div>
        </div>
      </header>
      <main>
        <div className="mode-row">
          <div className="segment">
            <button
              aria-pressed={!race}
              onClick={() => {
                setViewMode('discover');
                setDiscoverChoice(null);
                setForkTransitioning(false);
                setLoadBanner(null);
              }}
            >
              <Compass size={16} />
              Discover
            </button>
            <button
              aria-pressed={race}
              onClick={() => {
                setInstant(false);
                setViewMode('race');
                setDiscoverChoice(null);
              }}
            >
              <Split size={16} />
              Side-by-Side Race
            </button>
          </div>
          <div className="action-hub">
            {!race && (
              <button
                className="tour-cta"
                aria-label="Watch 30-second tour"
                onClick={() => {
                  setTour(true);
                  window.scrollTo(0, 0);
                }}
              >
                <CirclePlay size={16} />
                30s tour
              </button>
            )}
            <button
              className="advisor-launch"
              onClick={() => setAdvisor(true)}
              aria-label="Operations advisor"
            >
              <ChartNoAxesCombined size={18} />
              <span>Operations </span>Advisor
            </button>
            {race ? (
              <div className="out-actions">
                <button
                  onClick={() => {
                    setShareError(null);
                    setShareModalOpen(true);
                  }}
                  aria-label="Share Link"
                >
                  <Share2 size={16} />
                  <span>Share Link</span>
                </button>
                {!racing && (
                  <button onClick={() => setReportModalOpen(true)} aria-label="Export Report">
                    <FileText size={16} />
                    <span>Export Report</span>
                  </button>
                )}
              </div>
            ) : (
              <button
                className="challenge"
                onClick={quickStart}
                title="Try a jammed printer at the holiday shop"
                aria-label="Play the rescue drill"
              >
                <CirclePlay size={17} /> <span>Play the </span>rescue drill
              </button>
            )}
          </div>
        </div>
        {loadBanner && (
          <div className="rounded-xl border border-[#1E6B52]/35 bg-[#1E6B52]/10 px-3.5 py-2 text-xs text-[#16523E] flex items-center justify-between gap-2">
            <span className="font-semibold">{loadBanner}</span>
            <button
              type="button"
              onClick={() => setLoadBanner(null)}
              className="text-[11px] underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* COLLAPSIBLE CUSTOMIZE & PRESETS DRAWER */}
        {customizeOpen && (
          <section
            aria-label="Customize Shift Parameters"
            className="rounded-2xl border border-[#DDD1BC] bg-[#FBF7EE] p-4 shadow-xs space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E8DEC9]">
              <h2 className="text-sm font-bold text-[#172126]">Shift settings</h2>
              <div className="flex flex-wrap items-center gap-1.5">
                {getPresetPairs().map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleApplyPreset(preset.id)}
                    className="text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-[#D4C6AC] bg-[#FCF9F2] hover:bg-[#EFE7D8] text-[#172126] cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              className="close-settings"
              aria-label="Close settings"
              onClick={() => setCustomizeOpen(false)}
            >
              <X size={16} />
            </button>
            <div className="incident-options">
              <label>
                Disruption duration{' '}
                <select value={eventDuration} onChange={(e) => setEventDuration(Number(e.target.value))}>
                  <option value={0}>By event</option>
                  {[2, 5, 10, 15, 20, 30, 45, 60].map((n) => (
                    <option key={n} value={n}>
                      {n} minutes
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Machine jam and illness target{' '}
                <select
                  className="border rounded-lg p-2"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                >
                  <option value="">Automatic</option>
                  {shopA.layout.stations.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="rounded-xl border border-[#E6DCC9] bg-[#FCF9F2] p-3 text-xs space-y-1.5 block">
                <div className="flex justify-between">
                  <span className="font-bold text-[#172126]">Demand Multiplier</span>
                  <span className="font-mono-num font-bold text-[#1E6B52]">
                    {formatDemandMultiplier(shopA.demandMultiplier)}× (
                    {Math.round(shopA.baseOrders * shopA.demandMultiplier)} orders)
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Demand multiplier"
                  min={0.5}
                  max={10}
                  step={0.1}
                  value={Math.min(10, Math.max(0.5, shopA.demandMultiplier))}
                  onChange={(e) => handleUpdateSharedInputs({ demandMultiplier: Number(e.target.value) })}
                  className="w-full accent-[#1E6B52] cursor-pointer"
                />
              </label>

              <label className="rounded-xl border border-[#E6DCC9] bg-[#FCF9F2] p-3 text-xs space-y-1.5 block">
                <div className="flex justify-between">
                  <span className="font-bold text-[#172126]">Dispatch Cutoff</span>
                  <span className="font-mono-num font-bold text-[#172126]">
                    {shopA.cutoffMin} min ({cutoffClockA})
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Dispatch cutoff minutes"
                  min={20}
                  max={150}
                  step={1}
                  value={shopA.cutoffMin}
                  onChange={(e) => handleUpdateSharedInputs({ cutoffMin: Number(e.target.value) })}
                  className="w-full accent-[#172126] cursor-pointer"
                />
              </label>

              <label className="rounded-xl border border-[#E6DCC9] bg-[#FCF9F2] p-3 text-xs space-y-1.5 block">
                <div className="flex justify-between">
                  <span className="font-bold text-[#172126]">Base Order Volume</span>
                  <span className="font-mono-num font-bold text-[#172126]">{shopA.baseOrders} base</span>
                </div>
                <input
                  type="range"
                  aria-label="Base order volume"
                  min={6}
                  max={560}
                  step={1}
                  value={Math.min(560, Math.max(6, shopA.baseOrders))}
                  onChange={(e) => handleUpdateSharedInputs({ baseOrders: Number(e.target.value) })}
                  className="w-full accent-[#172126] cursor-pointer"
                />
              </label>
            </div>

            {/* Per-station editable graph controls */}
            <div className={`grid grid-cols-1 ${viewMode === 'race' ? 'lg:grid-cols-2' : ''} gap-3`}>
              <ShopControls
                slot="A"
                label={viewMode === 'discover' ? 'Active Facility Stations' : 'Branch A Stations'}
                config={shopA}
                summary={resultA.summary}
                spoilerFree={isSpoilerFreeDiscover || racing}
                onChange={(next) => {
                  setShopA({ ...next, branchPointSec: null });
                  setShopB((b) => ({ ...b, branchPointSec: null }));
                  clearStaleComparison();
                }}
              />
              {viewMode === 'race' && (
                <ShopControls
                  slot="B"
                  label="Branch B Stations"
                  config={shopB}
                  summary={resultB.summary}
                  spoilerFree={racing}
                  onChange={(next) => {
                    setShopB({ ...next, branchPointSec: null });
                    setShopA((a) => ({ ...a, branchPointSec: null }));
                    clearStaleComparison();
                  }}
                />
              )}
            </div>

            {/* Private Browser-Only Share History */}
            {privateHistory.length > 0 && (
              <div className="pt-2 border-t border-[#E8DEC9] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5 font-bold text-[#4C5B64]">
                    <History className="w-3.5 h-3.5" />
                    <span>Your Recent Shared Links (Saved Privately on This Device Only)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      clearPrivateHistory();
                      setPrivateHistory([]);
                    }}
                    className="inline-flex items-center gap-1 text-[11px] text-[#9E2E1D] hover:underline cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Clear local list
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {privateHistory.map((item) => (
                    <a
                      key={item.id}
                      href={item.url}
                      className="text-xs px-2.5 py-1.5 rounded-lg border border-[#DDD1BC] bg-[#FCF9F2] hover:bg-[#EFE7D8] text-[#172126] font-mono-num"
                    >
                      {item.title} ({item.missedA} vs {item.missedB} late)
                    </a>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}
        <div className="flight">
          {!race && (
            <aside className="decision">
              <div className="mission-label">
                <Radio size={16} /> Shift challenge
              </div>
              <h1>
                {forecast ? (
                  <>
                    Can you save{' '}
                    <em>
                      {forecast} {pluralNoun(shopA.layout.itemNoun, forecast)}
                    </em>
                    ?
                  </>
                ) : (
                  <>
                    Can you keep <em>every order</em> on time?
                  </>
                )}
              </h1>
              <p>
                {forecast
                  ? `At this pace, ${forecast} of ${resultA.summary.totalOrders} will miss the ${cutoffClockA} truck. Pick a fix to race it against the original shift.`
                  : `All ${resultA.summary.totalOrders} clear the ${cutoffClockA} cutoff. Try a disruption to see where queues form.`}
              </p>
              <div className="choice-stack">
                {[discoverChoices.choice1, discoverChoices.choice2].map((option, i) => (
                  <button key={option.key} onClick={() => handleDiscoverIntervention(option.key)}>
                    {i ? <Printer /> : <PackagePlus />}
                    {option.label}
                    <MoveRight />
                  </button>
                ))}
              </div>
            </aside>
          )}
          {/* RACE VERDICT / REVEAL BANNER */}
          {fairRace && !racing && (
            <DispatchFinish
              completed={finished}
              a={resultA}
              b={resultB}
              economy={economy}
              replay={replayOrder}
              trace={traceParcel}
              edit={() => setAdvisor(true)}
            />
          )}
          {fairRace && racing && (
            <section className="race-intro" aria-label="Comparison Verdict">
              <div>
                <div className="signal">
                  <Timer size={15} />
                  {activeBranchPoint !== null ? 'Synchronized Branch Race' : 'Synchronized Fair Race'}
                </div>
                <p>
                  {raceCaption}Same {resultA.summary.totalOrders} arrivals.{' '}
                  {simSec < (activeBranchPoint ?? 0)
                    ? 'Both shifts still share the same history.'
                    : atFinish
                      ? 'Last call for dispatch.'
                      : snapA.powerOut
                        ? 'Power is out. Powered stations are waiting for backup.'
                        : snapA.viralActive
                          ? 'Orders are flooding in. Watch the queues grow.'
                          : snapA.snowing
                            ? 'Snow is slowing the loading bay.'
                            : 'Watch the queues and the loading bays.'}
                </p>
              </div>
              <div className="race-options">
                <span className={'race-count ' + (remaining <= 600 ? 'last-call' : '')}>
                  <Clock size={15} />
                  {formatDuration(Math.max(0, remaining))} left
                </span>
                {forkTransitioning && (
                  <button onClick={() => setForkTransitioning(false)}>Skip animation</button>
                )}
                <button
                  onClick={() => {
                    setInstant(true);
                    setForkTransitioning(false);
                  }}
                >
                  Instant analysis <ArrowRight size={14} />
                </button>
              </div>
            </section>
          )}
          {race && (!racing || !fairRace) && (
            <section
              aria-label="Comparison Verdict"
              className={`rounded-2xl border px-4 py-3.5 shadow-xs space-y-2.5 ${
                verdict.kind === 'mismatched'
                  ? 'border-[#C68122]/50 bg-[#C68122]/10'
                  : reveal?.tone === 'crimson'
                    ? 'border-[#C63F2C]/45 bg-[#C63F2C]/[0.07]'
                    : reveal?.tone === 'amber'
                      ? 'border-[#C68122]/45 bg-[#C68122]/[0.08]'
                      : 'border-[#1E6B52]/40 bg-[#1E6B52]/[0.07]'
              }`}
            >
              {verdict.kind === 'mismatched' ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#7A4B0B]">
                      <AlertTriangle className="w-4 h-4" />
                      <span>Unmatched Workloads · Fair Race Guard Active</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleMatchWorkloads('A')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#172126] text-[#FCF9F2] text-xs font-semibold hover:bg-[#27353D] cursor-pointer"
                      >
                        <Scale className="w-3 h-3" />
                        Match Shop B to Shop A
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMatchWorkloads('B')}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#C68122]/50 bg-[#FCF9F2] text-[#172126] text-xs font-semibold hover:bg-[#EFE7D8] cursor-pointer"
                      >
                        Match Shop A to Shop B
                      </button>
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm font-medium text-[#172126]">{verdict.headline}</p>
                  <div className="grid sm:grid-cols-2 gap-2 text-[11px] font-mono-num text-[#3B4952]">
                    <div className="rounded-lg bg-[#FCF9F2] border border-[#E6DCC9] px-2.5 py-1.5">
                      <strong>Branch A:</strong> {verdict.assumptionsA}
                    </div>
                    <div className="rounded-lg bg-[#FCF9F2] border border-[#E6DCC9] px-2.5 py-1.5">
                      <strong>Branch B:</strong> {verdict.assumptionsB}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                          reveal?.tone === 'crimson'
                            ? 'bg-[#C63F2C]/15 text-[#9E2E1D]'
                            : reveal?.tone === 'amber'
                              ? 'bg-[#C68122]/20 text-[#7A4B0B]'
                              : 'bg-[#1E6B52]/15 text-[#16523E]'
                        }`}
                      >
                        {reveal
                          ? reveal.eyebrow
                          : activeBranchPoint !== null
                            ? `Synchronized Branch Race · Split at ${formatSimClock(shopA.startClockMin, activeBranchPoint).slice(0, 5)}`
                            : 'Synchronized Fair Race'}
                      </span>
                      {forkTransitioning && (
                        <button
                          type="button"
                          onClick={() => setForkTransitioning(false)}
                          className="text-[11px] font-semibold underline text-[#596872] cursor-pointer"
                        >
                          Skip animation
                        </button>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm font-medium text-[#172126]">
                      {reveal ? reveal.body : verdict.headline}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {fairRace && (
                      <button
                        className="again"
                        onClick={() => {
                          setInstant(false);
                          setSimSec(Math.max(0, (activeBranchPoint ?? 0) - 90));
                          setFollowing(false);
                          setSpeed(30);
                          setIsPlaying(!reducedMotion);
                          triggerForkAnimation();
                          window.scrollTo(0, 0);
                        }}
                      >
                        <Replay size={14} /> Race again
                      </button>
                    )}
                    {reveal?.ctaLabel && reveal.ctaAction === 'race-packer-vs-printer' && (
                      <button
                        type="button"
                        onClick={handleRacePackerVsPrinter}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#172126] hover:bg-[#27353D] text-[#FCF9F2] text-xs font-bold cursor-pointer"
                      >
                        <span>{reveal.ctaLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleSwapBranches}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#D4C6AC] bg-[#FCF9F2] hover:bg-[#EFE7D8] text-[#172126] text-xs font-semibold cursor-pointer"
                      title="Swap Branch A and Branch B"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                      <span>Swap</span>
                    </button>
                    {activeBranchPoint !== null && (
                      <button
                        type="button"
                        onClick={handleResetBranch}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#D4C6AC] bg-[#FCF9F2] hover:bg-[#EFE7D8] text-[#172126] text-xs font-semibold cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset Branch</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </section>
          )}

          <div className="stage">
            {race && forkTransitioning && (
              <div className="fork-wipe" aria-hidden="true">
                <b>
                  <small>Timeline A</small>Original
                </b>
                <Split size={32} />
                <b>
                  <small>Timeline B</small>Alternate
                </b>
              </div>
            )}
            {viewMode === 'discover' ? (
              <IsometricShop
                key={shopA.layout.id}
                title={shopA.name}
                subtitle={liveSubtitle(resultA)}
                badge={
                  isSpoilerFreeDiscover
                    ? `${snapA.loadedOnTimeCount}/${resultA.summary.totalOrders} Dispatched · ${cutoffClockA} Cutoff`
                    : undefined
                }
                badgeTone="slate"
                result={resultA}
                snapshot={snapA}
                selectedGiftId={selectedGiftId}
                onSelectGift={traceParcel}
                hero
                spoilerFree={isSpoilerFreeDiscover}
                reducedMotion={reducedMotion}
                branchPointSec={null}
              />
            ) : (
              <div className="twins">
                <div className={forkTransitioning ? 'fork-split-left' : ''}>
                  <IsometricShop
                    hideOutcome={racing}
                    key={shopA.layout.id}
                    title={shopA.name}
                    subtitle={liveSubtitle(resultA)}
                    badge={racing ? undefined : verdict.shopABadge.text}
                    badgeTone={verdict.shopABadge.tone}
                    result={resultA}
                    snapshot={snapA}
                    selectedGiftId={selectedGiftId}
                    following={following}
                    onSelectGift={traceParcel}
                    reducedMotion={reducedMotion}
                    branchPointSec={activeBranchPoint}
                  />
                </div>
                <div className={forkTransitioning ? 'fork-split-right' : ''}>
                  <IsometricShop
                    hideOutcome={racing}
                    key={shopB.layout.id}
                    title={shopB.name}
                    subtitle={liveSubtitle(resultB)}
                    badge={racing ? undefined : verdict.shopBBadge.text}
                    badgeTone={verdict.shopBBadge.tone}
                    result={resultB}
                    snapshot={snapB}
                    selectedGiftId={selectedGiftId}
                    following={following}
                    onSelectGift={traceParcel}
                    reducedMotion={reducedMotion}
                    branchPointSec={activeBranchPoint}
                  />
                </div>
              </div>
            )}
          </div>
          {race && verdict.kind === 'fair' && (
            <LiveRace
              following={following}
              follow={follow}
              a={snapA}
              b={snapB}
              total={resultA.summary.totalOrders}
              split={activeBranchPoint}
              onTrace={racing ? undefined : () => traceParcel(featured)}
              onCutoff={seeFinish}
            />
          )}
          {/* TIMELINE TRANSPORT + REWIND + FREEZE & BRANCH */}
          <section aria-label="Simulation Timeline and Branch Controls" className="transport">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (simSec >= maxTimelineSec) setSimSec(0);
                    setIsPlaying((p) => !p);
                  }}
                  aria-label={isPlaying ? 'Pause simulation' : 'Play simulation'}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#172126] hover:bg-[#27353D] text-[#FCF9F2] text-xs font-bold cursor-pointer"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{isPlaying ? 'Pause' : 'Play'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setSimSec((cur) => Math.max(0, cur - 180));
                  }}
                  aria-label="Rewind 3 minutes"
                  title="Rewind 3 minutes"
                  className="p-1.5 rounded-xl border border-[#D4C6AC] bg-[#F5EFE3] hover:bg-[#EAE0CE] text-[#172126] cursor-pointer"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setSimSec((cur) => Math.min(maxTimelineSec, cur + 180));
                  }}
                  aria-label="Forward 3 minutes"
                  title="Forward 3 minutes"
                  className="p-1.5 rounded-xl border border-[#D4C6AC] bg-[#F5EFE3] hover:bg-[#EAE0CE] text-[#172126] cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSimSec(0);
                    setIsPlaying(!reducedMotion);
                  }}
                  aria-label="Restart shift"
                  title="Restart shift"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#D4C6AC] bg-[#F5EFE3] hover:bg-[#EAE0CE] text-[#172126] text-xs font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Rewind</span>
                </button>

                <div className="inline-flex items-center gap-0.5 rounded-xl border border-[#D4C6AC] bg-[#F5EFE3] p-0.5 ml-1">
                  <FastForward className="w-3 h-3 text-[#596872] ml-1.5 mr-0.5" />
                  {SPEEDS.map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setSpeed(sp)}
                      aria-pressed={speed === sp}
                      className={`px-2 py-1 rounded-lg font-mono-num text-[11px] font-bold transition cursor-pointer ${
                        speed === sp ? 'bg-[#172126] text-[#FCF9F2]' : 'text-[#4C5B64] hover:text-[#172126]'
                      }`}
                    >
                      {sp}×
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 font-mono-num text-xs bg-[#F5EFE3] border border-[#DDD1BC] px-2.5 py-1.5 rounded-xl">
                  <Clock className="w-3.5 h-3.5 text-[#1E6B52]" />
                  <strong className="text-[#172126]">{formatSimClock(shopA.startClockMin, simSec)}</strong>
                  <span className="text-[#596872]">/ Cutoff {cutoffClockA}</span>
                  {activeBranchPoint !== null && (
                    <span className="ml-1 px-1.5 py-0.5 rounded bg-[#C63F2C]/15 text-[#9E2E1D] text-[10px] font-bold">
                      ⑂ {formatSimClock(shopA.startClockMin, activeBranchPoint).slice(0, 5)}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  aria-label="Freeze & Branch Here"
                  onClick={openFreezeAndBranch}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#C63F2C] hover:bg-[#A53221] text-[#FCF9F2] text-xs font-bold shadow-xs transition cursor-pointer"
                >
                  <GitFork className="w-3.5 h-3.5" />
                  <span>Freeze &amp; Branch Here</span>
                </button>
              </div>
            </div>

            {/* Interactive Scrubber with Disaster Windows & Branch Marker */}
            <div className="relative pt-1 pb-1">
              <div className="relative h-2 rounded-full bg-[#E8DEC9] overflow-hidden pointer-events-none mb-1.5">
                {/* Disaster incident spans */}
                {shopA.incidents.map((inc) => {
                  const leftPct = Math.min(100, ((inc.startMin * 60) / maxTimelineSec) * 100);
                  const widthPct = Math.max(
                    1.5,
                    Math.min(100 - leftPct, ((inc.durationMin * 60) / maxTimelineSec) * 100)
                  );
                  return (
                    <div
                      key={inc.id}
                      style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      className="absolute top-0 bottom-0 bg-[#C63F2C]/55"
                      title={inc.label}
                    />
                  );
                })}
                {/* Effective cutoff line */}
                <div
                  style={{ left: `${Math.min(99, (effectiveCutoffA / maxTimelineSec) * 100)}%` }}
                  className="absolute top-0 bottom-0 w-0.5 bg-[#172126]"
                />
                {/* Branch split pin */}
                {activeBranchPoint !== null && (
                  <div
                    style={{ left: `${Math.min(99, (activeBranchPoint / maxTimelineSec) * 100)}%` }}
                    className="absolute top-0 bottom-0 w-1 bg-[#1E6B52]"
                  />
                )}
              </div>

              <input
                type="range"
                aria-label="Simulation timeline scrubber"
                min={0}
                max={Math.round(maxTimelineSec)}
                step={15}
                value={Math.round(simSec)}
                onChange={(e) => {
                  setIsPlaying(false);
                  setSimSec(Number(e.target.value));
                }}
                className="w-full accent-[#172126] cursor-pointer"
              />
              <div className="ticks">
                <span>Start {startClockA}</span>
                <span className="hidden sm:inline">Space · Play / pause　 ← → · 1 min　 B · Branch</span>
                <button
                  onClick={() => {
                    setSimSec(effectiveCutoffA);
                    setIsPlaying(false);
                  }}
                >
                  Jump to cutoff {cutoffClockA} ↗
                </button>
              </div>
            </div>
          </section>

          {/* DISASTER ENGINE DECK */}
          <DisasterDeck
            incidents={shopA.incidents}
            impacts={resultA.summary.incidentImpacts}
            startClockMin={shopA.startClockMin}
            currentSimMin={triggerMin}
            duration={eventDuration}
            spoilerFree={isSpoilerFreeDiscover || racing}
            onInject={handleInjectDisaster}
            onRemove={handleRemoveDisaster}
            onClearAll={handleClearDisasters}
          />
        </div>
        {/* LIVE COMPARISON METRICS & PARCEL TRACE (Race Mode) */}
        {race && !racing && (
          <>
            <section aria-label="Branch Delta Summary" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-2xl border border-[#DDD1BC] bg-[#FCF9F2] p-3.5 shadow-xs">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#596872]">
                  On-Time Delivery
                </div>
                <div className="mt-1 font-mono-num text-lg font-bold text-[#172126]">
                  {resultA.summary.shippedOnTime}/{resultA.summary.totalOrders}{' '}
                  <span className="text-[#596872] text-xs font-normal">vs</span>{' '}
                  <span className="text-[#1E6B52]">
                    {resultB.summary.shippedOnTime}/{resultB.summary.totalOrders}
                  </span>
                </div>
                <div className="text-[11px] text-[#596872] mt-0.5">
                  {verdict.kind === 'fair'
                    ? verdict.missedDelta > 0
                      ? `Branch B rescues +${verdict.missedDelta} ${pluralNoun(shopA.layout.itemNoun, verdict.missedDelta)}`
                      : verdict.missedDelta < 0
                        ? `Branch A leads by +${Math.abs(verdict.missedDelta)}`
                        : 'Tied on cutoff deliveries'
                    : 'Unmatched arrival loads'}
                </div>
              </div>

              <div className="rounded-2xl border border-[#DDD1BC] bg-[#FCF9F2] p-3.5 shadow-xs">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#596872]">
                  Average Wait Time
                </div>
                <div className="mt-1 font-mono-num text-lg font-bold text-[#172126]">
                  {formatDuration(resultA.summary.avgTotalWaitSec)}{' '}
                  <span className="text-[#596872] text-xs font-normal">vs</span>{' '}
                  <span className="text-[#1E6B52]">{formatDuration(resultB.summary.avgTotalWaitSec)}</span>
                </div>
                <div className="text-[11px] text-[#596872] mt-0.5">
                  Peak wait {formatDuration(resultA.summary.maxTotalWaitSec)} vs{' '}
                  {formatDuration(resultB.summary.maxTotalWaitSec)}
                </div>
              </div>

              <div className="rounded-2xl border border-[#DDD1BC] bg-[#FCF9F2] p-3.5 shadow-xs">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#596872]">
                  Throughput / Hour
                </div>
                <div className="mt-1 font-mono-num text-lg font-bold text-[#172126]">
                  {Math.round(
                    resultA.summary.shippedOnTime / Math.max(0.25, resultA.summary.effectiveCutoffSec / 3600)
                  )}{' '}
                  <span className="text-[#596872] text-xs font-normal">vs</span>{' '}
                  <span className="text-[#1E6B52]">
                    {Math.round(
                      resultB.summary.shippedOnTime /
                        Math.max(0.25, resultB.summary.effectiveCutoffSec / 3600)
                    )}
                  </span>
                </div>
                <div className="text-[11px] text-[#596872] mt-0.5">
                  Clearance{' '}
                  {formatSimClock(shopA.startClockMin, resultA.summary.lastParcelLoadedSec).slice(0, 5)} vs{' '}
                  {formatSimClock(shopB.startClockMin, resultB.summary.lastParcelLoadedSec).slice(0, 5)}
                </div>
              </div>

              <div className="rounded-2xl border border-[#DDD1BC] bg-[#FCF9F2] p-3.5 shadow-xs">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#596872]">
                  Active Bottleneck
                </div>
                <div className="mt-1 text-sm font-bold text-[#172126] truncate">
                  A: {resultA.summary.perStation[resultA.summary.bottleneckStation]?.label}
                </div>
                <div className="text-xs font-semibold text-[#1E6B52] truncate mt-0.5">
                  B: {resultB.summary.perStation[resultB.summary.bottleneckStation]?.label}
                </div>
              </div>
            </section>

            {selectedGiftId && (
              <GiftTracePanel
                resultA={resultA}
                resultB={resultB}
                verdict={verdict}
                selectedGiftId={selectedGiftId}
                onSelectGift={traceParcel}
                onJumpToArrival={(sec) => {
                  setIsPlaying(false);
                  setSimSec(sec);
                  document.querySelector('.stage')?.scrollIntoView({ block: 'center' });
                }}
                onMatchWorkloads={() => handleMatchWorkloads('A')}
              />
            )}
          </>
        )}
      </main>

      <Suspense
        fallback={
          <div className="opening-panel" role="status">
            Opening controls…
          </div>
        }
      >
        {advisor && (
          <OperationsAdvisor
            base={shopA}
            atSec={
              finished || instant
                ? (activeBranchPoint ?? 0)
                : Math.floor(Math.min(simSec, Math.max(0, resultA.summary.effectiveCutoffSec - 60)))
            }
            economy={economy}
            onEconomy={(v) => {
              setEconomy(v);
              setPermalinkUrl(null);
            }}
            onClose={() => setAdvisor(false)}
            onRun={(a, b) => {
              if (!canRun(a) || !canRun(b)) {
                setAdvisor(false);
                return;
              }
              setAdvisor(false);
              setInstant(false);
              setFollowing(false);
              setDiscoverChoice(null);
              setDrill(false);
              setLoadBanner(null);
              setPermalinkUrl(null);
              setCustomizeOpen(false);
              setShopA(a);
              setShopB(b);
              setSelectedGiftId(null);
              setViewMode('race');
              setSpeed(30);
              setSimSec(Math.max(0, (b.branchPointSec ?? 0) - 120));
              triggerForkAnimation();
              setIsPlaying(!reducedMotion);
              window.scrollTo(0, 0);
            }}
          />
        )}
        {/* Modals */}
        {aiModalOpen && (
          <AiScenarioModal
            open={aiModalOpen}
            baseConfig={shopA}
            onClose={() => setAiModalOpen(false)}
            onApply={handleApplyAiConfig}
          />
        )}
        {editingFloor && (
          <FloorPlanner
            layout={shopA.layout}
            close={() => setEditingFloor(false)}
            apply={(layout) => {
              const c = cloneConfig(shopA);
              c.layout = layout;
              c.name = layout.name;
              c.incidents = [];
              c.interventions = [];
              c.branchPointSec = null;
              setEditingFloor(false);
              setShopA(c);
              setShopB(getDiscoverChoicesForLayout(c).choice2.apply(c));
              setTarget('');
              setCustomizeOpen(false);
              setViewMode('discover');
              setSimSec(600);
              setIsPlaying(!reducedMotion);
              setPermalinkUrl(null);
              setLoadBanner(null);
              setDiscoverChoice(null);
            }}
          />
        )}
      </Suspense>
      <BranchModal
        source={source === shopB ? 'B' : 'A'}
        canChooseSource={viewMode === 'race' && verdict.kind === 'fair'}
        onSource={(v) => {
          setBranchSource(v);
          setBranchTarget('');
        }}
        stations={source.layout.stations}
        target={branchTarget || (source === shopB ? resultB : resultA).summary.bottleneckStation}
        setTarget={setBranchTarget}
        drill={drill}
        open={branchModalOpen}
        startClockMin={shopA.startClockMin}
        forkSec={branchForkSec}
        remedies={branchRemedies}
        onPickRemedy={handlePickBranchRemedy}
        onClose={() => {
          setBranchModalOpen(false);
        }}
      />

      {reportModalOpen && (
        <Suspense fallback={<span role="status">Preparing report…</span>}>
          <ReportModal
            economy={economy}
            open={reportModalOpen}
            resultA={resultA}
            resultB={resultB}
            selectedGiftId={selectedGiftId}
            permalinkUrl={permalinkUrl}
            onClose={() => setReportModalOpen(false)}
          />
        </Suspense>
      )}

      <ShareModal
        key={String(shareModalOpen)}
        open={shareModalOpen}
        verdict={verdict}
        saving={savingShare}
        shareError={shareError}
        createdUrl={permalinkUrl}
        storageMode={storageMode}
        onConfirmShare={handleConfirmShare}
        onClose={() => setShareModalOpen(false)}
      />
    </div>
  );
}

export default App;
