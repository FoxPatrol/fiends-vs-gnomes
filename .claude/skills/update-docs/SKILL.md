---
name: update-docs
description: Write or update the project docs in docs/ and INDEX.md. Use after changing code a doc covers, when the docs-freshness Stop hook reports a stale doc, when adding a new domain, or when the user asks to document something.
---

# Updating the docs

The docs are the project's shared memory, for people and agents. `INDEX.md` (repo root) maps every doc. Each doc in `docs/` explains one domain: what it does, how its pieces fit, and what the code alone doesn't tell you.

## Procedure

1. **Find the doc.** Look the domain up in `INDEX.md`. If a doc's `covers:` globs match the file you changed, that doc owns it.
2. **Read the doc, then the change.** Run `git diff` on the covered files, or use the file list the hook gave you.
3. **Edit only what the change affects.** Rewrite or delete sentences that are now wrong. Never leave a contradiction for later, and never just append a "changes" note.
4. **Nothing wrong?** If the change doesn't make anything in the doc wrong or missing (a rename inside a function, a style fix), update the doc's modified time so the freshness check passes: `touch docs/<file>.md`, or `node -e "const f='docs/<file>.md',t=new Date();require('fs').utimesSync(f,t,t)"` where `touch` doesn't exist.
5. **Keep INDEX.md in sync.** If the doc's `summary` changed, change its INDEX line to match. Add a line for every new doc and remove the line for a deleted one.
6. **Check.** Run `node .claude/hooks/docs_freshness.mjs --check`. It also fails when a doc names a path or symbol that no longer exists, and `--names` runs only that part.
7. **Report.** End your final message with one line per doc touched, each summary at most 10 words:
   ```
   Docs updated: docs/engine.md - removed stale split fallback note
   Docs checked: docs/frontend.md - no change needed
   ```

## When to create a new doc

Create one when a domain doesn't fit any existing doc's `covers:`, or when a doc grows past about 200 lines. Split it by sub-domain and move the `covers:` globs with the content. Name it in kebab-case after the domain (`docs/results-ui.md`), not after a file.

## Doc template

Every doc has this frontmatter and these sections, in this order. If a section is empty, keep the heading and write "None yet." so every doc has the same shape. The rules and traps come before the mechanism, so an agent that reads only the start of a long doc still sees them.

```markdown
---
title: <Domain name>
summary: "<one line saying what questions this doc answers; the same text as its INDEX.md line>"
covers:
  - <glob, repo-relative; `*` also matches `/`>
  - "!<glob to exclude>"
---

# <Domain name>

> <summary again>

## Purpose
What this domain does and why it exists, in 2 to 4 sentences. Say where it sits in the system.

## Invariants and contracts
Rules that must stay true, and what breaks if they don't (schemas shared with another domain, ordering, determinism).

## Gotchas
Traps, known bugs, half-built features and mismatches between domains. Mark each one as a bug, a limitation or not built yet.

## How it works
The mechanism: the flow through the pieces, in order. Explain how files connect, not what each line does. Use a numbered flow, a table or a small diagram.

## Key files
| Path / symbol | Role |
|---|---|
| `path/to/file.py::Symbol` | One line |

## Decisions
- YYYY-MM-DD: <what was chosen>, because <why>. Rejected: <alternative>.

## Related
- [Other doc](other.md): why to read it
```

## Writing rules

- **Explain, don't transcribe.** Write down what the code can't tell you: why, how the pieces connect, the contracts, the traps. Don't walk through code line by line, because that goes stale first.
- **Point to symbols, not line numbers.** Write `builder.py::GraphBuilder.build`, never `:42`.
- **Each fact lives in one place.** If another doc owns a fact, link to it instead of repeating it. AGENTS.md holds rules and commands, the docs hold knowledge, and INDEX holds one line per doc.
- **Write for both readers.** Use plain sentences and spell out project terms the first time. Keep it scannable, with short paragraphs and tables for anything list-shaped.
- **Separate what is from what is planned.** Describe the code as it is now. Planned work goes in the project's TODO or issue tracker. Flag a half-built feature under Gotchas.
- **Date your decisions.** Record a decision when one is made or uncovered. If the original reason is unknown, say so instead of guessing.
- **Keep `covers:` honest.** It drives the freshness check (`.claude/hooks/docs_freshness.mjs`). Too broad and every edit flags the doc. Too narrow and changes slip through.
