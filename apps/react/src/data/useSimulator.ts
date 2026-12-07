import { useCallback, useEffect, useState } from "react";
import { appendSample, seedSamples, simulateSample } from "./model";
import type { SampleKind } from "./model";

export function useSimulator() {
  const [history, setHistory] = useState(() => seedSamples(Date.now()));
  const [running, setRunning] = useState(true);

  const add = useCallback((kind: SampleKind = "normal") => {
    // Capture randomness outside the React state updater (which must be pure).
    const randomA = Math.random();
    const randomB = Math.random();
    setHistory(previous => {
      const timestamp = previous[previous.length - 1].timestamp + 1000;
      let i = 0;
      return appendSample(previous, simulateSample(timestamp, kind, () => i++ === 0 ? randomA : randomB));
    });
  }, []);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => add(), 1000);
    return () => window.clearInterval(timer);
  }, [running, add]);

  const reset = useCallback(() => setHistory(seedSamples(Date.now())), []);
  return { history, running, setRunning, add, reset };
}
