# Motion Lab — Effect UI

Native Effect UI (not React), using Effect 4.2.1, D3 and Motion. `Dashboard` is an Elm Architecture component: Schema-backed Model and messages, pure updates, a clock subscription and a media-query subscription. A scoped Mount owns each chart's SVG subtree, pointer/keyboard inspection and cancellable Motion animations; the framework owns the surrounding DOM. D3 calculates geometry, never measurement data.

Run from the root with `pnpm dev:effect`, or run `pnpm dev` here after workspace installation. Port 5174. The example uses simulated measurements only. Both apps contain identical baseline data model tests. Effect UI code is experimental and has not been typechecked or browser-tested in the authoring environment. See the [Effect UI docs](https://effect.website/docs/v4/api/effect/ui) and [Mount API](https://effect.website/docs/v4/api/effect/ui/Mount).

Motion animates the displayed time domain (240 ms), area opacity (250 ms) and comparison bar geometry (320 ms). Actual values are never tweened. Latest critical or missing measurements bypass animations. Reduced motion is tracked through the runtime. SVG mount work is interrupted and animations stopped on unmount. The viewport and crosshair are redrawn together; the example is designed for small streams, not validated clinical monitoring.
