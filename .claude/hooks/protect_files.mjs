#!/usr/bin/env node
// Deny Edit/Write on generated, pinned and secret files.
//
// PreToolUse on Edit|Write|MultiEdit|NotebookEdit. A denied call costs one short
// tool result, cheaper than undoing a wrong edit. Each reason says how the file
// should be changed instead. Bash is not checked, so codegen and package
// managers still work.
//
// Rules come from config.json `protect`: [{ "glob", "reason", "onlyExisting"? }].
// `onlyExisting: true` protects files that already exist (e.g. applied
// migrations) but lets new ones be created. `.env*` files other than
// `.env.example` are always protected.
import fs from "node:fs";
import path from "node:path";
import { ROOT, emit, isMain, loadConfig, matchesGlob, readStdinJson, relPath } from "./lib.mjs";

const ENV_REASON = "it holds local secrets. Ask the user to change it, or edit .env.example.";

export function reasonFor(rel) {
  const name = rel.split("/").pop();
  if ((name === ".env" || name.startsWith(".env.")) && name !== ".env.example") return ENV_REASON;
  for (const rule of loadConfig().protect || []) {
    if (!matchesGlob(rel, rule.glob)) continue;
    if (rule.onlyExisting && !fs.existsSync(path.join(ROOT, rel))) continue;
    return rule.reason;
  }
  return null;
}

if (isMain(import.meta.url)) {
  const input = readStdinJson();
  const toolInput = input.tool_input || {};
  const rel = relPath(toolInput.file_path || toolInput.notebook_path);
  const reason = rel && reasonFor(rel);
  if (reason) {
    emit({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: `${rel} is protected: ${reason}`,
      },
    });
  }
}
