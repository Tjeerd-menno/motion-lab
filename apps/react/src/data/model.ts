export const CHANNELS = [
  { id: "a", label: "Detector A", color: "var(--chart-1)" },
  { id: "b", label: "Detector B", color: "var(--chart-2)" },
] as const;

export type ChannelId = (typeof CHANNELS)[number]["id"];
export type Sample = Readonly<{
  timestamp: number;
  a: number | null;
  b: number | null;
}>;
export type SampleKind = "normal" | "spike" | "gap";
export type RangeSeconds = 30 | 60 | 120;
export const LIMIT = 80;
export const Y_MAX = 120;
export const CAPACITY = 240;

const round = (n: number) => Math.round(n * 10) / 10;
export function simulateSample(timestamp: number, kind: SampleKind = "normal", random = Math.random): Sample {
  const t = timestamp / 1000;
  const jitter = () => (random() - 0.5) * 5;
  return {
    timestamp,
    a: kind === "gap" ? null : kind === "spike" ? 104 : round(53 + 9 * Math.sin(t / 9) + 4 * Math.cos(t / 3.5) + jitter()),
    b: round(34 + 7 * Math.sin(t / 11 + 1.5) + 3 * Math.cos(t / 4.2) + jitter()),
  };
}

export function seedSamples(now: number, count = 180, random = Math.random): Sample[] {
  const end = Math.floor(now / 1000) * 1000;
  return Array.from({ length: count }, (_, i) => simulateSample(end - (count - 1 - i) * 1000, "normal", random));
}

// The demo's stream contract is strictly increasing epoch milliseconds.
export function appendSample(history: readonly Sample[], sample: Sample, capacity = CAPACITY): Sample[] {
  if (!Number.isInteger(capacity) || capacity < 1) throw new RangeError("Capacity must be a positive integer");
  if (!Number.isFinite(sample.timestamp) || (history.length > 0 && sample.timestamp <= history[history.length - 1].timestamp)) {
    throw new RangeError("Samples must have finite, strictly increasing timestamps");
  }
  for (const { id } of CHANNELS) {
    const value = sample[id];
    if (value !== null && (!Number.isFinite(value) || value < 0 || value > Y_MAX)) {
      throw new RangeError(`Invalid ${id} measurement`);
    }
  }
  return [...history, sample].slice(-capacity);
}

export function samplesInRange(history: readonly Sample[], start: number, end: number): Sample[] {
  return history.filter(s => s.timestamp >= start && s.timestamp <= end);
}

// Include the sample just outside either edge so paths can be clipped correctly.
export function samplesForPlot(history: readonly Sample[], start: number, end: number): Sample[] {
  const first = history.findIndex(s => s.timestamp >= start);
  if (first < 0) return [];
  const after = history.findIndex(s => s.timestamp > end);
  return history.slice(Math.max(0, first - 1), after < 0 ? undefined : after + 1);
}

export function nearestSample(samples: readonly Sample[], timestamp: number): Sample | undefined {
  if (!samples.length) return undefined;
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (samples[mid].timestamp < timestamp) lo = mid + 1;
    else hi = mid;
  }
  if (lo === 0) return samples[0];
  const before = samples[lo - 1];
  const after = samples[lo];
  return timestamp - before.timestamp <= after.timestamp - timestamp ? before : after;
}

export function summarize(samples: readonly Sample[], channel: ChannelId) {
  const values = samples.flatMap(s => s[channel] === null ? [] : [s[channel]]);
  return {
    count: values.length,
    missing: samples.length - values.length,
    mean: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null,
    max: values.length ? Math.max(...values) : null,
    breaches: values.filter(v => v >= LIMIT).length,
  };
}

export const formatValue = (value: number | null | undefined) => value == null ? "—" : value.toFixed(1);
export const formatTime = (timestamp: number) => new Date(timestamp).toISOString().slice(11, 19);
