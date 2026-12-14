#!/usr/bin/env node
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const origin = 'https://domino-holiday-lab.netlify.app';
const args = process.argv.slice(2);
if (args.includes('--help')) {
  console.log(
    'node scripts/verify-live.mjs [--skip-advisor-ai]\nRuns signed-out production checks on ' +
      origin +
      '. Saves one opt-in synthetic comparison and calls AI Gateway for a scenario and two optional advisor checks. Writes JSON, screenshots and reports under work/v5-live.'
  );
  process.exit(0);
}
for (const arg of args) {
  if (![origin, origin + '/', '--skip-advisor-ai'].includes(arg))
    throw new Error('Unsupported argument. See --help.');
}
const proofRoot = fileURLToPath(new URL('../../../work/v5-live/', import.meta.url));
const started = new Date().toISOString();
const dir = path.join(proofRoot, started.replace(/[:.]/g, '-'));
await mkdir(dir, { recursive: true });
const proof = {
  origin,
  started,
  dir,
  checks: [],
  errors: [],
  api: [],
  advisorAI: !args.includes('--skip-advisor-ai'),
};
const save = () => writeFile(path.join(dir, 'results.json'), JSON.stringify(proof, null, 2) + '\n');
const button = (root, name) => root.getByRole('button', { name, exact: typeof name === 'string' });
const click = (root, name) => button(root, name).click();
const dialog = (root, name) => root.getByRole('dialog', { name });
const snap = async (page, name) => {
  await page.screenshot({ path: path.join(dir, name + '.png'), fullPage: true, timeout: 7000 });
};
const message = (e) =>
  String(e.message || e)
    .replace(/\u001b\[[0-9;]*m/g, '')
    .slice(0, 1400);
const browser = await chromium.launch();
console.log('Proof:', dir);
let current;
async function openPage(options = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 980 }, ...options });
  const p = await ctx.newPage();
  p.setDefaultTimeout(14000);
  p.setDefaultNavigationTimeout(30000);
  p.on('pageerror', (e) =>
    proof.errors.push({ check: current.name, kind: 'pageerror', message: message(e) })
  );
  p.on('console', (m) => {
    if (m.type() === 'error')
      proof.errors.push({ check: current.name, kind: 'console', message: message(m.text()) });
  });
  p.on('response', (res) => {
    const url = new URL(res.url());
    if (url.origin !== origin) return;
    if (url.pathname.startsWith('/api/'))
      proof.api.push({
        check: current.name,
        method: res.request().method(),
        path: url.pathname,
        status: res.status(),
        model: res.headers()['x-domino-model'],
        routedHost: res.headers()['x-domino-routed-host'],
      });
    if (res.status() >= 400)
      proof.errors.push({ check: current.name, kind: 'http', status: res.status(), path: url.pathname });
  });
  current.pages.push(p);
  return p;
}
async function verify(name, run, options) {
  const check = { name, passed: false };
  current = { name, pages: [] };
  proof.checks.push(check);
  const before = proof.errors.length;
  try {
    const p = await openPage(options);
    const home = await p.goto(origin, { waitUntil: 'domcontentloaded' });
    assert.equal(home.status(), 200);
    assert.equal(new URL(p.url()).origin, origin);
    await expect(p.locator('.world-header').first()).toContainText('Holiday Fulfilment Centre');
    check.bundle = await p.locator('script[src^="/assets/index-"]').first().getAttribute('src');
    await run(p, check);
    assert.equal(proof.errors.length, before, 'Browser or HTTP error. See errors in results.json');
    check.passed = true;
  } catch (e) {
    check.failure = message(e);
    for (const [i, p] of current.pages.entries()) await snap(p, name + '-failure-' + i).catch(() => {});
  } finally {
    await Promise.allSettled(current.pages.map((p) => p.context().close()));
    await save();
    console.log(name, check.passed ? 'PASS' : 'FAIL ' + check.failure);
  }
}
function verifyHost(host) {
  assert(
    typeof host === 'string' &&
      ([new URL(origin).hostname, 'api.netlify.com', 'ai.netlify.com'].includes(host) ||
        host.endsWith('.netlify.internal')),
    'Unexpected gateway host: ' + host
  );
}
async function observe(p, method, route, action, expected = 200) {
  const [res] = await Promise.all([
    p.waitForResponse(
      (r) => {
        const url = new URL(r.url());
        return url.origin === origin && url.pathname === route && r.request().method() === method;
      },
      { timeout: 30000 }
    ),
    action(),
  ]);
  assert.equal(res.status(), expected, method + ' ' + route + ' HTTP ' + res.status());
  assert.match(res.headers()['content-type'] || '', /application\/json/);
  if (route === '/api/advise') {
    assert(res.headers()['x-domino-model'], 'Missing advisor model');
    verifyHost(res.headers()['x-domino-routed-host']);
  }
  return res.json();
}
async function download(p, modal, extension) {
  const [file] = await Promise.all([p.waitForEvent('download'), click(modal, 'Download .' + extension)]);
  const dest = path.join(dir, 'costs.' + extension);
  await file.saveAs(dest);
  return readFile(dest, 'utf8');
}
try {
  await verify('classic', async (p, check) => {
    await expect(p.locator('body')).not.toContainText('BLOCKED AT LABEL PRINTER');
    await click(p, 'Pause simulation');
    await snap(p, 'discover');
    await click(p, /Add \+1 Gift Packer/i);
    await expect(p.getByText(/Why Adding a Packer Still Misses/i)).toHaveCount(0);
    await click(p, 'Instant analysis');
    await expect(p.getByText(/13 of 112 gifts still missed/i)).toBeVisible();
    await click(p, /Race \+1 Packer vs \+1 Printer/i);
    await click(p, 'Instant analysis');
    const cards = p.locator('.world-card');
    await expect(cards).toHaveCount(2);
    await expect(cards.first().locator('.world-metrics')).toContainText('99/112');
    await expect(cards.last().locator('.world-metrics')).toContainText('112/112');
    check.onTime = [99, 112];
    await snap(p, 'classic');
  });
  await verify('privacy', async (p, check) => {
    const list = await p.request.get(origin + '/api/comparisons');
    check.listStatus = list.status();
    assert.equal(list.status(), 400);
    const body = await list.json();
    assert.equal(typeof body.error, 'string');
    assert(!body.records && !body.record, 'Unexpected public comparison data');
  });
  await verify('scenario', async (p, check) => {
    await click(p, 'Side-by-Side Race');
    await click(p, /AI Scenario/i);
    const modal = dialog(p, /Describe Your Operation/i);
    await modal.getByLabel('Workflow description').fill('40 orders, 1 printer');
    const data = await observe(p, 'POST', '/api/scenario-ai', () => click(modal, 'Build Scenario Settings'));
    check.provider = {
      mode: data.mode,
      model: data.model,
      routedHost: data.routedHost,
      fallback: data.fallbackReason,
    };
    assert.equal(data.mode, 'netlify-ai-gateway');
    assert(data.model && data.routedHost && !data.fallbackReason);
    const host = data.routedHost;
    verifyHost(host);
    const cfg = data.config;
    assert.equal(Math.round(cfg.baseOrders * cfg.demandMultiplier), 40);
    const printer = cfg.layout.stations.find((s) => s.archetype === 'printer');
    assert.equal(printer?.equipmentUnits, 1);
    await expect(modal.getByText('Netlify AI Gateway', { exact: true })).toBeVisible();
    await snap(p, 'gateway');
    await click(modal, 'Load into Shop B');
    const verdict = p.getByLabel('Comparison Verdict');
    await expect(verdict).toContainText('Unmatched Workloads');
    await expect(verdict).toContainText('112 orders');
    await expect(verdict).toContainText('40 orders');
    await expect(verdict).not.toContainText('rescues 13');
    check.workloads = [112, 40];
    await snap(p, 'mismatch');
    await click(p, /Match Shop B to Shop A/i);
    await expect(verdict).toContainText('Synchronized Fair Race');
    check.matchRestored = true;
  });
  await verify('costs-and-storage', async (p, check) => {
    await click(p, 'Pause simulation');
    await click(p, 'Operations advisor');
    const modal = dialog(p, 'Operations Advisor');
    await modal
      .getByLabel('Ask about this shift')
      .fill('How do I increase profit without hiring for ₹5,000?');
    await click(modal, 'Analyze');
    await expect(modal.getByLabel('Extra budget')).toHaveValue('5000');
    await modal.getByText('Edit costs').click();
    await modal.getByLabel('Sale / order').fill('720');
    await modal.getByLabel('Penalty / late order').fill('115');
    await modal.getByText('Edit costs').click();
    const expectedProfit = await modal.locator('footer strong').innerText();
    await click(modal, 'Race this plan');
    await click(p, 'See finish');
    const checkProfit = async (page) => {
      const ticket = page.locator('.dispatch-ticket');
      const details = ticket.locator('details');
      if (!(await details.evaluate((e) => e.open))) await ticket.locator('summary').click();
      await expect(ticket.locator('tr').last().locator('td').last()).toHaveText(expectedProfit);
      await expect(details).toContainText('₹720');
    };
    await checkProfit(p);
    await click(p, /Export Report/i);
    const report = dialog(p, /Export Capacity Decision Report/i);
    const md = await download(p, report, 'md');
    assert(md.includes('Estimated shift economics') && md.includes('₹720') && md.includes('₹115'));
    const data = JSON.parse(await download(p, report, 'json'));
    const e = data.economics;
    assert.equal(e.assumptions.revenuePerOrder, 720);
    assert.equal(e.assumptions.latePenalty, 115);
    for (const key of ['shopA', 'shopB']) {
      const a = e[key];
      assert.equal(a.revenue, data[key].summary.shippedOnTime * 720);
      assert(Math.abs(a.revenue - a.costs - a.profit) < 0.005);
    }
    check.profits = [e.shopA.profit, e.shopB.profit];
    await click(p, 'Close report modal');
    await click(p, /Share Link/i);
    const sharing = dialog(p, /Share Comparison Link/i);
    await expect(button(sharing, 'Create Shareable Link')).toBeDisabled();
    await sharing.getByRole('checkbox').check();
    const saved = await observe(
      p,
      'POST',
      '/api/comparisons',
      () => click(sharing, 'Create Shareable Link'),
      201
    );
    assert.equal(saved.storageMode, 'netlify-database');
    assert.equal(saved.record.summaryA.shippedOnTime, data.shopA.summary.shippedOnTime);
    assert.equal(saved.record.summaryB.shippedOnTime, data.shopB.summary.shippedOnTime);
    assert.equal(saved.record.economy.revenuePerOrder, 720);
    assert.equal(saved.record.economy.latePenalty, 115);
    await expect(sharing.getByText('Saved to Netlify Database')).toBeVisible();
    const link = await sharing.getByLabel('Generated shareable link').inputValue();
    assert.match(saved.record.id, /^dm-[a-zA-Z0-9_-]{22}$/);
    assert.equal(link, origin + '/?c=' + saved.record.id);
    check.sharedUrl = link;
    console.log('Saved comparison:', link);
    const fresh = await openPage();
    const loaded = await observe(fresh, 'GET', '/api/comparisons', () =>
      fresh.goto(link, { waitUntil: 'domcontentloaded' })
    );
    assert.equal(loaded.storageMode, 'netlify-database');
    assert.deepEqual(loaded.record, saved.record);
    await expect(fresh.getByText(/Loaded shared comparison/i)).toBeVisible();
    await checkProfit(fresh);
    check.storage = loaded.storageMode;
    await snap(fresh, 'restored');
  });
  if (proof.advisorAI)
    await verify('advisor', async (p, check) => {
      await click(p, 'Pause simulation');
      await click(p, 'Operations advisor');
      const modal = dialog(p, 'Operations Advisor');
      await modal.getByLabel('Ask about this shift').fill('Maximize profit without hiring. Budget ₹5000.');
      const intent = await observe(p, 'POST', '/api/advise', () => click(modal, 'Interpret with AI'));
      assert.equal(intent.mode, 'netlify-ai-gateway');
      assert.equal(intent.query.goal, 'profit');
      assert.equal(intent.query.noHire, true);
      await expect(modal.getByLabel('No new hires')).toBeChecked();
      await expect(modal.getByLabel('Extra budget')).toHaveValue('5000');
      await expect(modal).toContainText('Netlify AI Gateway suggested');
      const topics = await observe(p, 'POST', '/api/advise', () => click(modal, 'Get AI highlights'));
      assert.equal(topics.mode, 'netlify-ai-gateway');
      assert(Array.isArray(topics.order) && [2, 3].includes(topics.order.length));
      assert.equal(new Set(topics.order).size, topics.order.length);
      await expect(modal).toContainText('Netlify AI Gateway selected these tradeoffs');
      check.intent = intent.query;
      check.highlights = topics.order;
      await snap(p, 'advisor');
    });
  await verify(
    'mobile',
    async (p, check) => {
      const overflow = () => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      await expect(button(p, 'Play simulation')).toBeVisible();
      check.discoverOverflow = await overflow();
      assert(check.discoverOverflow <= 1);
      await click(p, 'Side-by-Side Race');
      await expect(p.locator('.world-map')).toHaveCount(2);
      check.raceOverflow = await overflow();
      assert(check.raceOverflow <= 1);
      await snap(p, 'mobile');
    },
    { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' }
  );
} finally {
  proof.finished = new Date().toISOString();
  proof.passed =
    proof.checks.length === (proof.advisorAI ? 6 : 5) &&
    proof.checks.every((c) => c.passed) &&
    !proof.errors.length;
  await save();
  if (!proof.passed) process.exitCode = 1;
  await browser.close();
  console.log(JSON.stringify(proof, null, 2));
}
