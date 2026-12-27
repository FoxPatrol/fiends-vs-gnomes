#!/usr/bin/env node
// Record the files this session edits, so the Stop hooks check only those.
//
// PostToolUse on Edit|Write|MultiEdit|NotebookEdit. Subagent edits share the
// parent's session_id, so they are recorded too. Prints nothing, so it never
// adds to Claude's context. Edits made through Bash (sed, heredocs) are not seen.
//
// `--prune` (SessionStart) deletes records older than PRUNE_DAYS.
import fs from "node:fs";
import path from "node:path";
import { STORE, readStdinJson, recordEdit, relPath } from "./lib.mjs";

const PRUNE_DAYS = 7;

if (process.argv.includes("--prune")) {
  const cutoff = Date.now() - PRUNE_DAYS * 24 * 60 * 60 * 1000;
  try {
    for (const name of fs.readdirSync(STORE)) {
      const file = path.join(STORE, name);
      if (name.endsWith(".txt") && fs.statSync(file).mtimeMs < cutoff) fs.unlinkSync(file);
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
