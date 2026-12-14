import { calculateEconomics, DEFAULT_ECONOMY, money, type Economy } from './economics';
import { evaluateComparison } from './comparison';
import { formatDuration, formatSimClock } from './engine';
import type { SimulationResult } from './types';

export interface DecisionReportParams {
  economy?: Economy;
  resultA: SimulationResult;
  resultB: SimulationResult;
  selectedGiftId: string | null;
  permalinkUrl?: string | null;
}

export function buildDecisionReportMarkdown(params: DecisionReportParams): string {
  const { resultA, resultB, selectedGiftId, permalinkUrl } = params;
  const sA = resultA.summary;
  const sB = resultB.summary;
  const verdict = evaluateComparison(resultA, resultB);

  const lines: string[] = [
    `# DOMINO V5 Operations Flight-Simulator Report`,
    ``,
    `All throughput, wait, and recovery metrics below are computed directly by the discrete-event graph engine from your editable layout, incidents, and branch interventions.`,
    ``,
  ];

  if (verdict.kind === 'fair') {
    const lateDelta = verdict.missedDelta;
    const waitDelta = verdict.waitDeltaSec;
    lines.push(
      `## Executive Summary (Matched Arrivals)`,
      `- **Facility Workflow:** ${resultA.config.layout.name} (${resultA.config.layout.stations.length} stations, ${resultA.config.layout.edges.filter((e) => !e.isBackupRoute).length} primary routes)`,
      `- **Comparison Status:** Fair head-to-head comparison (identical ${verdict.totalOrders} arrivals, seed \`${verdict.seed}\`, base cutoff **${verdict.cutoffClock}**${
        verdict.branchPointSec !== null
          ? `, branched at **${formatSimClock(resultA.config.startClockMin, verdict.branchPointSec).slice(0, 5)}**`
          : ''
      })`,
      `- **Verdict:** ${verdict.recommendation}`,
      `- **Branch A (${resultA.config.name}):** ${sA.shippedOnTime}/${sA.totalOrders} on time (${sA.onTimeRate}%), **${sA.missedCutoff} missed cutoff**, avg wait ${formatDuration(sA.avgTotalWaitSec)}, bottleneck: ${sA.perStation[sA.bottleneckStation].label}`,
      `- **Branch B (${resultB.config.name}):** ${sB.shippedOnTime}/${sB.totalOrders} on time (${sB.onTimeRate}%), **${sB.missedCutoff} missed cutoff**, avg wait ${formatDuration(sB.avgTotalWaitSec)}, bottleneck: ${sB.perStation[sB.bottleneckStation].label}`,
      `- **Measured Difference (B vs A):** ${
        lateDelta > 0
          ? `${lateDelta} fewer late parcels`
          : lateDelta < 0
            ? `${Math.abs(lateDelta)} more late parcels`
            : '0 difference in late parcels (tied on cutoff)'
      }; avg wait ${
        waitDelta > 0
          ? `reduced by ${formatDuration(waitDelta)}`
          : waitDelta < 0
            ? `increased by ${formatDuration(Math.abs(waitDelta))}`
            : 'unchanged'
      }.`
    );
  } else {
    lines.push(
      `## Executive Summary (Unmatched Workloads)`,
      `- **Comparison Status:** Different workloads (${verdict.reasonLabels.join(', ')})`,
      `- **Verdict:** ${verdict.recommendation}`,
      `- **Branch A Assumptions:** ${verdict.assumptionsA}`,
      `- **Branch A Results (${resultA.config.name}):** ${sA.shippedOnTime}/${sA.totalOrders} on time (${sA.onTimeRate}%), **${sA.missedCutoff} missed cutoff**, avg wait ${formatDuration(sA.avgTotalWaitSec)}, bottleneck: ${sA.perStation[sA.bottleneckStation].label}`,
      `- **Branch B Assumptions:** ${verdict.assumptionsB}`,
      `- **Branch B Results (${resultB.config.name}):** ${sB.shippedOnTime}/${sB.totalOrders} on time (${sB.onTimeRate}%), **${sB.missedCutoff} missed cutoff**, avg wait ${formatDuration(sB.avgTotalWaitSec)}, bottleneck: ${sB.perStation[sB.bottleneckStation].label}`,
      `- **Fairness Guardrail:** Because the two branches simulated different workloads, no winner, rescued count, or causal improvement is claimed.`
    );
  }

  const e = params.economy ?? DEFAULT_ECONOMY;
  const x = calculateEconomics(resultA, e),
    y = calculateEconomics(resultB, e);
  const fmt = (value: number) => money(value, e.currency);
  lines.push(
    '',
    '## Estimated shift economics (' + e.currency + ')',
    '',
    'On-time orders earn ' +
      fmt(e.revenuePerOrder) +
      ' each. A late order earns nothing and costs ' +
      fmt(e.latePenalty) +
      ' in penalties. Lost sales are shown separately and are not deducted twice.',
    'Hourly rates are ' +
      fmt(e.hourlyWage) +
      ' per worker, ' +
      fmt(e.equipmentPerHour) +
      ' per unit and ' +
      fmt(e.overtimePerHour) +
      ' per overtime worker. The model includes backlog clearance.',
    '',
    '| Measure | A | B |',
    '|---|---:|---:|'
  );
  for (const [label, key] of [
    ['Revenue', 'revenue'],
    ['Regular wages', 'labor'],
    ['Equipment', 'equipment'],
    ['Overtime', 'overtime'],
    ['Late penalties', 'penalties'],
    ['Lost sales', 'lostSales'],
    ['Total costs', 'costs'],
    ['Estimated profit', 'profit'],
  ] as const) {
    lines.push('| ' + label + ' | ' + fmt(x[key]) + ' | ' + fmt(y[key]) + ' |');
  }
  for (const [slot, config] of [
    ['A', resultA.config],
    ['B', resultB.config],
  ] as const) {
    if (!config.interventions.length) continue;
    lines.push(``, `## Branch ${slot} Interventions`);
    for (const iv of config.interventions) {
      lines.push(`- **${formatSimClock(config.startClockMin, iv.effectiveSec)}:** ${iv.label}`);
    }
  }

  if (sA.incidentImpacts.length > 0) {
    lines.push(
      ``,
      `## Disaster & Incident Impact Audit`,
      `| Incident | Window | Affected Orders | Extra Viral | Peak Queue | Branch A Recovery | Branch B Recovery |`,
      `| --- | --- | --- | --- | --- | --- | --- |`
    );
    for (const impA of sA.incidentImpacts) {
      const impB = sB.incidentImpacts.find((x) => x.incidentId === impA.incidentId);
      const win = `${formatSimClock(resultA.config.startClockMin, impA.startSec).slice(0, 5)}–${formatSimClock(resultA.config.startClockMin, impA.endSec).slice(0, 5)}`;
      const recA =
        impA.recoveredAtSec !== null
          ? formatSimClock(resultA.config.startClockMin, impA.recoveredAtSec).slice(0, 5)
          : 'Unrecovered';
      const recB =
        impB && impB.recoveredAtSec !== null
          ? formatSimClock(resultB.config.startClockMin, impB.recoveredAtSec).slice(0, 5)
          : impB
            ? 'Unrecovered'
            : 'N/A';
      lines.push(
        `| ${impA.label} | ${win} | ${impA.affectedOrderCount} | +${impA.extraViralOrders} | Q=${impA.peakQueueDuring} | ${recA} | ${recB} |`
      );
    }
  }

  if (permalinkUrl) {
    lines.push(``, `- **Shared Comparison Link:** ${permalinkUrl}`);
  }

  lines.push(
    ``,
    `## Per-Station Capacity & Bottleneck Audit`,
    `| Station | Branch A Staff / Units (Cap) | Branch A Peak Q / Avg Wait | Branch B Staff / Units (Cap) | Branch B Peak Q / Avg Wait |`,
    `| --- | --- | --- | --- | --- |`
  );

  for (const st of resultA.config.layout.stations) {
    const a = sA.perStation[st.id];
    const b = sB.perStation[st.id];
    const capFlagA = a.hardwareCapped ? ' [CAPPED]' : '';
    const bText = b
      ? `${b.workers} staff / ${b.equipmentUnits} ${b.equipmentLabel} (${b.effectiveCapacityPerMin}/m)${b.hardwareCapped ? ' [CAPPED]' : ''}`
      : 'Different layout';
    const bStats = b ? `Q=${b.peakQueue} · ${formatDuration(b.avgWaitSec)}` : 'N/A';
    lines.push(
      `| ${a.label} | ${a.workers} staff / ${a.equipmentUnits} ${a.equipmentLabel} (${a.effectiveCapacityPerMin}/m)${capFlagA} | Q=${a.peakQueue} · ${formatDuration(a.avgWaitSec)} | ${bText} | ${bStats} |`
    );
  }

  const traceA = selectedGiftId
    ? resultA.parcels.find((p) => p.order.id === selectedGiftId)
    : (resultA.parcels.find((p) => p.missedCutoff) ?? resultA.parcels[0]);
  const traceB =
    verdict.kind === 'fair' && traceA
      ? resultB.parcels.find((p) => p.order.id === traceA.order.id)
      : undefined;

  if (verdict.kind === 'fair' && traceA && traceB) {
    lines.push(
      ``,
      `## Parcel Path & Wait Trace: ${traceA.order.id} (${traceA.order.itemName})`,
      `Arrived identically at **${formatSimClock(resultA.config.startClockMin, traceA.order.arrivalSec)}** in both branches.`,
      `Path A: \`${traceA.path.join(' -> ')}\` · Path B: \`${traceB.path.join(' -> ')}\``,
      ``,
      `| Station | Branch A Queue Wait | Branch A Service | Branch B Queue Wait | Branch B Service |`,
      `| --- | --- | --- | --- | --- |`
    );
    const allStations = Array.from(new Set([...traceA.path, ...traceB.path]));
    for (const id of allStations) {
      const vA = traceA.visits[id];
      const vB = traceB.visits[id];
      const lbl = sA.perStation[id]?.label ?? id;
      lines.push(
        `| ${lbl} | ${vA ? formatDuration(vA.waitSec) : 'Bypassed'} | ${vA ? formatDuration(vA.serviceSec) : '—'} | ${vB ? formatDuration(vB.waitSec) : 'Bypassed'} | ${vB ? formatDuration(vB.serviceSec) : '—'} |`
      );
    }
    lines.push(
      ``,
      `- **Branch A Outcome:** Loaded at ${formatSimClock(resultA.config.startClockMin, traceA.loadedOnTruckSec)} (${traceA.missedCutoff ? `MISSED CUTOFF by ${formatDuration(traceA.latenessSec)}` : 'ON TIME'})`,
      `- **Branch B Outcome:** Loaded at ${formatSimClock(resultB.config.startClockMin, traceB.loadedOnTruckSec)} (${traceB.missedCutoff ? `MISSED CUTOFF by ${formatDuration(traceB.latenessSec)}` : 'ON TIME'})`
    );
  } else if (traceA) {
    lines.push(
      ``,
      `## Parcel Trace (Branch A Only — Unmatched Workloads): ${traceA.order.id}`,
      `Direct side-by-side parcel delta is omitted because the two branches ran different workloads.`,
      `- **Branch A Outcome:** Arrived ${formatSimClock(resultA.config.startClockMin, traceA.order.arrivalSec)}, loaded ${formatSimClock(resultA.config.startClockMin, traceA.loadedOnTruckSec)}, total wait ${formatDuration(traceA.totalWaitSec)} (${traceA.missedCutoff ? `MISSED CUTOFF by ${formatDuration(traceA.latenessSec)}` : 'ON TIME'}).`
    );
  }

  return lines.join('\n');
}

