import { useDevice } from '../lib/device';
import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, X, CheckCircle2, AlertCircle, Shield, ArrowRight } from 'lucide-react';
import { parseScenarioWithAi } from '../lib/api';
import type { ScenarioConfig } from '../domain/types';
import { projectedOrderCount } from '../domain/engine';
import { cloneConfig } from '../domain/presets';

interface AiScenarioModalProps {
  open: boolean;
  baseConfig: ScenarioConfig;
  onClose: () => void;
  onApply: (config: ScenarioConfig, target: 'A' | 'B' | 'both') => void;
}

const prompts = [
  ['Laundry', 'Laundry: Receive > Wash > Sort > Dispatch, 47 orders'],
  ['Pizza shop', 'Pizza shop with three chefs, two ovens, six delivery riders and 150 daily orders.'],
  ['Flower shop', 'Flower shop with 80 orders, two florists and a van.'],
  ['Bike repair', 'Bicycle repair with 3 mechanics, 2 benches and 60 orders.'],
  [
    'Online store',
    'I run an ecommerce business with five employees, two packing stations and one delivery vehicle. We receive 200 orders daily. What happens if demand triples?',
  ],
  ['Split route', 'Custom studio: Receive > Print | Engrave > Inspect > Dispatch, 75 orders'],
  ['Bakery', 'Artisan bakery with 120 orders, 1 deck oven, 55 min cutoff, snowstorm'],
  ['Repair lab', 'Electronics repair lab with 90 returns, 1 solder station, power outage'],
  ['Coffee roastery', 'Small-batch coffee roastery with 80 orders and 10x viral surge'],
  ['Small batch', '40 orders, 1 printer'],
];

const fields = [
  ['workers', 'Staff', 1, 12],
  ['equipmentUnits', 'Units', 1, 12],
  ['serviceTimeSec', 'Sec / job', 6, 240],
] as const;

const modes = {
  'on-device': 'On-device AI · Apple Intelligence',
  'netlify-ai-gateway': 'Netlify AI Gateway',
  'custom-provider-api': 'Custom AI Endpoint',
  'local-layout-builder': 'Local Layout Builder (Offline)',
};
const pill =
  'rounded-lg border border-slate-200 bg-white hover:bg-sky-50 text-xs font-semibold px-3 py-2 cursor-pointer';

export function AiScenarioModal(props: AiScenarioModalProps) {
  return props.open ? <Builder {...props} /> : null;
}

