import fs from 'node:fs/promises';
import path from 'node:path';
import { test, expect } from '@playwright/test';

const RESULTS_DIR = path.resolve(process.cwd(), 'test-results');

test.describe('DOMINO V5 — Operations Flight Simulator E2E', () => {
  test('1. Spoiler-free Discover, classic 99 vs 112 race, parcel path trace, and truthful 1-worker reveal', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.setViewportSize({ width: 1440, height: 980 });
    await page.goto('/');

    // Spoiler-free opening: must NOT leak diagnosis or bottleneck before user chooses
    const bodyText = await page.locator('body').innerText();
    expect(bodyText).toContain('DOMINO');
    expect(bodyText).toContain('Holiday Fulfilment Centre');
    expect(bodyText).not.toContain('BLOCKED AT LABEL PRINTER');
    expect(bodyText).not.toContain('PRINTER CAP');

    await page
      .getByRole('button', { name: 'Pause simulation' })
      .click()
      .catch(() => {});
    await fs.mkdir(RESULTS_DIR, { recursive: true });
    await page.screenshot({ path: path.join(RESULTS_DIR, 'v5-discover-desktop.png'), fullPage: true });

    // Pick intuitive "+1 Gift Packer" -> reveals hidden printer cap
    await page.getByRole('button', { name: /Add \+1 Gift Packer/i }).click();
    await expect(page.getByText(/Why Adding a Packer Still Misses/i)).toHaveCount(0);
    await page.getByRole('button', { name: 'Instant analysis' }).click();
    await expect(page.getByText(/Why Adding a Packer Still Misses/i)).toBeVisible();
    await expect(page.getByText(/13 of 112 gifts still missed/i)).toBeVisible();

    // Race +1 Packer vs +1 Printer -> classic 99/112 vs 112/112
    await page.getByRole('button', { name: /Race \+1 Packer vs \+1 Printer/i }).click();
    await page.getByRole('button', { name: 'Instant analysis' }).click();
    await expect(page.getByText('99/112').first()).toBeVisible();
    await expect(page.getByText('112/112').first()).toBeVisible();

    // Click a parcel in the SVG to verify path highlight and trace panel
    const parcel = page.locator('[data-gift-id]').first();
    await expect(parcel).toBeVisible();
    await parcel.click({ force: true });
    await expect(page.getByText(/Path:/i).first()).toBeVisible();

    // 1-worker truthful reveal regression check
    await page.getByRole('button', { name: 'Holiday Shop' }).click();
    await page.getByRole('button', { name: /Customize/i }).click();
    await page.getByRole('button', { name: /Decrease .*Label Printer staff/i }).click();
    await page.getByRole('button', { name: /Add \+1 Gift Packer/i }).click();
    await expect(page.getByText(/Why Adding a Packer Still Misses/i)).toHaveCount(0);
    await page.getByRole('button', { name: 'Instant analysis' }).click();
    const revealText = await page.locator('section[aria-label="Comparison Verdict"]').innerText();
    expect(revealText).toContain('0 idle label staff');
    expect(revealText).not.toContain('worker waits idle');

    expect(errors).toEqual([]);
  });

  test('2. Disaster Engine (overlapping) -> Rewind -> Freeze & Branch -> Race + video proof', async ({
    browser,
    baseURL,
  }) => {
    const videoDir = path.join(RESULTS_DIR, 'video');
    await fs.mkdir(videoDir, { recursive: true });

    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      recordVideo: { dir: videoDir, size: { width: 1280, height: 720 } },
    });
    const page = await context.newPage();
    const video = page.video();

    await page.goto(baseURL || 'http://127.0.0.1:45589/');
    await page.waitForTimeout(400);

    // Inject overlapping Power Outage + 10x Viral Spike
    await page.getByRole('button', { name: /Power Outage/i }).click();
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: /10× Viral Spike/i }).click();
    await page.waitForTimeout(450);

    await expect(page.getByTestId('incident-chip-power_outage')).toBeVisible();
    await expect(page.getByTestId('incident-chip-viral_surge')).toBeVisible();

    // Scrub timeline to 15:18 (1080s) and click Freeze & Branch Here
    const scrubber = page.getByLabel('Simulation timeline scrubber');
    await scrubber.fill('1080');
    await page.waitForTimeout(300);

    await page
      .getByRole('button', { name: /Freeze & Branch Here/i })
      .first()
      .click();
    await expect(page.getByRole('dialog', { name: /Freeze and Branch Alternate Future/i })).toBeVisible();
    await page.waitForTimeout(350);

    // Pick first tailored remedy to fork into synchronized side-by-side futures
    const dialog = page.getByRole('dialog', { name: /Freeze and Branch Alternate Future/i });
    await dialog
      .locator('button')
      .filter({ hasText: /Effective at/i })
      .first()
      .click();

    await expect(page.getByText(/Synchronized Branch Race/i)).toBeVisible();
    await expect(page.getByText(/Branched at/i)).toBeVisible();
    await page.waitForTimeout(900);

    // Scrub forward to mid-cascade so screenshot captures dramatic divergence
    await page
      .getByRole('button', { name: 'Pause simulation' })
      .click()
      .catch(() => {});
    await scrubber.fill('2400');
    await page.waitForTimeout(250);

    // Click a parcel to display its path and wait trace in both branches
    const gift = page.locator('[data-gift-id]').first();
    if (await gift.isVisible()) {
      await gift.click({ force: true });
    }
    await page.waitForTimeout(350);

    await page.screenshot({
      path: path.join(RESULTS_DIR, 'v5-disaster-branch-race.png'),
      fullPage: true,
    });

    await context.close();

    // Save deterministic path for the recorded demo video
    if (video) {
      const recordedPath = await video.path();
      const targetPath = path.join(RESULTS_DIR, 'v5-branch-demo.webm');
      await fs.copyFile(recordedPath, targetPath);
      const stat = await fs.stat(targetPath);
      expect(stat.size).toBeGreaterThan(5000);
    }
  });

  test('3. Dynamic AI Layouts (Bakery, Repair Lab, Custom Coffee Roastery) and 112 vs 40 Guard', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 980 });
    await page.goto('/');
    await page
      .getByRole('button', { name: 'Pause simulation' })
      .click()
      .catch(() => {});

    // Artisan Bakery (5 stations, branching Deck Ovens & Cold Icing Bar)
    await page.getByRole('button', { name: 'Artisan Bakery' }).click();
    await page
      .getByRole('button', { name: 'Pause simulation' })
      .click()
      .catch(() => {});
    await expect(page.getByText('Winter Artisan Bakery')).toBeVisible();
    await expect(page.locator('svg').getByText('Deck Ovens')).toBeVisible();
    await expect(page.locator('svg').getByText('Cold Icing Bar')).toBeVisible();
    await page.screenshot({ path: path.join(RESULTS_DIR, 'v5-bakery-desktop.png'), fullPage: true });

    // Repair Lab (6 stations, triage split & merge)
    await page.getByRole('button', { name: 'Repair Lab' }).click();
    await page
      .getByRole('button', { name: 'Pause simulation' })
      .click()
      .catch(() => {});
    await expect(page.getByText('Returns & Micro-Repair Lab')).toBeVisible();
    await expect(page.locator('svg').getByText('Micro-Solder Bay')).toBeVisible();
    await expect(page.locator('svg').getByText('Quick Refurb')).toBeVisible();
    await page.screenshot({ path: path.join(RESULTS_DIR, 'v5-repair-desktop.png'), fullPage: true });

    // Custom AI Workflow: Coffee Roastery via Offline Local Layout Builder
    await page.getByRole('button', { name: /AI Scenario/i }).click();
    const modal = page.getByRole('dialog', { name: /Describe Your Operation/i });
    await modal.locator('textarea').fill('Small-batch coffee roastery with 80 orders and 10x viral surge');
    await modal.getByRole('button', { name: /Build Scenario Settings/i }).click();
    await expect(modal.getByText('Local Layout Builder (Offline)')).toBeVisible();
    await expect(modal.getByText(/80 base orders/i)).toBeVisible();
    await modal.getByRole('button', { name: /Launch Living World/i }).click();
    await expect(page.getByText(/Coffee Roastery/i).first()).toBeVisible();

    // 112 vs 40 Mismatch Guard check on Holiday Fulfilment
    await page.getByRole('button', { name: 'Holiday Shop' }).click();
    await page.getByRole('button', { name: 'Side-by-Side Race' }).click();
    await page.getByRole('button', { name: /AI Scenario/i }).click();
    const modal2 = page.getByRole('dialog', { name: /Describe Your Operation/i });
    await modal2.locator('textarea').fill('40 orders, 1 printer');
    await modal2.getByRole('button', { name: /Build Scenario Settings/i }).click();
    await expect(modal2.getByText(/40 base orders/i)).toBeVisible();
    await modal2.getByRole('button', { name: /Load into Shop B/i }).click();

    const verdictSection = page.locator('section[aria-label="Comparison Verdict"]');
    await expect(verdictSection).toContainText('Unmatched Workloads');
    await expect(verdictSection).toContainText('40 orders');
    expect(await verdictSection.innerText()).not.toContain('rescues 13');

    // Match workloads restores fair comparison
    await page.getByRole('button', { name: /Match Shop B to Shop A/i }).click();
    await expect(verdictSection).toContainText('Synchronized Fair Race');
  });

  test('4. Privacy (HTTP 400 listing), Local Share & Fresh-Session Reload, and Export Downloads', async ({
    page,
    browser,
    request,
    baseURL,
  }) => {
    // Public listing must be blocked with HTTP 400
    const listResp = await request.get(`${baseURL || 'http://127.0.0.1:45589'}/api/comparisons`);
    expect(listResp.status()).toBe(400);

    await page.setViewportSize({ width: 1440, height: 980 });
    await page.goto('/');
    await page.getByRole('button', { name: /Snowstorm/i }).click();
    await page
      .getByRole('button', { name: /Freeze & Branch Here/i })
      .first()
      .click();
    await page
      .getByRole('dialog', { name: /Freeze and Branch Alternate Future/i })
      .locator('button')
      .filter({ hasText: /Effective at/i })
      .first()
      .click();

    await page.getByRole('button', { name: 'See finish' }).click();
    // Export actual .md and .json downloads
    await page.getByRole('button', { name: /Export Report/i }).click();
    const reportDialog = page.getByRole('dialog', { name: /Export Capacity Decision Report/i });
    await expect(reportDialog).toBeVisible();

    const [mdDownload] = await Promise.all([
      page.waitForEvent('download'),
      reportDialog.getByRole('button', { name: /Download \.md/i }).click(),
    ]);
    const mdPath = await mdDownload.path();
    const mdContent = await fs.readFile(mdPath!, 'utf8');
    expect(mdContent).toContain('Disaster & Incident Impact Audit');
    expect(mdContent).toContain('Snowstorm Delay');

    const [jsonDownload] = await Promise.all([
      page.waitForEvent('download'),
      reportDialog.getByRole('button', { name: /Download \.json/i }).click(),
    ]);
    const jsonPath = await jsonDownload.path();
    const parsedJson = JSON.parse(await fs.readFile(jsonPath!, 'utf8'));
    expect(parsedJson.generator).toBe('DOMINO V5 Operations Flight Simulator');
    expect(parsedJson.economics.assumptions.currency).toEqual('INR');
    expect(parsedJson.branchPointSec).not.toBeNull();

    await reportDialog.getByRole('button', { name: /Close report modal/i }).click();

    // Opt-in share link and verify fresh browser context reload
    await page.getByRole('button', { name: /Share Link/i }).click();
    const shareDialog = page.getByRole('dialog', { name: /Share Comparison Link/i });
    await shareDialog.locator('input[type="checkbox"]').check();
    await shareDialog.getByRole('button', { name: /Create Shareable Link/i }).click();

    const urlInput = shareDialog.getByLabel('Generated shareable link');
    await expect(urlInput).toBeVisible();
    const shareUrl = await urlInput.inputValue();
    expect(shareUrl).toContain('?c=dm-');
    await expect(shareDialog.getByText('Local Preview Storage')).toBeVisible();

    // Fresh isolated session reload
    const freshCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const freshPage = await freshCtx.newPage();
    await freshPage.goto(shareUrl);
    await expect(freshPage.getByText(/Loaded shared comparison/i)).toBeVisible();
    await expect(freshPage.getByTestId('incident-chip-snowstorm_delay')).toBeVisible();
    await expect(freshPage.getByText(/Synchronized Branch Race/i)).toBeVisible();
    await freshPage.goto(shareUrl.replace('?c=', '?run='));
    await expect(freshPage.getByText(/Loaded shared comparison/i)).toBeVisible();
    await freshCtx.close();
  });

  test('5. Mobile 390x844 zero horizontal overflow and reduced-motion pause behavior', async ({
    browser,
    baseURL,
  }) => {
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: 'reduce',
    });
    const page = await mobileCtx.newPage();
    await page.goto(baseURL || 'http://127.0.0.1:45589/');

    // Reduced motion must start paused
    await expect(page.getByRole('button', { name: 'Play simulation' })).toBeVisible();

    const overflowDiscover = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflowDiscover).toBeLessThanOrEqual(1);

    await page.screenshot({ path: path.join(RESULTS_DIR, 'v5-mobile.png'), fullPage: true });

    // Switch to Race mode on mobile and verify zero horizontal overflow
    await page.getByRole('button', { name: 'Side-by-Side Race' }).click();
    const overflowRace = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflowRace).toBeLessThanOrEqual(1);

    await mobileCtx.close();
  });
});

