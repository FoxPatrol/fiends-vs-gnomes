@AGENTS.md

# Claude Code

At the start of every session, before your first reply, invoke the `caveman:caveman` skill once with the Skill tool, and talk and think in that style. Code, paths, commands and error text stay exact.

## Subagents

The main session is the orchestrator: it plans, makes design decisions, writes the test case lists and reviews results. The agents in `.claude/agents/` do the rest. Do small work inline (a few lines in one known file, or git status, add, commit and push), because delegating it costs more than it saves.

- **scout**: find files, functions and call sites before planning, instead of reading many files yourself. Give it the path of the doc that owns the domain.
- **implementer**: build one planned slice. Give it the target files, the exact change, the new names and text, and the check to run.
- **test-writer**: write test cases you have already planned: the happy path, the important failures and the branch values. Give it the source files and that list.
- **test-runner**: run tests, builds and type checks. Don't run test suites yourself.
- **ponytail-reviewer**: review one finished slice. Give it the slice's files and what the slice was meant to do.
- **asset-maker**: make one 3D asset in Blender from an image. Its description lists what to give it. If the user gave no image, or it returns `NEEDS IMAGE`, ask the user, and never pick or draw one yourself. The user judges the result in the asset world, so skip the other agents for its builders.

Agents run on Haiku at high effort, except asset-maker (Opus at medium effort, because shaping a model needs a better eye). When no agent above fits, use a general-purpose agent with `model: "haiku"` and `effort: "high"`. Never use the main session's model.

## Working in slices

Plan big work as a list of slices that each fit one agent run in about 100k tokens (15 to 20 files read in part, the edits and one check run), because usage above that costs about 5x. Split by layer or by a part a reviewer can judge alone, never by line count. A small feature is one slice.

Write each slice so the agent doesn't have to rediscover what you know: the goal in one sentence, the exact files and symbols, the new names and text, what to leave alone, the check to run, and how it is known to be done.

Finish each slice before the next, one agent at a time on the same files:

1. **implementer** builds it.
2. **test-writer** adds your cases, if the slice adds logic that needs tests.
3. **test-runner** runs the tests that reach it.
4. **ponytail-reviewer** reviews it, applies trivial fixes and reports the rest.
5. A **fresh** implementer fixes the findings you accept, then the test-runner runs again.

Review every code change this way, even one built in one pass. Skip the review, without asking, for git actions, summaries and changes that touch no code (docs, agent rules, memory).

If a report starts with `PARTIAL`, the slice was too big. Give a **fresh** agent the files, line numbers and what is left. Don't resume the old one, which would carry its full context forward.

## Hooks

The hooks in `.claude/settings.json` deny edits to protected files (`.claude/hooks/config.json`, with the way to change each file instead), show the session's cost, and block stopping while a doc is older than the code it covers. The docs check sees edits made with Bash too, but the protection of files does not, so **edit with Edit or Write, not with Bash** (sed or heredocs). A doc that names a path or symbol that is gone also blocks, and fails `npm test`.
