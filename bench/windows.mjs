import { spawn, spawnSync } from "node:child_process";
import { createWriteStream } from "node:fs";
import { access, copyFile, mkdir, mkdtemp, readFile, writeFile } from "node:fs/promises";
import { arch, cpus, release, totalmem } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { distribution, trialMetrics } from "./metrics.mjs";
import { pnpmCommand } from "./pnpm.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const variants = ["react", "effect-ui"];
const titles = { react: "Motion Lab | D3 + Motion", "effect-ui": "Motion Lab | Effect UI" };
const benchDir = join(root, "bench-results");
const binDir = join(benchDir, "bin");
const imageName = "motion-lab-bench.exe";
const executable = (variant) => join(binDir, variant, imageName);

function integer(value, key, min, max) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < min || n > max) {
    throw new Error(`--${key} must be an integer from ${min} to ${max}.`);
  }
  return n;
}
function checked(program, args, options = {}) {
  const run = spawnSync(program, args, { cwd: root, encoding: "utf8", ...options });
  if (run.error) throw run.error;
  if (run.status !== 0) throw new Error(`${program} ${args[0]} failed: ${run.stderr ?? run.signal ?? run.status}`);
  return run.stdout?.trim();
}
function pnpm(args, env = process.env) {
  const [program, ...commandArgs] = pnpmCommand(process.env.npm_execpath, process.execPath, args);
  checked(program, commandArgs, { stdio: "inherit", env });
}
async function receipt(dir, file, child, phaseTimeout) {
  const deadline = performance.now() + phaseTimeout;
  while (performance.now() < deadline) {
    if (child.error) throw child.error;
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`App exited before ${file}: ${child.exitCode ?? child.signalCode} (see ${dir}).`);
    }
    const error = await readFile(join(dir, "error.json"), "utf8").catch((e) => {
      if (e.code !== "ENOENT") throw e;
    });
    if (error) throw new Error(`${JSON.parse(error).data.message} (see ${dir}).`);
    try { return JSON.parse(await readFile(join(dir, file), "utf8")); }
    catch (e) { if (e.code !== "ENOENT") throw e; }
    await delay(25);
  }
  throw new Error(`Timed out waiting for ${file} (see ${dir}).`);
}
async function runTrial(variant, suiteDir, idleSeconds, updates, smoke) {
  const dir = await mkdtemp(join(suiteDir, `${variant}-`));
  const profile = join(dir, "webview");
  const env = {
    ...process.env,
    MOTION_LAB_TRIAL_DIR: dir,
    MOTION_LAB_UPDATES: String(updates),
    MOTION_LAB_SMOKE: smoke ? "1" : "0",
    WEBVIEW2_USER_DATA_FOLDER: profile
  };
  const stdout = createWriteStream(join(dir, "app.stdout.log"));
  const stderr = createWriteStream(join(dir, "app.stderr.log"));
  const launchAt = Date.now();
  const child = spawn(executable(variant), [], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
  child.once("error", (e) => { child.error = e; });
  child.stdout.pipe(stdout);
  child.stderr.pipe(stderr);
  try {
    const ready = await receipt(dir, "ready.json", child, 45_000);
    await delay(idleSeconds * 1000);
    const memory = JSON.parse(checked("powershell.exe", ["-NoLogo", "-NoProfile", "-NonInteractive",
      "-Command", await readFile(join(root, "bench", "snapshot.ps1"), "utf8")], {
      env: { ...process.env, MOTION_LAB_HOST_PID: String(child.pid), MOTION_LAB_PROFILE: profile },
      timeout: 20_000
    }));
    await writeFile(join(dir, "memory.json"), JSON.stringify(memory, null, 2));
    await writeFile(join(dir, "start"), "");
    const complete = await receipt(dir, "complete.json", child, updates * 2000 + 15_000);
    const metrics = trialMetrics({ launchAt, ready, memory, complete, expectedUpdates: updates, expectedTitle: titles[variant] });
    const row = { variant, dir, launchAt, ready: ready.data, runtimeVersion: memory.runtimeVersion, ...metrics };
    await writeFile(join(dir, "trial.json"), JSON.stringify(row, null, 2));
    console.log(`${variant}: ${metrics.startupMs} ms startup, ${metrics.idlePrivateMiB.toFixed(1)} MiB private, ${metrics.frameIntervalP95Ms.toFixed(2)} ms p95 frame interval`);
    return row;
  } finally {
    if (child.pid && child.exitCode === null && child.signalCode === null) {
      spawnSync("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore", timeout: 5000 });
      child.kill();
    }
  }
}