test('designer edits custom stations, rejects broken routes and saves a moved floor', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  const button = (name: string | RegExp) => page.getByRole('button', { name });
  await button('AI Scenario').click();
  await button('Build Scenario Settings').click();
  await page.getByLabel('Wash Staff').selectOption('4');
  await button('Launch Living World').click();
  await expect(page.getByText(/47 orders/).first()).toBeVisible();
  await button('Floor editor').click();
  const editor = page.getByRole('dialog', { name: 'Floor editor' });
  const station = editor.getByRole('button', { name: 'Move Wash' });
  await station.focus();
  await station.press('ArrowDown');
  await editor.getByLabel('Station name').fill('Steam wash');
  const route = editor.getByRole('checkbox', { name: /Sort/ });
  await route.uncheck();
  await expect(button('Apply layout')).toBeDisabled();
  await route.check();
  await expect(button('Apply layout')).toBeEnabled();
  await page.screenshot({ path: 'test-results/floor-plan.png' });
  await button('Apply layout').click();
  await expect(page.locator('svg').getByText('Steam wash')).toBeVisible();
  await page.screenshot({ path: 'test-results/custom-floor.png' });
});

test('rescue drill splits the stalled line and lets the player branch again from B', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  const button = (name: string | RegExp) => page.getByRole('button', { name });
  await button('Play the rescue drill').click();
  await expect(page.getByRole('dialog')).toContainText('printer jammed');
  await button(/Activate .*Backup/).click();
  const body = page.locator('body');
  await expect(body).not.toContainText('rescues 34');
  await expect(body).not.toContainText('112/112');
  await expect(body).not.toContainText('Winner');
  await expect(page.getByRole('button', { name: 'Export Report' })).toHaveCount(0);
  await button('See finish').click();
  await expect(page.getByLabel('Dispatch results')).toContainText('34 more gifts');
  await expect(page.getByLabel('Dispatch results')).toContainText('Knit Mittens');
  await expect(page.getByLabel('Dispatch results')).toContainText('9s');
  await page.screenshot({ path: 'test-results/finish.png', fullPage: true });
  await expect(page.getByLabel('Live dispatch race')).toContainText('Final');
  await page.getByLabel('Simulation timeline scrubber').fill('1740');
  await button('Freeze & Branch Here').click();
  await page.getByLabel('Split from').selectOption('B');
  await button(/Hold Carrier|Delay the truck/).click();
  await expect(page.getByText(/Continue plan/).first()).toBeVisible();
  await button('See finish').click();
  await button('Trace a parcel').click();
  await expect(page.getByLabel('Parcel Wait-Trace Inspector')).toBeInViewport();
});

