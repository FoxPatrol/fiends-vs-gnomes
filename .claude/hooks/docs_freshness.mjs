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
// It also checks the names the docs (and INDEX.md, AGENTS.md, CLAUDE.md, the agent
// and skill rules, except the update-docs template) use: a backticked path must
// exist, and `path.ts::Name` or `Class.member` must appear in that file. The Stop
// hook checks names only in docs this session edited, or whose `covers:` match
// its edits.
//
// By hand:
//   node .claude/hooks/docs_freshness.mjs --check
// prints the issues for every uncommitted change, whoever made it, and the name issues.
//   node .claude/hooks/docs_freshness.mjs --names
// prints only the name issues.
import { execFileSync } from "node:child_process";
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

// Spans that name a path start with one of these folders. Spans with these
// characters are patterns or placeholders, so they are skipped.
const PATH_START = /^(src|test|tools|docs|art|maps)\/|^\.claude\//;
const PLACEHOLDER = /[<*{[]|\.\.\./;
const MEMBER_SPAN = /^([A-Za-z_]\w*)\.([A-Za-z_]\w*)(\(.*\))?$/;
const CLASS_LINE = /^\s*(?:export\s+(?:default\s+)?)?(?:abstract\s+)?class\s+([A-Za-z_]\w*)/;
// Words that may come before a member name on its line.
const MODIFIERS = "(?:(?:get|set|async|private|static|readonly)\\s+)*";

/**
 * Inline code spans and the lines of fenced blocks in a markdown text, dated
 * history bullets (`- 2026-12-28: ...`) left out. A history note says what was true on its date,
 * so a name it gives may be gone on purpose.
 */
function inlineSpans(text) {
  const spans = [];
  let fenced = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*```/.test(line)) {
      fenced = !fenced;
    } else if (fenced) {
      spans.push(line.trim());
    } else if (!/^- \d{4}-\d{2}-\d{2}/.test(line)) {
      for (const m of line.matchAll(/(?<!`)`([^`\n]+)`(?!`)/g)) spans.push(m[1].trim());
    }
  }
  return spans;
}

/** Repo-relative files whose names nameIssues checks. */
function nameFiles() {
  const entries = (rel) => {
    try {
      return fs.readdirSync(path.join(ROOT, rel), { withFileTypes: true });
    } catch {
      return [];
    }
  };
  const files = [
    ...listDocs().map((doc) => doc.rel),
    docsLayout().index,
    "AGENTS.md",
    "CLAUDE.md",
    ...entries(".claude/agents")
      .filter((e) => e.name.endsWith(".md"))
      .map((e) => `.claude/agents/${e.name}`),
    // The update-docs template names example paths on purpose, so it is not checked.
    ...entries(".claude/skills")
      .filter((e) => e.isDirectory() && e.name !== "update-docs")
      .map((e) => `.claude/skills/${e.name}/SKILL.md`),
  ];
  return [...new Set(files)].filter((rel) => fs.existsSync(path.join(ROOT, rel)));
}

/** Repo-relative .ts files under `dir`. */
function tsFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return tsFiles(full);
    return e.name.endsWith(".ts") ? [path.relative(ROOT, full).split(path.sep).join("/")] : [];
  });
}

/**
 * Names in the docs that no longer exist: a backticked path, a `path.ts::Name`
 * symbol, or a `Class.member`. Checks every name file, or only those in
 * `onlyFiles` (a Set) if given. Throws outside git when a bare file name needs git ls-files.
 */
export function nameIssues(onlyFiles = null) {
  const issues = [];
  const texts = new Map();
  const read = (rel) => {
    if (!texts.has(rel)) texts.set(rel, fs.readFileSync(path.join(ROOT, rel), "utf8"));
    return texts.get(rel);
  };
  const exists = (rel) => fs.existsSync(path.join(ROOT, rel));
  let classes = null;
  const classFiles = (name) => {
    if (!classes) {
      classes = new Map();
      for (const rel of tsFiles(path.join(ROOT, "src"))) {
        for (const line of read(rel).split("\n")) {
          const m = CLASS_LINE.exec(line);
          if (m) classes.set(m[1], [...(classes.get(m[1]) || []), rel]);
        }
      }
    }
    return classes.get(name) || [];
  };
  let tracked = null;
  const trackedNamed = (name) => {
    if (!tracked) {
      tracked = execFileSync("git", ["ls-files"], {
        cwd: ROOT,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
        maxBuffer: 64 * 1024 * 1024,
      }).split("\n");
    }
    return tracked.filter((f) => f.split("/").pop() === name && exists(f));
  };

  for (const doc of nameFiles()) {
    if (onlyFiles && !onlyFiles.has(doc)) continue;
    for (const span of inlineSpans(read(doc))) {
      // Every word counts, so a path inside a command is checked too.
      for (const head of span.split(/\s+/)) {
        const [rawPath, rawSymbol] = head.split("::");
        const file = rawPath.replace(/[.,;:!?)"'/]+$/, "");
        if (PATH_START.test(head) && !PLACEHOLDER.test(head) && !exists(file)) {
          issues.push(`${doc} names \`${file}\`, which does not exist`);
        }
        const symbol = rawSymbol?.replace(/[.,;:!?]+$/, "").replace(/\(.*$/, "");
        const name = symbol?.split(".").pop();
        if (name && /^\w+$/.test(name) && (!file.includes("/") || exists(file))) {
          const files = file.includes("/") ? [file] : trackedNamed(file);
          if (!files.length) {
            issues.push(`${doc} names \`${head}\`, which is not in any tracked file named ${file}`);
          } else if (!files.some((f) => new RegExp(`\\b${name}\\b`).test(read(f)))) {
            issues.push(`${doc} names \`${head}\`, which is not in ${files.join(", ")}`);
          }
        }
      }
      const member = MEMBER_SPAN.exec(span.replace(/[.,;:!?]+$/, ""));
      const owners = member ? classFiles(member[1]) : [];
      if (owners.length) {
        const memberRe = new RegExp(`^\\s*${MODIFIERS}${member[2]}\\b`, "m");
        if (!owners.some((f) => memberRe.test(read(f)))) {
          issues.push(`${doc} names \`${member[1]}.${member[2]}\`, which is not in ${owners.join(", ")}`);
        }
      }
    }
  }
  return issues;
}

/** Stop-hook result for this session's edits: null, or an object to emit. */
export function stopResult(hookInput, editedList) {
  if (!editedList.length) return null;
  let issues;
  try {
    // Names are checked in the docs this session edited, and in docs whose covers: match its edits.
    const scope = new Set(editedList);
    for (const doc of listDocs()) {
      if (doc.covers && editedList.some((f) => isCovered(f, doc.covers))) scope.add(doc.rel);
    }
    issues = [...findIssues(new Set(editedList)), ...nameIssues(scope)];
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

if (isMain(import.meta.url) && process.argv.includes("--names")) {
  try {
    const issues = nameIssues();
    console.log(issues.length ? issues.join("\n") : "All names in the docs exist.");
    process.exitCode = issues.length ? 1 : 0;
  } catch {
    console.log("Not a git checkout: nothing to check.");
  }
} else if (isMain(import.meta.url) && process.argv.includes("--check")) {
  try {
    const issues = [...findIssues(), ...nameIssues()];
    console.log(issues.length ? issues.join("\n") : "Docs are up to date.");
    process.exitCode = issues.length ? 1 : 0;
  } catch {
    console.log("Not a git checkout: nothing to check.");
  }
}
