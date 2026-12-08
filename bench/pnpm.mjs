import { extname } from "node:path";

export function pnpmCommand(entry, node, args) {
  if (!entry) throw new Error("Start this command with pnpm benchmark:windows.");
  // Standalone pnpm exposes its native executable, not a Node entry point.
  return extname(entry).toLowerCase() === ".exe"
    ? [entry, ...args]
    : [node, entry, ...args];
}