export function buildDecisionReportJson(params: DecisionReportParams): string {
  const { resultA, resultB, selectedGiftId, permalinkUrl } = params;
  const verdict = evaluateComparison(resultA, resultB);

  const traceA = selectedGiftId ? (resultA.parcels.find((p) => p.order.id === selectedGiftId) ?? null) : null;
  const traceB =
    verdict.kind === 'fair' && traceA
      ? (resultB.parcels.find((p) => p.order.id === traceA.order.id) ?? null)
      : null;

  return JSON.stringify(
    {
      generator: 'DOMINO V5 Operations Flight Simulator',
      comparisonStatus: verdict.kind,
      economics: {
        assumptions: params.economy ?? DEFAULT_ECONOMY,
        shopA: calculateEconomics(resultA, params.economy ?? DEFAULT_ECONOMY),
        shopB: calculateEconomics(resultB, params.economy ?? DEFAULT_ECONOMY),
      },
      branchPointSec: resultB.config.branchPointSec ?? null,
      verdict,
      permalinkUrl: permalinkUrl ?? null,
      shopA: { config: resultA.config, summary: resultA.summary },
      shopB: { config: resultB.config, summary: resultB.summary },
      tracedGift:
        verdict.kind === 'fair' && traceA && traceB
          ? { id: traceA.order.id, matched: true, shopA: traceA, shopB: traceB }
          : traceA
            ? { id: traceA.order.id, matched: false, shopA: traceA, shopB: null }
            : null,
    },
    null,
    2
  );
}
