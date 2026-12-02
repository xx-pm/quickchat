/** Hotkey-to-visible measurements for the M0 performance check (spec section 9). */

const STORAGE_KEY = "quickchat.metrics.panel";
const KEEP = 50;

export function recordPanelLatency(ms: number): void {
  try {
    const list = readPanelLatencies();
    list.push(ms);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(-KEEP)));
  } catch {
    // Measurements are a convenience; ignore storage failures.
  }
}

export function readPanelLatencies(): number[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((n): n is number => typeof n === "number") : [];
  } catch {
    return [];
  }
}

export interface LatencySummary {
  count: number;
  median: number;
  p95: number;
  max: number;
}

export function summarise(values: number[]): LatencySummary | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const at = (q: number): number => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
  return { count: sorted.length, median: at(0.5), p95: at(0.95), max: sorted[sorted.length - 1] ?? 0 };
}
