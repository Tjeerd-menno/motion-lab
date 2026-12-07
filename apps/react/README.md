# Motion Lab — D3 + Motion dashboard

A complete standalone **React + TypeScript + Vite** demonstration of reusable SVG charts. The radiopharmaceutical monitoring scenario uses **simulated data only**. This is not a clinical application or a validated safety monitor.

## Run locally

Requires Node.js 22.12+ (or a compatible newer Node release) and npm or pnpm.

```bash
pnpm install
pnpm dev
```

Open the URL Vite prints (typically `http://localhost:5173`). For npm use `npm install` and `npm run dev` instead. No external API or credentials are required.

```bash
pnpm test
pnpm build
pnpm preview
```

The test script uses Node's built-in TypeScript stripping and test runner; it requires no third-party packages. Dependency ranges are intentionally specified in package.json rather than supplying a fabricated lockfile. Generate and commit a lockfile during installation.

## Features

- Live two-channel activity chart (simulated 1 Hz), line/area toggle, 30/60/120-second windows and independently selectable series.
- D3 UTC and linear scales, SVG grid and axes, threshold band, broken lines for null measurements.
- Motion-powered viewport scrolling and area opacity transition; no incompatible SVG path morphing on appended or removed samples.
- Hover/touch inspection plus keyboard navigation (focus chart, then left/right, Home/End, Escape). Displays actual stored values, including missing readings.
- Two KPI sparklines and a grouped mean/maximum bar chart with animated geometry and exact numerical labels.
- Pause/resume, single-step, reset, inject threshold violation and inject a missing reading.
- Explicit presentation-motion toggle and system reduced-motion preference.
- Bounded in-memory sample history, responsive dark dashboard and seven unit tests.

## Structure

```text
src/
  App.tsx                      Dashboard composition and controls
  main.tsx                     React entry point / MotionConfig
  styles.css                   Theme and responsive layout
  charts/
    TimeSeriesChart.tsx         Multi-series line / area chart
    ComparisonChart.tsx         Animated grouped bars and exact values
    Sparkline.tsx               Small trend visualisations
    useAnimatedWindow.ts        Numeric viewport tween with cancellation
  data/
    model.ts                   Pure sample types, simulation, queries, statistics
    useSimulator.ts             React data-source adapter
tests/model.test.mjs          Dependency-free unit tests
```

## Design

React owns the DOM and component lifecycle. D3 calculates geometry; it does not select or mutate DOM nodes. Motion controls presentation effects. The chart receives immutable samples, making the data source replaceable with a WebSocket, SSE, polling hook or other adapter.

```text
Simulator / external data source
            |
     Immutable samples
            |
        React state
        /         \
  D3 scales      Exact values / statistics
  and paths              |
        |                |
   React SVG        React HTML
        |
   Motion presentation
```

The data-source adapter uses a synthetic clock seeded from current UTC. Every new sample advances that clock by one second, including manually injected samples. Pausing freezes the clock. Manual steps can make simulated time advance faster than wall time. This is intentional and must not be used for real telemetry timestamps.

### Animation behavior

| Element | Duration | Approach |
|---|---:|---|
| Live time viewport | 240 ms | Motion numeric tween; D3 recomputes scales, paths, ticks and selection from the same viewport |
| Line/area switch | 250 ms | Area opacity transition, line remains visible |
| Statistical bars | 320 ms | Animated SVG rectangle geometry |
| Sparkline entry | 300 ms | Opacity |
| Toggle switch | 180 ms | Layout animation |
| Latest threshold or missing sample | Immediate | Viewport tween disabled |
| Reduced motion / motion disabled | Immediate | All presentation durations zero |

A live normal update can take up to 240 ms to scroll into view. Latest KPI values and numeric statistics always update directly. Critical or missing latest values bypass viewport animation and bar animation. The bar geometry is decorative; its numeric labels can temporarily differ from its animated height. For regulated or safety-relevant workflows, disable presentation motion until the display behavior is validated for the intended use.

### Data assumptions and limits

- All channels use MBq and a shared fixed range of 0–120 MBq, with an inclusive demo threshold of 80 MBq. These values are arbitrary and not clinical recommendations.
- Missing data is explicitly represented as `null`; it is never converted to zero. A `null` breaks the line. An irregular interval alone is not treated as missing by this demo. Real data needs timestamp-gap detection and a documented stale-data policy.
- The simulator requires strictly increasing timestamps and holds at most 240 records. There is no replay, durable storage, external communication, or alarm acknowledgement/latching.
- Straight lines visually connect samples. No new measurement values are generated by the rendering layer. Statistics and hover details are calculated from stored samples only.
- The viewport recomputes SVG geometry each animation frame. Suitable for this small sample; benchmark before using dozens of channels, long retention windows or higher update frequencies. Consider downsampling and Canvas when justified.
- Fixed dimensions in responsive SVG viewBoxes simplify the example. For a production mobile layout consider a ResizeObserver-based responsive plot and adaptive tick density.

## Validation performed

Seven pure data-model tests pass in Node.js 22.16.0. All TypeScript/TSX source files were checked for syntax using TypeScript's transpiler. A dependency-backed typecheck, Vite build and browser UI verification could not be completed in the authoring environment because DNS access to registry.npmjs.org was unavailable. Run `pnpm install` and `pnpm build` locally before relying on the example.

## References

- [Motion for React](https://motion.dev/docs/react)
- [Motion SVG animation](https://motion.dev/docs/react-svg-animation)
- [Motion animate](https://motion.dev/docs/animate)
- [D3 scales](https://d3js.org/d3-scale)
- [D3 shapes](https://d3js.org/d3-shape)