async function main() {
  const { values } = parseArgs({ options: {
    runs: { type: "string", default: "5" },
    "idle-seconds": { type: "string", default: "60" },
    updates: { type: "string", default: "8" },
    smoke: { type: "boolean" },
    "skip-build": { type: "boolean" },
    "build-only": { type: "boolean" },
    help: { type: "boolean" }
  } });
  if (values.help) {
    console.log("pnpm benchmark:windows [--runs 5] [--idle-seconds 60] [--updates 8] [--smoke] [--build-only | --skip-build]");
    return;
  }
  if (process.platform !== "win32" || arch() !== "x64") {
    throw new Error("The native benchmark requires an x64 Windows desktop session.");
  }
  if (values["skip-build"] && values["build-only"]) throw new Error("Choose --skip-build or --build-only.");
  const runs = integer(values.runs, "runs", 1, 30);
  const idleSeconds = integer(values["idle-seconds"], "idle-seconds", 1, 300);
  const updates = integer(values.updates, "updates", 1, 30);
  const commit = checked("git", ["rev-parse", "HEAD"]);
  const dirty = Boolean(checked("git", ["status", "--porcelain"]));
  const cargoTarget = join(benchDir, "cargo-target");
  if (!values["skip-build"]) {
    await mkdir(binDir, { recursive: true });
    pnpm(["build"]);
    for (const variant of variants) {
      const args = ["exec", "tauri", "build", "--no-bundle", "--target", "x86_64-pc-windows-msvc"];
      if (variant === "effect-ui") args.push("--config", "src-tauri/effect-ui.conf.json");
      args.push("--", "--locked");
      pnpm(args, { ...process.env, CARGO_TARGET_DIR: cargoTarget });
      await mkdir(join(binDir, variant), { recursive: true });
      await copyFile(join(cargoTarget, "x86_64-pc-windows-msvc", "release", imageName), executable(variant));
    }
    await writeFile(join(binDir, "build.json"), JSON.stringify({ commit, dirty, node: process.version }, null, 2));
    if (values["build-only"]) return;
  }
  const build = JSON.parse(await readFile(join(binDir, "build.json"), "utf8"));
  if (values["skip-build"] && (build.commit !== commit || build.dirty || dirty)) {
    throw new Error("Rebuild on this clean commit before using --skip-build.");
  }
  await Promise.all(variants.map((variant) => access(executable(variant))));
  const suiteDir = await mkdtemp(join(benchDir, "run-"));
  console.log(`Run directory: ${suiteDir}`);
  const smoke = Boolean(values.smoke);
  if (smoke) console.log("Smoke run only: do not use these numbers for performance comparisons.");
  const trials = [];
  for (let pair = 0; pair < runs; pair++) {
    for (const variant of pair % 2 ? [...variants].reverse() : variants) {
      trials.push(await runTrial(variant, suiteDir, idleSeconds, updates, smoke));
    }
  }
  const environmentKey = (row) => JSON.stringify([row.runtimeVersion, row.ready.viewport, row.ready.userAgent, row.ready.reducedMotion]);
  if (trials.some((row) => environmentKey(row) !== environmentKey(trials[0]))) {
    throw new Error("WebView2 version, viewport, DPI or motion preference changed; do not compare this suite.");
  }
  const summary = Object.fromEntries(variants.map((variant) => {
    const rows = trials.filter((row) => row.variant === variant);
    const metrics = ["startupMs", "idlePrivateMiB", "frameIntervalP95Ms", "frameIntervalMaxMs"];
    return [variant, Object.fromEntries(metrics.map((metric) => [
      metric, distribution(rows.map((row) => row[metric]))
    ]))];
  }));
  const report = {
    build, windowsRelease: release(), cpu: cpus()[0]?.model, systemRamBytes: totalmem(),
    webview2Version: trials[0].runtimeVersion, viewport: trials[0].ready.viewport,
    smoke, reducedMotion: trials[0].ready.reducedMotion,
    runsPerVariant: runs, idleSeconds, updates, summary, trials
  };
  const reportPath = join(suiteDir, "report.json");
  await writeFile(reportPath, JSON.stringify(report, null, 2));
  console.table(Object.fromEntries(variants.map((v) => [v, Object.fromEntries(
    Object.entries(summary[v]).map(([k, x]) => [k, Number(x.median.toFixed(2))])
  )])));
  console.log(`Report: ${reportPath}`);
}
main().catch((error) => { console.error(error.message); process.exitCode = 1; });
