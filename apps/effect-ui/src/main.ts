import { Effect, Layer } from "effect";
import { BrowserHost } from "effect/ui/html";
import { Dashboard } from "./Dashboard";
import "./styles.css";

const main = BrowserHost.mount(Dashboard, { start: Date.now() }, document.getElementById("app")!);
Layer.launch(main).pipe(Effect.runFork);
