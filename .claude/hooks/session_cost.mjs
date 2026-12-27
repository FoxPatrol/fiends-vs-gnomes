#!/usr/bin/env node
// Summarize the session's token usage and cost per agent, and what it saved.
//
// Stop hook: reads the hook JSON on stdin and prints a `systemMessage`, which
// the user sees and which never enters Claude's context. By hand:
//   node .claude/hooks/session_cost.mjs <transcript.jsonl>
//
// "Saved" compares the real cost with running every request on the baseline
// model: config.json `costBaseline`, or else the orchestrator's own model.
// Prices can be overridden or extended in config.json `prices`:
//   { "<model id prefix>": [input, output, cacheRead] }  (USD per million tokens)
import fs from "node:fs";
import path from "node:path";
import { emit, loadConfig, readStdinJson } from "./lib.mjs";

// USD per million tokens: [input, output, cache_read]. Cache writes are priced
// from input: 1.25x for the 5-minute TTL, 2x for the 1-hour TTL.
const DEFAULT_PRICES = {
  "claude-fable-5-2": [8.0, 40.0, 0.2],
  "claude-fable-5-1": [10.0, 50.0, 0.25],
  "claude-opus-5-6": [4.0, 20.0, 0.2],
  "claude-sonnet-5-5": [2.0, 10.0, 0.2],
  "claude-haiku-5-5": [0.1, 0.5, 0.01],
};
// Haiku 5.5 prompts over 100K tokens are billed at a higher tier.
const HAIKU_LONG = [0.5, 2.5, 0.05];
const HAIKU_LONG_THRESHOLD = 100_000;
const CACHE_WRITE_5M = 1.25;
const CACHE_WRITE_1H = 2.0;

const config = loadConfig();
const PRICES = { ...DEFAULT_PRICES, ...(config.prices || {}) };

function priceFor(model, promptTokens) {
  // Longest matching prefix wins, so a more specific override beats a general one.
  const key = Object.keys(PRICES)
    .filter((k) => model.startsWith(k))
    .sort((a, b) => b.length - a.length)[0];
  if (!key) return null;
  if (key === "claude-haiku-5-5" && promptTokens > HAIKU_LONG_THRESHOLD)
    return HAIKU_LONG;
  return PRICES[key];
}

function cost(model, u) {
  const prompt = u.input + u.cacheRead + u.cacheWrite5m + u.cacheWrite1h;
  const p = priceFor(model, prompt);
  if (!p) return null;
  const [inp, out, read] = p;
  return (
    (u.input * inp +
      u.output * out +
      u.cacheRead * read +
      u.cacheWrite5m * inp * CACHE_WRITE_5M +
      u.cacheWrite1h * inp * CACHE_WRITE_1H) /
    1e6
  );
}

function usageOf(msg) {
  const u = msg.usage || {};
  const cc = u.cache_creation || {};
  const writeTotal = u.cache_creation_input_tokens || 0;
  const w1h = cc.ephemeral_1h_input_tokens || 0;
  const w5m = cc.ephemeral_5m_input_tokens ?? writeTotal - w1h;
  return {
    input: u.input_tokens || 0,
    output: u.output_tokens || 0,
    cacheRead: u.cache_read_input_tokens || 0,
    cacheWrite5m: w5m || 0,
    cacheWrite1h: w1h,
  };
}

function* readJsonl(file) {
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    return;
  }
  for (const line of text.split("\n")) {
    if (!line.trim()) continue;
    try {
      yield JSON.parse(line);
    } catch {
      // partial line while the transcript is being written
    }
  }
}

function walkJsonl(dir) {
  const out = [];
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkJsonl(full));
    else if (e.name.endsWith(".jsonl")) out.push(full);
  }
  return out.sort();
}

/** agentId -> subagent_type, from the Agent tool calls in the main transcript. */
function agentTypesFromMain(mainPath) {
  const toolInputs = {};
  const mapping = {};
  for (const rec of readJsonl(mainPath)) {
    const content = rec.message?.content;
    if (!Array.isArray(content)) continue;
    for (const block of content) {
      if (
        block?.type === "tool_use" &&
        (block.name === "Agent" || block.name === "Task")
      ) {
        toolInputs[block.id] = block.input || {};
      }
      if (block?.type === "tool_result") {
        const res = rec.toolUseResult;
        if (res && typeof res === "object" && res.agentId) {
          mapping[res.agentId] =
            toolInputs[block.tool_use_id]?.subagent_type || "general-purpose";
        }
      }
    }
  }
  return mapping;
}