test('all compact screens fit the interactive controls', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  for (const width of [320, 375, 414, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await expect(page.locator('.world-map').first()).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      'Discover ' + width
    ).toBeLessThanOrEqual(1);
    if (width === 1280) await page.screenshot({ path: 'test-results/laptop.png', fullPage: true });
    await page.getByRole('button', { name: 'Side-by-Side Race' }).click();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      'Race ' + width
    ).toBeLessThanOrEqual(1);
    await page.getByRole('button', { name: 'Discover' }).click();
  }
});

test('follow one order in both branches and pause the same moment', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 980 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Side-by-Side Race' }).click();
  await page.getByRole('button', { name: 'Follow parcel' }).click();
  const tags = page.locator('.parcel-cam');
  await expect(tags).toHaveCount(2);
  await page.waitForTimeout(1000);
  await page.getByRole('button', { name: 'Pause simulation' }).click();
  const ids = (await tags.allTextContents()).map((t) => t.split(' · ')[0]);
  expect(ids[0]).toEqual(ids[1]);
  expect(ids[0]).toMatch(/GIFT-/);
  await page.screenshot({ path: 'test-results/follow.png', fullPage: true });
  await page.getByRole('button', { name: 'Exit camera' }).click();
  await expect(tags).toHaveCount(0);
});

