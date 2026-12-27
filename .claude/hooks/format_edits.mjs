#!/usr/bin/env node
// Run the configured formatters on the files this session edited.
//
// Called by stop.mjs before the docs check. Silent: it never blocks and never
// reports lint errors, so it adds no turns. Formatting at Stop instead of after
// each edit keeps files from changing under Claude mid-turn, which would make
// its next Edit of the same file miss and cost a re-read.
//
// Rules come from config.json `format`: [{ "glob", "cwd", "command": [...] }].
// The edited files that match `glob`, relative to `cwd`, are appended to
// `command`. A doc that was up to date with a file before formatting is touched
// afterwards, so a whitespace-only rewrite doesn't make the docs look stale.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { ROOT, changedFiles, isCovered, listDocs, loadConfig, matchesGlob } from "./lib.mjs";

const TIMEOUT_MS = 45_000;
const IS_WINDOWS = process.platform === "win32";

function quoteForCmd(arg) {
  return /[\s"&|<>^()]/.test(arg) ? `"${arg.replace(/"/g, '""')}"` : arg;
}

function run(command, args, cwd) {
  const options = { cwd, stdio: "ignore", timeout: TIMEOUT_MS };
  if (IS_WINDOWS) {
    // npx/npm/eslint are .cmd shims on Windows, which need a shell. Pass one
    // quoted command line (an args array with shell: true is deprecated).
    spawnSync([command, ...args].map(quoteForCmd).join(" "), { ...options, shell: true });
  } else {
    spawnSync(command, args, options);
  }
}

const mtime = (rel) => fs.statSync(path.join(ROOT, rel)).mtimeMs;

export function formatEdits(editedList) {
  const rules = loadConfig().format || [];
  if (!rules.length || !editedList.length) return;
  let uncommitted;
  try {
    uncommitted = new Set(changedFiles());
  } catch {
    return;
  }
  const docs = listDocs().filter((d) => d.covers);

  for (const rule of rules) {
    const targets = editedList.filter(
      (f) => matchesGlob(f, rule.glob) && uncommitted.has(f) && fs.existsSync(path.join(ROOT, f)),
    );
    if (!targets.length || !rule.command?.length) continue;
    const before = Object.fromEntries(targets.map((f) => [f, mtime(f)]));
    const fresh = docs.filter((d) =>
      targets.some((f) => isCovered(f, d.covers) && fs.statSync(d.path).mtimeMs >= before[f]),
    );
    const cwd = path.join(ROOT, rule.cwd || ".");
    const rels = targets.map((f) => path.relative(cwd, path.join(ROOT, f)).split(path.sep).join("/"));
    const [command, ...args] = rule.command;
    run(command, [...args, ...rels], cwd);

    const rewritten = targets.filter((f) => fs.existsSync(path.join(ROOT, f)) && mtime(f) !== before[f]);
    const now = new Date();
    for (const d of fresh) {
      if (rewritten.some((f) => isCovered(f, d.covers))) fs.utimesSync(d.path, now, now);
    }
  }
}