function subagentLabel(file, idToType) {
  const stem = path.basename(file, ".jsonl");
  const agentId = stem.startsWith("agent-")
    ? stem.slice("agent-".length)
    : stem;
  try {
    const meta = JSON.parse(
      fs.readFileSync(
        path.join(path.dirname(file), `${stem}.meta.json`),
        "utf8",
      ),
    );
    const label = meta.agentType || meta.subagent_type || meta.name;
    if (label) return label;
  } catch {
    // no meta file
  }
  if (idToType[agentId]) return idToType[agentId];
  for (const rec of readJsonl(file)) {
    const label = rec.agentType || rec.subagentType;
    if (label) return label;
    if (idToType[rec.agentId]) return idToType[rec.agentId];
  }
  return `subagent ${agentId.slice(0, 8)}`;
}

function collect(mainPath) {
  // "label\0model" -> Map(messageId -> usage). Keyed by message id because one
  // API response is written as several transcript records with the same usage.
  const rows = new Map();
  const idToType = agentTypesFromMain(mainPath);
  const add = (label, rec) => {
    if (rec.type !== "assistant") return;
    const msg = rec.message || {};
    if (!msg.model || msg.model === "<synthetic>" || !msg.usage) return;
    const key = `${label}\0${msg.model}`;
    if (!rows.has(key)) rows.set(key, new Map());
    rows.get(key).set(msg.id || rec.requestId || rec.uuid, usageOf(msg));
  };
  for (const rec of readJsonl(mainPath))
    add(rec.isSidechain ? "subagent (sidechain)" : "orchestrator", rec);
  for (const file of walkJsonl(mainPath.slice(0, -".jsonl".length))) {
    const label = subagentLabel(file, idToType);
    for (const rec of readJsonl(file)) add(label, rec);
  }
  return rows;
}

function pickBaseline(rows) {
  if (config.costBaseline) return config.costBaseline;
  let best = null;
  let bestCount = -1;
  for (const [key, msgs] of rows) {
    const [label, model] = key.split("\0");
    if (label === "orchestrator" && msgs.size > bestCount)
      [best, bestCount] = [model, msgs.size];
  }
  return best;
}

const fmtCost = (c) =>
  c === null ? "n/a" : c > 0 && c < 0.005 ? "<$0.01" : `$${c.toFixed(2)}`;
function fmtTokens(n) {
  for (const [div, suffix] of [
    [1e9, "B"],
    [1e6, "M"],
    [1e3, "k"],
  ])
    if (n >= div) return `${(n / div).toFixed(1)}${suffix}`;
  return String(n);
}

function render(rows) {
  const baseline = pickBaseline(rows);
  const out = [];
  for (const [key, msgs] of rows) {
    const [label, model] = key.split("\0");
    const total = {
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite5m: 0,
      cacheWrite1h: 0,
    };
    let c = 0;
    let base = 0;
    for (const u of msgs.values()) {
      for (const k of Object.keys(total)) total[k] += u[k];
      const mc = cost(model, u);
      c = c === null || mc === null ? null : c + mc;
      const bc = baseline ? cost(baseline, u) : null;
      base = base === null || bc === null ? null : base + bc;
    }
    out.push({ label, model, total, c, base });
  }
  // Cost is summed per request, because the Haiku long-prompt tier depends on
  // each request's prompt size, not the agent's total.
  out.sort(
    (a, b) =>
      (a.label !== "orchestrator") - (b.label !== "orchestrator") ||
      a.label.localeCompare(b.label),
  );

  // One short line per agent: the message is shown in a proportional font.
  const lines = [];
  let sum = 0;
  let baseSum = 0;
  let baseKnown = true;
  let usedAgents = false;
  for (const { label, model, total, c, base } of out) {
    const hit = total.cacheRead;
    const miss = Object.values(total).reduce((a, b) => a + b, 0) - hit;
    const name = label[0].toUpperCase() + label.slice(1);
    lines.push(
      `${name} (${model.replace("claude-", "")}) cost: ${fmtCost(c)}, ${fmtTokens(miss)}/${fmtTokens(hit)} (miss/hit) tokens`,
    );
    if (c === null) continue;
    sum += c;
    if (base === null) baseKnown = false;
    else baseSum += base;
    usedAgents ||= label !== "orchestrator";
  }
  if (usedAgents && baseKnown && baseSum > 0) {
    const saved = baseSum - sum;
    lines.push(
      `Session cost was ${fmtCost(sum)} (saved ${fmtCost(saved)}, ${Math.round((saved / baseSum) * 100)}%). ` +
        `All ${baseline.replace("claude-", "")} would have cost ${fmtCost(baseSum)}.`,
    );
  } else {
    lines.push(
      `Session cost was ${fmtCost(sum)}${usedAgents ? "" : " (no agents used yet)"}.`,
    );
  }
  return lines.join("\n");
}

const argPath = process.argv[2];
const transcript = argPath || readStdinJson().transcript_path;
if (transcript && fs.existsSync(transcript)) {
  const text = render(collect(transcript));
  if (argPath) console.log(text);
  else emit({ systemMessage: text });
}
