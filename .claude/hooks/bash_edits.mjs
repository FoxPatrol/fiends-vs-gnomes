#!/usr/bin/env node
// Record the files a Bash command changes, so the Stop hooks check them too.
//
// PreToolUse on Bash saves the size and mtime of every uncommitted file. The
// PostToolUse (or PostToolUseFailure) run compares again and records only the
// files that changed while the command ran, so the user's own edits before or
// after it are not recorded. Prints nothing and never fails.
//
// Known limits: a change made and committed inside one command is not seen, and
// neither is a file that a background command writes after it returns.
import fs from "node:fs";
import path from "node:path";
import { ROOT, STORE, changedFiles, readStdinJson, recordEdit } from "./lib.mjs";

/** Size and mtime of each uncommitted file: [mtimeMs, size], or null when deleted. */
function snapshot() {
  const state = {};
  for (const rel of changedFiles()) {
    try {
      const stat = fs.statSync(path.join(ROOT, rel));
      state[rel] = [stat.mtimeMs, stat.size];
    } catch {
      state[rel] = null;
    }
  }
  return state;
}

/** The store file for one Bash call. The id is cleaned the same way as session ids. */
function pendingFile(toolUseId) {
  return path.join(STORE, `bash-${String(toolUseId).replace(/[^\w-]/g, "")}.json`);
}

function sameState(a, b) {
  return a === b || (Array.isArray(a) && Array.isArray(b) && a[0] === b[0] && a[1] === b[1]);
}

const input = readStdinJson();
try {
  const file = input.tool_use_id ? pendingFile(input.tool_use_id) : null;
  if (file && input.hook_event_name === "PreToolUse") {
    fs.mkdirSync(STORE, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(snapshot()));
  } else if (file && fs.existsSync(file)) {
    const before = JSON.parse(fs.readFileSync(file, "utf8"));
    fs.unlinkSync(file);
    const after = snapshot();
    for (const rel of Object.keys(after)) {
      if (input.session_id && (!Object.hasOwn(before, rel) || !sameState(before[rel], after[rel]))) {
        recordEdit(input.session_id, rel);
      }
    }
  }
} catch {
  // never block a Bash call
}
