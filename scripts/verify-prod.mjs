#!/usr/bin/env node

const baseUrl = (process.argv[2] || '').replace(/\/+$/, '');
if (!baseUrl || !/^https?:\/\//.test(baseUrl)) {
  console.error('Usage: node scripts/verify-prod.mjs https://<your-site>.netlify.app');
  process.exit(1);
}

async function run() {
  const failures = [];

  const homeResp = await fetch(`${baseUrl}/`);
  if (homeResp.status !== 200) {
    failures.push(`GET / expected 200, got ${homeResp.status}`);
  }
  console.log(`[1/5] GET / -> HTTP ${homeResp.status}`);

  const listResp = await fetch(`${baseUrl}/api/comparisons`);
  const listBody = await listResp.json().catch(() => ({}));
  if (listResp.status !== 400) {
    failures.push(`GET /api/comparisons expected HTTP 400 privacy block, got ${listResp.status}`);
  }
  console.log(`[2/5] GET /api/comparisons (privacy block) -> HTTP ${listResp.status} (${listBody.error || 'ok'})`);

  const aiResp = await fetch(`${baseUrl}/api/scenario-ai`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt: 'Synthetic prod check: 2.5x rush, 4 packers, 2 label staff, 1 slow printer, 55 min cutoff',
    }),
  });
  const aiBody = await aiResp.json().catch(() => ({}));
  if (aiResp.status !== 200) {
    failures.push(`POST /api/scenario-ai expected HTTP 200, got ${aiResp.status}`);
  }
  if (aiBody.mode !== 'netlify-ai-gateway') {
    failures.push(
      `POST /api/scenario-ai expected mode="netlify-ai-gateway", got mode="${aiBody.mode}" (${aiBody.notice || 'no notice'})`
    );
  }
  console.log(
    `[3/5] POST /api/scenario-ai -> HTTP ${aiResp.status}, mode=${aiBody.mode}, model=${aiBody.model || 'none'}, routedHost=${aiBody.routedHost || 'none'}, demand=${aiBody.config?.demandMultiplier}x`
  );

  const { tsImport } = await import('tsx/esm/api');
  const { createExtraPackerFork, createPrinterUpgradeFork } = await tsImport('../src/domain/presets.ts',import.meta.url);
  const baseShopA = createExtraPackerFork();
  const baseShopB = createPrinterUpgradeFork();

  const saveResp = await fetch(`${baseUrl}/api/comparisons`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: 'Synthetic Prod Check',
      shopA: baseShopA,
      shopB: baseShopB,
      selectedGiftId: 'GIFT-100',
      publicShareOptIn: true,
    }),
  });
  const saveBody = await saveResp.json().catch(() => ({}));
  if (saveResp.status !== 201) {
    failures.push(`POST /api/comparisons expected HTTP 201, got ${saveResp.status} (${saveBody.error || ''})`);
  }
  if (saveBody.storageMode !== 'netlify-database') {
    failures.push(`POST /api/comparisons expected storageMode="netlify-database", got "${saveBody.storageMode}"`);
  }
  const savedId = saveBody.record?.id;
  console.log(
    `[4/5] POST /api/comparisons -> HTTP ${saveResp.status}, storageMode=${saveBody.storageMode}, id=${savedId}`
  );

  if (savedId) {
    const loadResp = await fetch(`${baseUrl}/api/comparisons?id=${encodeURIComponent(savedId)}`);
    const loadBody = await loadResp.json().catch(() => ({}));
    if (loadResp.status !== 200 || loadBody.storageMode !== 'netlify-database') {
      failures.push(
        `GET /api/comparisons?id=${savedId} expected HTTP 200 & netlify-database, got ${loadResp.status} (${loadBody.storageMode})`
      );
    }
    const onTimeA = loadBody.record?.summaryA?.shippedOnTime;
    const onTimeB = loadBody.record?.summaryB?.shippedOnTime;
    if (onTimeA !== 99 || onTimeB !== 112) {
      failures.push(`Reloaded summaries mismatch: expected 99 vs 112 on time, got ${onTimeA} vs ${onTimeB}`);
    }
    console.log(
      `[5/5] GET /api/comparisons?id=${savedId} -> HTTP ${loadResp.status}, storageMode=${loadBody.storageMode}, onTime=${onTimeA} vs ${onTimeB}`
    );
    console.log(`Shared verification URL: ${baseUrl}/?c=${savedId}`);
  } else {
    failures.push('No saved comparison ID returned.');
  }

  if (failures.length > 0) {
    console.error('\nProduction verification FAILED:');
    for (const f of failures) console.error(` - ${f}`);
    process.exit(1);
  }
  console.log('\nAll production Netlify Database, AI Gateway, and privacy checks PASSED.');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
