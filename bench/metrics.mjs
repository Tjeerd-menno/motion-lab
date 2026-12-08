export function percentile(values, p) {
  if (!values.length || !values.every(Number.isFinite) || !(p >= 0 && p <= 1)) {
    throw new Error("Cannot calculate percentile for invalid or empty samples.");
  }
  const ordered = [...values].sort((a, b) => a - b);
  return ordered[Math.max(0, Math.ceil(p * ordered.length) - 1)];
}

export function distribution(values) {
  const ordered = [...values].sort((a, b) => a - b);
  const mid = Math.floor(ordered.length / 2);
  const median = ordered.length % 2 ? ordered[mid] : (ordered[mid - 1] + ordered[mid]) / 2;
  return { min: percentile(values, 0), median, max: percentile(values, 1) };
}

export function trialMetrics({ launchAt, ready, memory, complete, expectedUpdates, expectedTitle }) {
  if (ready.data.title !== expectedTitle) {
    throw new Error(`Loaded the wrong frontend: expected "${expectedTitle}", got "${ready.data.title}".`);
  }
  const startupMs = ready.atUnixMs - launchAt;
  if (!Number.isFinite(startupMs) || startupMs < 0 || ready.data.galleryCount !== 16) {
    throw new Error("Startup receipt is invalid; expected a ready dashboard with 16 gallery charts.");
  }
  if (!memory.runtimeVersion || !memory.processes.some((p) => p.kind === "webview2") ||
      !memory.processes.some((p) => p.kind === "host") ||
      !memory.processes.every((p) => Number.isSafeInteger(p.privateBytes) && p.privateBytes > 0)) {
    throw new Error("Cannot identify the host and its WebView2 processes.");
  }
  const updates = complete.data.updateFrames;
  if (complete.data.finalSeed !== expectedUpdates + 1 || updates.length !== expectedUpdates ||
      !updates.every((sample) => sample.length >= 2 &&
        sample.every((n) => Number.isFinite(n) && n > 0) &&
        sample.reduce((sum, n) => sum + n, 0) >= 649)) {
    throw new Error("Incomplete animation sample; expected every seeded update and valid frame intervals.");
  }
  const frameIntervals = updates.flat();
  return {
    startupMs,
    idlePrivateMiB: memory.processes.reduce((sum, p) => sum + p.privateBytes, 0) / 2 ** 20,
    frameIntervalP95Ms: percentile(frameIntervals, 0.95),
    frameIntervalMaxMs: percentile(frameIntervals, 1),
    frameSamples: frameIntervals.length
  };
}
