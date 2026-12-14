import type { AiFallbackReason, StorageMode } from '../../server/apiHandlers';
import type { ParsedScenarioOutput } from '../domain/nlParser';
import type { ComparisonInput, ComparisonRecord, ScenarioConfig } from '../domain/types';

export type { StorageMode, AiFallbackReason };

export async function saveComparison(
  input: ComparisonInput
): Promise<{ record: ComparisonRecord; storageMode: StorageMode }> {
  const resp = await fetch('/api/comparisons', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || `Could not save shared link (${resp.status})`);
  }
  return data;
}

export async function fetchComparisonById(
  id: string
): Promise<{ record: ComparisonRecord; storageMode: StorageMode }> {
  const resp = await fetch(`/api/comparisons?id=${encodeURIComponent(id)}`);
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || `Shared comparison not found (${resp.status})`);
  }
  return data;
}

export async function parseScenarioWithAi(
  prompt: string,
  baseConfig: ScenarioConfig
): Promise<ParsedScenarioOutput & { notice?: string; fallbackReason?: AiFallbackReason }> {
  const resp = await fetch('/api/scenario-ai', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt, baseConfig }),
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.error || `Scenario parser failed (${resp.status})`);
  }
  return data;
}