test('cinematic race withholds the verdict until dispatch and replays the actual nine-second near miss', async ({
  page,
}) => {
  test.setTimeout(80000);
  await page.setViewportSize({ width: 1440, height: 1020 });
  await page.goto('/');
  const button = (name: string | RegExp) => page.getByRole('button', { name });
  await button('Play the rescue drill').click();
  await button(/Activate .*Backup/).click();
  await page.waitForTimeout(2300);
  await expect(page.locator('body')).not.toContainText('112/112');
  await expect(page.getByLabel('Dispatch results')).toHaveCount(0);
  await expect(page.getByLabel('Parcel Wait-Trace Inspector')).toHaveCount(0);
  await expect(page.getByText('34 more gifts', { exact: false })).toHaveCount(0);
  await expect(page.getByLabel('Live dispatch race')).toContainText('Loaded so far');
  await page.screenshot({ path: 'test-results/race-in-motion.png' });
  const ending = page.getByLabel('Dispatch results');
  await expect(ending).toContainText('GIFT-079', { timeout: 58000 });
  await expect(ending).toContainText('Knit Mittens');
  await expect(ending).toContainText('9s');
  await expect(ending).toContainText('34 more gifts');
  await page.waitForTimeout(2700);
  await page.screenshot({ path: 'test-results/dispatch.png' });
  await button('Replay this order').click();
  await expect(ending).toHaveCount(0);
  await expect(page.locator('.parcel-cam')).toHaveCount(2);
  await expect(page.locator('.parcel-cam').first()).toContainText('GIFT-079');
  await button('See finish').click();
  await expect(page.locator('.parcel-cam').first()).toContainText('Missed truck');
  await expect(page.locator('.parcel-cam').last()).toContainText('On board');
});

