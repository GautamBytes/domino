import type { ComparisonRecord } from '../domain/types';

const STORAGE_KEY = 'domino_v5_private_history_v1';

export interface PrivateHistoryEntry {
  id: string;
  createdAt: string;
  title: string;
  comparisonStatus: 'fair' | 'mismatched';
  missedA: number;
  missedB: number;
  totalA: number;
  totalB: number;
  url: string;
}

export function loadPrivateHistory(): PrivateHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PrivateHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function savePrivateHistoryEntry(record: ComparisonRecord, url: string): PrivateHistoryEntry[] {
  const entry: PrivateHistoryEntry = {
    id: record.id,
    createdAt: record.createdAt,
    title: record.title,
    comparisonStatus: record.comparisonStatus,
    missedA: record.summaryA.missedCutoff,
    missedB: record.summaryB.missedCutoff,
    totalA: record.summaryA.totalOrders,
    totalB: record.summaryB.totalOrders,
    url,
  };
  const next = [entry, ...loadPrivateHistory().filter((item) => item.id !== record.id)].slice(0, 8);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors in restricted browsers.
  }
  return next;
}

export function clearPrivateHistory(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors.
  }
}
