# Motion Lab

Two independent implementations of the same simulated activity-monitoring dashboard: React and Effect UI. Both use TypeScript, D3 scale/shape geometry, SVG and Motion. Simulated data only; not for clinical use.

| Application | Framework | Port |
| --- | --- | --- |
| [React](apps/react) | React + motion/react | 5173 |
| [Effect UI](apps/effect-ui) | effect/ui + standalone motion | 5174 |

## Run both

Requires Node.js 22.19+ and pnpm.

```sh
pnpm install
pnpm dev
```

Open http://localhost:5173 and http://localhost:5174 side by side. Alternatively run `pnpm dev:react` or `pnpm dev:effect`.

```sh
pnpm test
pnpm build
```

The React project is preserved under `apps/react`. Both examples use the same baseline data model and stylesheet, copied into each app so they remain standalone. Each has its own simulator and presentation adapter. Neither example requires a backend. The Effect UI API is experimental; its version is pinned. The new implementation has not been dependency-built or browser-tested in the authoring environment. No lockfile is fabricated; generate one on installation.

## Chart gallery

Both applications now contain the original monitoring dashboard (line, area, grouped bar and sparkline) plus 16 additional visualisations: horizontal bar, stacked bar, stacked area, step line, pie, donut, scatter, bubble, histogram, heatmap, radar, gauge, waterfall, box plot, energy spectrum and control chart.

Scroll to the gallery and select **Update all charts**. Both apps use identical deterministic seeded synthetic data, so clicking the button the same number of times gives matching data. The existing presentation-motion toggle and OS reduced-motion setting apply to the gallery. Dataset changes interpolate presentation geometry over 450 ms; the control chart instead snaps to exact values. During animation, plotted geometry can depict intermediate illustrative values, not observations; tooltips on marks where provided use the target dataset. This gallery is not a validated measurement display.

The shared-by-copy `src/gallery/geometry.ts` in each app uses D3 and generates typed SVG marks. React renders the marks declaratively; Effect UI uses a scoped Mount with standalone Motion and updates its own SVG subtree. Both cancel running animations on unmount or a subsequent update. The new gallery tests cover seeded data, interpolation, histogram boundaries, quartiles, waterfall totals and finite geometry for all 16 chart types; they require installed dependencies. These tests and production/browser builds have not been executed in the authoring environment.
