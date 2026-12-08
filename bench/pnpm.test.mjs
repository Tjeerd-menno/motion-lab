import assert from "node:assert/strict";
import { test } from "node:test";
import { pnpmCommand } from "./pnpm.mjs";

const node = "C:/Program Files/nodejs/node.exe";
const args = ["exec", "tauri", "build", "--config", "config with spaces.json", "--", "--locked"];

test("starts standalone pnpm directly, preserving the path and argument boundaries", () => {
  const entry = String.raw`D:\pnpm store\node_modules\@pnpm\exe\pnpm.exe`;
  assert.deepEqual(pnpmCommand(entry, node, args), [entry, ...args]);
  assert.deepEqual(pnpmCommand("Pnpm.EXE", node, ["build"]), ["Pnpm.EXE", "build"]);
});

test("starts the JavaScript pnpm entry through Node", () => {
  const entry = "C:/pnpm home/node_modules/pnpm/bin/pnpm.cjs";
  assert.deepEqual(pnpmCommand(entry, node, args), [node, entry, ...args]);
});

test("explains how to start the benchmark when npm_execpath is missing", () => {
  assert.throws(() => pnpmCommand(undefined, node, args), /pnpm benchmark:windows/);
});

if (process.env.MOTION_LAB_EXPECT_NATIVE_PNPM === "1") {
  test("Windows smoke job is running under a real standalone pnpm executable", () => {
    assert.match(process.env.npm_execpath ?? "", /\.exe$/i);
  });
}
