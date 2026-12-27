// Shared helpers for the Claude Code hooks in this folder. No dependencies:
// runs on any Node >= 18, on Windows, WSL, Linux and macOS.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(process.env.CLAUDE_PROJECT_DIR || path.join(HERE, "..", ".."));
export const STORE = path.join(ROOT, ".claude", ".session-edits");

export function readStdinJson() {
  try {
    return JSON.parse(fs.readFileSync(0, "utf8"));
  } catch {
    return {};
  }
}

export function emit(obj) {
  process.stdout.write(JSON.stringify(obj));
}

export function loadConfig() {
  try {
    return JSON.parse(fs.readFileSync(path.join(HERE, "config.json"), "utf8"));
  } catch {
    return {};
  }
}

/** Repo-relative path with `/`, or null when the file is outside the repo. */
export function relPath(file) {
  if (!file) return null;
  const rel = path.relative(ROOT, path.resolve(ROOT, file));
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return null;
  return rel.split(path.sep).join("/");
}

const globCache = new Map();
/** `*` matches anything, `/` included; `?` matches one character. */
export function globToRegExp(glob) {
  if (!globCache.has(glob)) {
    const src = glob
      .split("")
      .map((c) => (c === "*" ? ".*" : c === "?" ? "." : c.replace(/[.+^${}()|[\]\\]/g, "\\$&")))
      .join("");
    globCache.set(glob, new RegExp(`^${src}$`));
  }
  return globCache.get(glob);
}

export function matchesGlob(rel, glob) {
  return globToRegExp(glob).test(rel);
}

/** True when `rel` matches an include pattern and no `!exclude` pattern. */
export function isCovered(rel, patterns) {
  const includes = patterns.filter((p) => !p.startsWith("!"));
  const excludes = patterns.filter((p) => p.startsWith("!")).map((p) => p.slice(1));
  return includes.some((p) => matchesGlob(rel, p)) && !excludes.some((p) => matchesGlob(rel, p));
}

/** Uncommitted paths (modified, staged, untracked, deleted), repo-relative. Throws outside git. */
export function changedFiles() {
  const out = execFileSync("git", ["status", "--porcelain=v1", "-z", "--untracked-files=all"], {
    cwd: ROOT,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
    maxBuffer: 64 * 1024 * 1024,
  });
  const entries = out.split("\0");
  const files = [];
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (!entry) continue;
    const status = entry.slice(0, 2);
    files.push(entry.slice(3));
    if (status.includes("R") || status.includes("C")) i++; // the rename's source path follows
  }
  return files;
}

function storeFile(sessionId) {
  return path.join(STORE, `${String(sessionId).replace(/[^\w-]/g, "")}.txt`);
}

/** Repo-relative paths this session edited, in first-edit order. */
export function loadEdits(sessionId) {
  if (!sessionId) return [];
  try {
    const lines = fs.readFileSync(storeFile(sessionId), "utf8").split(/\r?\n/).filter(Boolean);
    return [...new Set(lines)];
  } catch {
    return [];
  }
}

export function recordEdit(sessionId, rel) {
  fs.mkdirSync(STORE, { recursive: true });
  fs.appendFileSync(storeFile(sessionId), rel + "\n");
}

/** The `covers:` list from a doc's frontmatter, or null if it has none. */
export function readCovers(docPath) {
  const lines = fs.readFileSync(docPath, "utf8").split(/\r?\n/);
  if (lines[0]?.trim() !== "---") return null;
  const covers = [];
  let inCovers = false;
  for (const line of lines.slice(1)) {
    if (line.trim() === "---") break;
    if (line.startsWith("covers:")) {
      inCovers = true;
      continue;
    }
    if (!inCovers) continue;
    const item = line.trim();
    if (item.startsWith("- ")) covers.push(item.slice(2).trim().replace(/^["']|["']$/g, ""));
    else if (item && !line.startsWith(" ")) inCovers = false;
  }
  return covers.length ? covers : null;
}

export function docsLayout() {
  const cfg = loadConfig();
  const docsDir = cfg.docsDir || "docs";
  const index = cfg.index || "INDEX.md";
  return { docsDir, index, docsPath: path.join(ROOT, docsDir), indexPath: path.join(ROOT, index) };
}

/** [{ path (absolute), rel, covers }] for every doc in the docs folder. */
export function listDocs() {
  const { docsDir, docsPath } = docsLayout();
  let names = [];
  try {
    names = fs.readdirSync(docsPath).filter((f) => f.endsWith(".md")).sort();
  } catch {
    return [];
  }
  return names.map((name) => {
    const abs = path.join(docsPath, name);
    return { path: abs, rel: `${docsDir}/${name}`, covers: readCovers(abs) };
  });
}

export function isMain(metaUrl) {
  return process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(metaUrl);
}