test('advisor financial estimates survive plan execution, export and fresh opt-in share', async ({
  page,
  browser,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  const button = (name: string | RegExp) => page.getByRole('button', { name });
  await button('Pause simulation').click();
  await button('Operations advisor').click();
  const d = page.getByRole('dialog');
  await d.getByLabel('Ask about this shift').fill('How do I increase profit without hiring for ₹5,000?');
  await d.getByRole('button', { name: 'Analyze', exact: true }).click();
  await expect(d.getByLabel('No new hires')).toBeChecked();
  await expect(d.getByLabel('Extra budget')).toHaveValue('5000');
  await d.getByText('Edit costs').click();
  await d.getByLabel('Sale / order').fill('720');
  await d.getByLabel('Penalty / late order').fill('115');
  await d.getByText('Edit costs').click();
  await page.screenshot({ path: 'test-results/advisor.png' });
  const before = await d.locator('footer strong').innerText();
  await button('Race this plan').click();
  await button('See finish').click();
  await page.locator('.dispatch-ticket summary').click();
  await expect(page.locator('.dispatch-ticket tr').last().locator('td').last()).toHaveText(before);
  await button('Export Report').click();
  const [download] = await Promise.all([page.waitForEvent('download'), button('Download .json').click()]);
  const data = JSON.parse(await fs.readFile((await download.path())!, 'utf8'));
  expect(data.economics.assumptions.revenuePerOrder).toBe(720);
  expect(data.economics.shopB.revenue).toBe(data.shopB.summary.shippedOnTime * 720);
  expect(data.economics.shopB.profit).toBeCloseTo(
    data.economics.shopB.revenue - data.economics.shopB.costs,
    2
  );
  await button('Close report modal').click();
  await button('Share Link').click();
  await page.getByRole('checkbox').check();
  await button('Create Shareable Link').click();
  const link = await page.getByLabel('Generated shareable link').inputValue();
  const fresh = await browser.newPage();
  await fresh.goto(link);
  await fresh.locator('.dispatch-ticket summary').click();
  await expect(fresh.locator('.dispatch-ticket tr').last().locator('td').last()).toHaveText(before);
  await expect(fresh.locator('.dispatch-ticket details')).toContainText('₹720');
  await fresh.close();
});

test('business descriptions render real floors with the stated order counts', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 980 });
  await page.goto('/');
  const button = (name: string | RegExp) =>
    page.getByRole('button', { name, exact: typeof name === 'string' });
  for (const [chip, count, station] of [
    ['Pizza shop', '150', 'Pizza ovens'],
    ['Flower shop', '80', 'Florists'],
    ['Bike repair', '60', 'Mechanics'],
    ['Online store', '600', 'Dispatch fleet'],
    ['Split route', '75', 'Engrave'],
  ]) {
    await button('AI Scenario').click();
    await page.getByRole('dialog').getByRole('button', { name: chip, exact: true }).click();
    await button('Build Scenario Settings').click();
    await expect(page.getByRole('dialog')).toContainText(count);
    await button('Launch Living World').click();
    await expect(page.locator('.world-header')).toContainText(count);
    await expect(page.locator('.world-map').getByText(station, { exact: true })).toBeVisible();
    await page.waitForTimeout(350);
    await page.screenshot({ path: 'test-results/' + chip.split(' ')[0] + '.png', fullPage: true });
  }
});

