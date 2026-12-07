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
