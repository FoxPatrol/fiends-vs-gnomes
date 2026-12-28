#!/usr/bin/env node
// Record the files this session edits, so the Stop hooks check only those.
//
// PostToolUse on Edit|Write|MultiEdit|NotebookEdit. Subagent edits share the
// parent's session_id, so they are recorded too. Prints nothing, so it never
// adds to Claude's context. Edits made through Bash are recorded by bash_edits.mjs.
//
// `--prune` (SessionStart) deletes records older than PRUNE_DAYS, and the
// bash-*.json state files left behind by a Bash call that never reached its Post hook.
import fs from "node:fs";
import path from "node:path";
import { STORE, readStdinJson, recordEdit, relPath } from "./lib.mjs";

const PRUNE_DAYS = 7;

if (process.argv.includes("--prune")) {
  const cutoff = Date.now() - PRUNE_DAYS * 24 * 60 * 60 * 1000;
  try {
    for (const name of fs.readdirSync(STORE)) {
      const file = path.join(STORE, name);
      // bash-*.json is written by bash_edits.mjs; its Post hook deletes it, so only calls that were denied or interrupted leave one.
      const record = name.endsWith(".txt") || (name.startsWith("bash-") && name.endsWith(".json"));
      if (record && fs.statSync(file).mtimeMs < cutoff) fs.unlinkSync(file);
    }
  } catch {
    // no store yet
  }
} else {
  const input = readStdinJson();
  const toolInput = input.tool_input || {};
  const rel = relPath(toolInput.file_path || toolInput.notebook_path);
  if (input.session_id && rel) recordEdit(input.session_id, rel);
}