function Builder({ baseConfig, onClose, onApply }: AiScenarioModalProps) {
  const device = useDevice();
  const [prompt, setPrompt] = useState(prompts[0][1]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof parseScenarioWithAi>> | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const previewPanel = useRef<HTMLElement>(null);
  const [catalog, setCatalog] = useState('');
  const products = catalog
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
  const invalidProducts = products.length > 30 || products.some((name) => name.length > 64);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  function editPrompt(text: string) {
    setPrompt(text);
    setPreview(null);
    setError('');
  }
  function editStation(id: string, key: (typeof fields)[number][0], value: number) {
    if (!preview) return;
    const config = cloneConfig(preview.config);
    const station = config.layout.stations.find((s) => s.id === id);
    if (!station) return;
    station[key] = value;
    setPreview({ ...preview, config });
  }
  async function parse(e: React.SyntheticEvent, generate = false) {
    e.preventDefault();
    setLoading(true);
    setError('');
    setPreview(null);
    try {
      const result: Awaited<ReturnType<typeof parseScenarioWithAi>> = generate
        ? await fetch('/api/device', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt, task: 'workflow' }),
          }).then(async (r) => {
            const v = await r.json();
            if (!r.ok) throw new Error(v.error);
            return v;
          })
        : await parseScenarioWithAi(prompt, baseConfig);
      setCatalog(result.config.layout.catalog?.join(', ') ?? '');
      setPreview(result);
      requestAnimationFrame(() => previewPanel.current?.scrollIntoView({ block: 'nearest' }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build workflow');
    } finally {
      setLoading(false);
    }
  }
  const config = preview?.config;
  function launch(target: 'A' | 'B' | 'both') {
    if (!config) return;
    const next = cloneConfig(config);
    if (invalidProducts || !next.layout.name.trim()) return;
    next.layout.name = next.layout.name.trim();
    next.layout.catalog = products.length ? products : undefined;
    onApply(next, target);
    onClose();
  }

  return (
    <dialog
      ref={dialog}
      aria-label="Describe Your Operation"
      onCancel={onClose}
      onKeyDown={(event) => event.stopPropagation()}
      className="m-auto w-[min(684px,94vw)] max-h-[92dvh] overflow-y-auto rounded-2xl shadow-2xl bg-white text-[#102642] backdrop:bg-[#102642]/60 backdrop:backdrop-blur-xs"
    >
      <header className="flex items-center gap-2 bg-[#102642] text-white px-5 py-4">
        <Sparkles className="size-5 text-orange-300" />
        <h3 className="font-bold text-lg grow">Design a workflow</h3>
        <button
          type="button"
          aria-label="Close AI Scenario modal"
          onClick={onClose}
          className="p-1 cursor-pointer"
        >
          <X className="size-5" />
        </button>
      </header>
      <form onSubmit={parse} className="p-4 sm:p-5 space-y-3">
        <p className="text-sm">
          Describe your team and order volume, or use <b>&gt;</b> between steps and <b>|</b> for parallel
          lanes. Choose a starting point.
        </p>
        <div className="flex flex-wrap gap-1.5">
          {prompts.map(([name, text]) => (
            <button
              type="button"
              key={name}
              disabled={loading}
              aria-pressed={text === prompt}
              onClick={() => editPrompt(text)}
              className={
                pill + ' aria-pressed:bg-teal-50 aria-pressed:text-teal-800 aria-pressed:border-teal-500'
              }
            >
              {name}
            </button>
          ))}
        </div>
        {device && (
          <div className="device-call">
            <div>
              <b>Design with Apple Intelligence</b>
              <p>
                Generate a proposed route on this Mac. For exact templates and arrow routes use Build Scenario
                Settings.
              </p>
            </div>
            <button
              disabled={loading || prompt.trim().length < 3}
              type="button"
              onClick={(e) => parse(e, true)}
            >
              <Sparkles size={15} /> Generate on Mac
            </button>
          </div>
        )}
        <textarea
          value={prompt}
          disabled={loading}
          onChange={(e) => editPrompt(e.target.value)}
          maxLength={600}
          rows={prompt.length > 80 ? 4 : 2}
          aria-label="Workflow description"
          placeholder="Receive > Wash > Sort > Dispatch, 47 orders"
          className="block w-full bg-slate-50 rounded-lg border border-slate-300 p-3 text-sm focus:ring-2 focus:ring-teal-500"
        />
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex gap-1.5 text-[11px] text-slate-600 flex-1 min-w-45">
            <Shield className="size-4 shrink-0 text-teal-700" />
            <p>
              {location.hostname === '127.0.0.1' || location.hostname === 'localhost'
                ? 'Local mode. Prompts stay on this computer.'
                : 'Cloud AI can receive your prompt and workflow. Arrow routes use local rules.'}{' '}
              Shared links include station names and products. Avoid private details.
            </p>
          </div>
          <button
            type="submit"
            disabled={loading || prompt.trim().length < 3}
            className="px-4 py-2.5 rounded-lg font-semibold text-xs bg-[#102642] text-white hover:bg-slate-700 disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'Building workflow…' : 'Build Scenario Settings'}
          </button>
        </div>
        {error && (
          <p role="alert" className="flex items-center gap-2 text-sm text-red-800">
            <AlertCircle className="size-4" />
            {error}
          </p>
        )}
      </form>
      {config && preview && (
        <section ref={previewPanel} className="border-t border-slate-200 bg-slate-50 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
            <span className="font-bold text-teal-700 inline-flex items-center gap-1">
              <CheckCircle2 className="size-4" /> Workflow Ready to Simulate
            </span>
            <span>{modes[preview.mode]}</span>
          </div>
          <input
            aria-label="Facility name"
            value={config.layout.name}
            maxLength={48}
            className="block w-full font-bold text-lg border-b border-slate-300 bg-transparent pb-1"
            onChange={(event) => {
              const next = cloneConfig(config);
              next.layout.name = event.target.value;
              setPreview({ ...preview, config: next });
            }}
          />
          <div className="flex flex-wrap gap-x-4 gap-y-1 bg-sky-50 rounded-lg border border-sky-100 px-3 py-2 text-xs text-sky-950 tabular-nums">
            <strong>
              {config.baseOrders} base orders
              {config.demandMultiplier !== 1 &&
                ` × ${config.demandMultiplier} = ${Math.round(config.baseOrders * config.demandMultiplier)}`}
            </strong>
            <span>{config.layout.stations.reduce((sum, station) => sum + station.workers, 0)} staff</span>
            <span>{config.cutoffMin} min cutoff</span>
            {config.incidents.some((i) => i.kind === 'viral_surge') && (
              <strong>{projectedOrderCount(config)} orders with spikes</strong>
            )}
          </div>
          {preview.notice && <p className="text-xs text-slate-600">{preview.notice}</p>}
          {preview.extractedNotes
            .filter((n) => n.startsWith('No matching'))
            .map((note) => (
              <p role="status" key={note} className="text-xs font-semibold text-orange-800">
                {note}
              </p>
            ))}
          <p className="text-xs text-slate-600">
            Orders arrive over {config.arrivalWindowMin} minutes. Daily volume is compressed into one shift.
            Each vehicle counts as a loading lane. Unspecified staffing, units and timings are editable
            estimates.
          </p>
          {config.incidents.length > 0 && (
            <p className="text-xs text-orange-800">{config.incidents.map((i) => i.label).join(' · ')}</p>
          )}
          <div className="grid grid-cols-[minmax(0,1fr)_3.2rem_3.2rem_3.6rem] items-center gap-x-1.5 gap-y-1.5 text-xs sm:gap-x-4">
            <strong>Station</strong>
            {fields.map(([key, label]) => (
              <strong key={key}>{label}</strong>
            ))}
            {config.layout.stations.map((station) => (
              <React.Fragment key={station.id}>
                <div className="break-words">
                  <b>{station.label}</b>
                  <div className="text-[10px] text-slate-500">{station.equipmentLabel}</div>
                </div>
                {fields.map(([key, label, min, max]) => (
                  <select
                    key={key}
                    aria-label={station.label + ' ' + label}
                    value={station[key]}
                    onChange={(event) => editStation(station.id, key, Number(event.target.value))}
                    className="rounded-md border border-slate-300 py-1.5 bg-white text-center tabular-nums"
                  >
                    {Array.from({ length: max - min + 1 }, (_, i) => (
                      <option key={i}>{i + min}</option>
                    ))}
                  </select>
                ))}
              </React.Fragment>
            ))}
          </div>
          <label className="block text-xs font-semibold">
            Order names
            <input
              className="mt-1 block w-full bg-white border border-slate-300 rounded-lg p-2 font-normal"
              placeholder="Optional, separated by commas"
              value={catalog}
              onChange={(event) => setCatalog(event.target.value)}
            />
          </label>
          {invalidProducts && (
            <p role="alert" className="text-red-800 text-xs">
              Use up to 30 names of 64 characters each.
            </p>
          )}
          <fieldset
            disabled={invalidProducts || !config.layout.name.trim()}
            className="flex gap-2 flex-wrap border-t border-slate-200 pt-3 disabled:opacity-50"
          >
            <button
              type="button"
              onClick={() => launch('A')}
              className="flex items-center gap-2 rounded-lg px-3 py-2 bg-teal-700 hover:bg-teal-800 text-xs font-bold text-white cursor-pointer"
            >
              Launch Living World <ArrowRight className="size-4" />
            </button>
            <button type="button" onClick={() => launch('both')} className={pill}>
              Apply to Both &amp; Fork Race
            </button>
            <button type="button" onClick={() => launch('B')} className={pill}>
              Load into Shop B
            </button>
          </fieldset>
        </section>
      )}
    </dialog>
  );
}