test('all six incidents appear in the running world and can be cleared', async ({ page }) => {
  await page.goto('/');
  const button = (name: string | RegExp) => page.getByRole('button', { name });
  for (const [name, kind] of [
    ['Machine Jam', 'equipment_failure'],
    ['Snowstorm', 'snowstorm_delay'],
    ['10× Viral Spike', 'viral_surge'],
    ['Staff Out Sick', 'workforce_illness'],
    ['Power Outage', 'power_outage'],
    ['Early Truck', 'early_truck'],
  ]) {
    await button(name).click();
    await expect(page.getByTestId('incident-chip-' + kind)).toBeVisible();
  }
  await expect(page.locator('.world-map')).toHaveAttribute('data-power', 'blackout');
  await expect(page.locator('.world-map')).toHaveAttribute('data-weather', 'blizzard');
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/all-disasters.png', fullPage: true });
  await button(/Clear all/).click();
  await expect(page.locator('.world-map')).toHaveAttribute('data-power', 'online');
  await expect(page.locator('.world-map')).toHaveAttribute('data-weather', 'winter');
});

test('opt-in spatial sound produces real audio and respects mute', async ({ page }) => {
  await page.addInitScript(() => {
    const Audio = window.AudioContext;
    Object.defineProperty(window, 'AudioContext', {
      value: class extends Audio {
        override createGain() {
          const node = super.createGain();
          if (!Reflect.has(window, 'listen')) {
            const tap = this.createAnalyser();
            node.connect(tap);
            Reflect.set(window, 'listen', () => {
              const values = new Float32Array(2048);
              tap.getFloatTimeDomainData(values);
              return Math.max(...values);
            });
          }
          return node;
        }
      },
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Enable sound' }).click();
  const signal = () => page.evaluate(() => Reflect.get(window, 'listen')() as number);
  await expect.poll(signal).toBeGreaterThan(0.001);
  await page.getByRole('button', { name: 'Power Outage' }).click();
  await page.getByRole('button', { name: 'Mute sound' }).click();
  await expect.poll(signal).toBeLessThan(0.0001);
});

test('real Apple Intelligence proposes a workflow and interprets constraints without external calls', async ({
  page,
  request,
}) => {
  test.setTimeout(85000);
  const status = await request.get('/api/device');
  test.skip(!(await status.json()).available, 'Mac with local model required');
  const external: string[] = [];
  page.on('request', (req) => {
    if (!req.url().startsWith('http://127.0.0.1:')) external.push(req.url());
  });
  await page.goto('/');
  const button = (name: string | RegExp) => page.getByRole('button', { name });
  await button('AI Scenario').click();
  await page
    .getByLabel('Workflow description')
    .fill('A workshop that builds handmade violins. We have 74 orders.');
  await button('Generate on Mac').click();
  await expect(page.getByRole('dialog')).toContainText('On-device AI', { timeout: 34000 });
  await expect(page.getByRole('dialog')).toContainText('74 base orders');
  await page.screenshot({ path: 'test-results/device-workflow.png' });
  await button('Launch Living World').click();
  await expect(page.locator('.world-header')).toContainText('74');
  await button('Operations advisor').click();
  await page.getByLabel('Ask about this shift').fill('Maximize profit without hiring anyone. Budget ₹5000.');
  await button('Interpret on Mac').click();
  await expect(page.getByRole('dialog')).toContainText('Apple Intelligence suggested', { timeout: 33000 });
  await expect(page.getByLabel('No new hires')).toBeChecked();
  await expect(page.getByLabel('Extra budget')).toHaveValue('5000');
  expect(external).toEqual([]);
});

test('mobile results and advisor stay usable down to 320px and an unmatched run never gets a trophy', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const click = async (name: string | RegExp) => page.getByRole('button', { name }).first().click();
  for (const width of [320, 390, 768, 1024]) {
    await page.setViewportSize({ width, height: 820 });
    await click('Holiday Shop');
    await click('Play the rescue drill');
    await click(/Activate .*Backup/);
    await click('See finish');
    await page.locator('.dispatch-ticket summary').click();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      'results ' + width
    ).toBeLessThanOrEqual(1);
    if (width === 390) await page.screenshot({ path: 'test-results/phone-end.png', fullPage: true });
    await click('Operations advisor');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByText('Edit costs').click();
    expect(
      await dialog.locator('.adv-body').evaluate((el) => el.scrollWidth - el.clientWidth),
      'advisor ' + width
    ).toBeLessThanOrEqual(2);
    if (width === 390) await page.screenshot({ path: 'test-results/phone-advisor.png' });
    await click('Close advisor');
  }
  await click('Customize');
  await click(/Normal Day vs/);
  await expect(page.getByLabel('Comparison Verdict')).toContainText('Unmatched Workloads');
  await page.getByLabel('Simulation timeline scrubber').fill('3720');
  await expect(page.getByLabel('Dispatch results')).toHaveCount(0);
  await expect(page.getByText(/won by|more gifts out on time/i)).toHaveCount(0);
});

test('30-second tour, accessible playback, results and private personalized certificate', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click();
  await click('Watch 30-second tour');
  await click('Pause tour');
  await expect(page.getByText('112 gifts. One last truck.')).toBeVisible();
  const seek = page.getByLabel('Tour time');
  for (const [sec, shot] of [
    ['6', 'jam'],
    ['15', 'split'],
    ['20', 'parcel'],
    ['29', 'final'],
  ]) {
    await seek.fill(sec);
    await page.waitForTimeout(1100);
    if (+sec < 24) await expect(page.getByLabel('Dispatch results')).toHaveCount(0);
    await page.screenshot({ path: 'test-results/tour-' + shot + '.png', fullPage: true });
  }
  await expect(page.getByLabel('Dispatch results')).toContainText('Knit Mittens');
  await click('Recovery certificate');
  const name = page.getByLabel('Name on certificate');
  await name.fill('Demo Operator');
  const [download] = await Promise.all([page.waitForEvent('download'), click('Download PNG')]);
  await download.saveAs('test-results/proof.png');
  expect((await fs.stat('test-results/proof.png')).size).toBeGreaterThan(25000);
  await click('Close certificate');
  await click('Explore both shifts');
  await expect(page.getByLabel('Live dispatch race')).toContainText('Final');
  await click('Recovery certificate');
  await expect(page.getByLabel('Name on certificate')).toHaveValue('');
  await click('Close certificate');
  await click('Race again');
  await click('Instant analysis');
  await expect(page.getByRole('button', { name: 'Recovery certificate' })).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/?tour=1');
  await expect(page.getByRole('button', { name: 'Play tour' })).toBeVisible();
  await seek.fill('14');
  await page.screenshot({ path: 'test-results/tour-phone.png', fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await seek.fill('30');
  await click('Recovery certificate');
  await page.screenshot({ path: 'test-results/tour-cert-phone.png' });
  await click('Close certificate');
  await click('Try your own fix');
  await expect(page.getByRole('dialog')).toContainText('printer jammed');
});
