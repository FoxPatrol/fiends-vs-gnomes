#!/usr/bin/env node
// Stop hook: format the session's edited files, then check the docs are fresh.
// One process reads the hook input once and runs both in order, the same way
// on every shell (bash, Git Bash, PowerShell).
import { stopResult } from "./docs_freshness.mjs";
import { formatEdits } from "./format_edits.mjs";
import { emit, loadEdits, readStdinJson } from "./lib.mjs";

const input = readStdinJson();
const edited = loadEdits(input.session_id);
if (edited.length) {
  try {
    formatEdits(edited);
  } catch {
    // formatting is best effort; never block on it
  }
  const result = stopResult(input, edited);
  if (result) emit(result);
}
