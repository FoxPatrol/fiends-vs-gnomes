#!/usr/bin/env node
// Flag docs that are older than the code they cover.
//
// Each doc lists the paths it covers in its frontmatter (`covers:`, globs where
// `*` also matches `/`, and `!glob` to exclude). A doc is stale when an
// uncommitted file it covers was modified after the doc was. INDEX.md must link
// every doc, and every doc it links must exist.
//
// As part of the Stop hook (stop.mjs) it checks only the files this session
// edited, so the user's own changes and other sessions' changes never block,
// and a turn with no edits costs nothing. On the first stop it blocks with
// instructions. If the docs are still stale on the follow-up stop, it only warns
// the user, so it can never loop.
//
// By hand (and for Codex, which has no hooks):
//   node .claude/hooks/docs_freshness.mjs --check
// prints the issues for every uncommitted change, whoever made it.
import fs from "node:fs";
import path from "node:path";
import { ROOT, changedFiles, docsLayout, isCovered, isMain, listDocs } from "./lib.mjs";

const MAX_FILES_LISTED = 10;

/** Issues for every uncommitted change, or only those in `edited` (a Set) if given. */
export function findIssues(edited = null) {
  const { docsDir, index, indexPath } = docsLayout();
  const isDocFile = (f) => f.startsWith(docsDir + "/") || f === index;
  let changed = changedFiles();
  const changedSet = new Set(changed);
  if (edited) changed = changed.filter((f) => edited.has(f));
  const codeChanges = changed.filter((f) => !isDocFile(f));
  // Structural checks only apply when this session touched the docs, so
  // another session's half-written doc never blocks.
  const docsTouched = !edited || changed.some(isDocFile);
  const indexText = fs.existsSync(indexPath) ? fs.readFileSync(indexPath, "utf8") : "";
  const issues = [];

  for (const doc of listDocs()) {
    if (docsTouched && !indexText.includes(doc.rel)) issues.push(`${doc.rel} is not linked from ${index}`);
    if (!doc.covers) {
      if (docsTouched) issues.push(`${doc.rel} has no \`covers:\` list in its frontmatter`);
      continue;
    }
    const docMtime = fs.statSync(doc.path).mtimeMs;
    const newer = [];
    for (const rel of codeChanges) {
      if (!isCovered(rel, doc.covers)) continue;
      const full = path.join(ROOT, rel);
      if (fs.existsSync(full)) {
        if (fs.statSync(full).mtimeMs > docMtime) newer.push(rel);
      } else if (!changedSet.has(doc.rel)) {
        newer.push(`${rel} (deleted)`);
      }
    }
    if (newer.length) {
      let shown = newer.slice(0, MAX_FILES_LISTED).join(", ");
      if (newer.length > MAX_FILES_LISTED) shown += ` and ${newer.length - MAX_FILES_LISTED} more`;
      issues.push(`${doc.rel} is older than changes to: ${shown}`);
    }
  }

  if (docsTouched) {
    const escaped = docsDir.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const linkRe = new RegExp(`(?<![\\w/.-])${escaped}/[\\w.-]+\\.md`, "g");
    for (const linked of [...new Set(indexText.match(linkRe) || [])].sort()) {
      if (!fs.existsSync(path.join(ROOT, linked))) issues.push(`${index} links ${linked}, which does not exist`);
    }
  }
  return issues;
}

/** Stop-hook result for this session's edits: null, or an object to emit. */
export function stopResult(hookInput, editedList) {
  if (!editedList.length) return null;
  let issues;
  try {
    issues = findIssues(new Set(editedList));
  } catch {
    return null; // not a git checkout, or git is missing
  }
  if (!issues.length) return null;
  const listed = issues.map((i) => `- ${i}`).join("\n");
  if (hookInput.stop_hook_active) return { systemMessage: `Docs may still be stale:\n${listed}` };
  const { index } = docsLayout();
  return {
    decision: "block",
    reason:
      "The docs are out of date with the code changed in this session:\n" +
      `${listed}\n\n` +
      "Before stopping, follow the update-docs skill (.claude/skills/update-docs/SKILL.md) " +
      "for each doc listed: fix the sections the change affects and delete anything now wrong. " +
      `If nothing in a doc is wrong, touch it instead. Keep ${index} in sync.\n` +
      "Then end your final message with one line per doc, each summary at most 10 words:\n" +
      "Docs updated: <doc> - <summary>\n" +
      "Docs checked: <doc> - no change needed",
  };
}

if (isMain(import.meta.url) && process.argv.includes("--check")) {
  try {
    const issues = findIssues();
    console.log(issues.length ? issues.join("\n") : "Docs are up to date.");
    process.exitCode = issues.length ? 1 : 0;
  } catch {
    console.log("Not a git checkout: nothing to check.");
  }
}
