# Motion Lab Windows A/B benchmark

Build and measure the existing React + Motion for React and Effect UI + standalone Motion demos in the **same Tauri release host**. This compares the two implemented stacks, not React vs Effect UI in isolation. The benchmark uses only local, synthetic data and builds portable executables, not installers.

## Run on your Windows PC

Use x64 Windows with [Tauri's Windows prerequisites](https://v2.tauri.app/start/prerequisites/#windows), including WebView2, Visual Studio C++ Build Tools, and Rust via rustup. Use Node.js **24.22.3** and pnpm **11.25.0** for parity with CI. The Rust toolchain is pinned in the repo. Use an interactive desktop with animation effects enabled and an unobstructed app window. Use the same display, DPI, refresh rate and power mode throughout; close other heavy apps.

From the repo root:

```powershell
pnpm install --frozen-lockfile
pnpm benchmark:windows
```

This does five launches per variant in alternating pair order, with a fresh WebView2 profile for each process, 60 seconds of idle time and eight gallery updates per launch. Allow about 12 minutes **after** the initial builds. Don't interact with the app during the run. It's a fresh process/profile benchmark, not a cold OS or disk-cache benchmark.

For a short functionality check: `pnpm benchmark:windows --smoke --runs 1 --idle-seconds 2 --updates 2`. Smoke mode allows reduced motion, labels the resulting report as smoke-only, and never requires changing the host’s accessibility settings. Use the normal command for performance measurements. For build-only: `pnpm benchmark:windows --build-only`. To reuse binaries from the same clean Git revision: `pnpm benchmark:windows --skip-build`.

## Read the results

The terminal prints per-run results and per-variant medians. `bench-results/run-*/report.json` includes the commit, host CPU/Windows version, WebView2 version, viewport/DPR, median and min/max across trials, and per-trial metrics. Neighboring JSON receipts retain raw frame intervals and per-process memory so the results can be checked independently.

| Metric | What the harness measures |
| --- | --- |
| Startup | Wall-clock milliseconds from just before launching the process until all 16 gallery SVGs exist, the Pause action takes effect, and two frame callbacks have elapsed. Includes IPC and launch overhead. Not first paint. |
| Idle private memory | Sum of Windows private bytes of the Tauri host and its WebView2 group while the simulated stream is paused. Private committed memory, not working-set RAM. Does not sum unrelated Edge processes. |
| Animation frame intervals | p95 and max of `requestAnimationFrame` intervals across equal 650 ms windows following successive gallery seed changes. Both variants click the same control and verify each new seed. Lower is smoother, but this measures frame callbacks, not compositor presentation or GPU frame times. |

One result inside the run-to-run spread is not a useful basis for picking a stack. The demos differ in SVG update and animation adapters despite using the same geometry and seeded gallery data. To isolate the frameworks, do a separate test with an identical renderer and animation adapter. Results from the hosted smoke runner only verify the harness; use a representative PC for performance decisions. There are no CI performance thresholds.

The run and its temporary WebView2 profiles are under the ignored `bench-results/` directory, which you can delete when you no longer need the artifacts.
