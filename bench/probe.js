// The same probe runs in both release binaries. No benchmark code is in either web app.
(() => {
  if (window.top !== window) return;
  const frame = () => new Promise(requestAnimationFrame);
  const twoFrames = async () => { await frame(); await frame(); };
  const button = (label) => Array.from(document.querySelectorAll("button"))
    .find((el) => el.textContent.trim().endsWith(label) && !el.disabled);
  const waitFor = async (test, description) => {
    const deadline = performance.now() + 15_000;
    while (performance.now() < deadline) {
      const match = test();
      if (match) return match;
      await frame();
    }
    throw new Error(`Timed out: ${description}`);
  };
  const gallerySeed = () => Number(document.querySelector(".gallery-heading p")
    ?.textContent.match(/synthetic dataset (\d+)/)?.[1]);
  const checkVisible = () => {
    if (document.visibilityState !== "visible") throw new Error("Keep the benchmark window visible.");
  };
  const event = (name, payload) => window.__TAURI__.core.invoke("bench_event", { event: name, payload });
  const run = async () => {
    const invoke = window.__TAURI__.core.invoke;
    const pause = await waitFor(
      () => document.querySelectorAll(".gallery-svg").length === 16 && button("Pause"),
      "all 16 gallery SVGs and the Pause control"
    );
    checkVisible();
    const { updates: count, smoke } = await invoke("bench_settings");
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion && !smoke) {
      throw new Error("Enable Windows animation effects before measuring animation.");
    }
    if (gallerySeed() !== 1) throw new Error("Expected the gallery to start at seed 1.");
    pause.click();
    await waitFor(() => document.querySelector(".status-pill.paused"), "Pause applied");
    await twoFrames();
    // Includes a verified action and two frame callbacks; it is not first paint.
    await event("ready", {
      title: document.title,
      reducedMotion,
      userAgent: navigator.userAgent,
      viewport: [innerWidth, innerHeight, devicePixelRatio],
      galleryCount: document.querySelectorAll(".gallery-svg").length
    });

    await invoke("bench_wait_for_start");
    document.querySelector(".gallery").scrollIntoView({ block: "start", behavior: "instant" });
    await twoFrames();
    const updateFrames = [];
    for (let seed = 2; seed <= count + 1; seed++) {
      checkVisible();
      let previous = await frame();
      const start = previous;
      const update = button("Update all charts");
      if (!update) throw new Error("Missing Update all charts control.");
      update.click();
      const intervals = [];
      // 650 ms includes the full nominal 450 ms transition and UI processing.
      while (previous - start < 650) {
        const timestamp = await frame();
        intervals.push(timestamp - previous);
        previous = timestamp;
      }
      if (gallerySeed() !== seed) throw new Error(`Expected updated gallery seed ${seed}.`);
      updateFrames.push(intervals);
    }
    checkVisible();
    await event("complete", { finalSeed: gallerySeed(), updateFrames });
  };
  addEventListener("load", () => void run().catch((error) =>
    event("error", { message: String(error) }).catch(() => console.error(error))
  ), { once: true });
})();
