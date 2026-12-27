@AGENTS.md

## Claude Code only

At the start of every session, before your first reply, invoke the `caveman:caveman` skill once with the Skill tool, and talk and think in that style. Code, paths, commands and error names stay exact. The subagents carry the same rule in their own files.

Subagents are in `.claude/agents/` and run on Haiku, except **asset-maker**, which runs on Opus at medium effort. `CLAUDE_CODE_SUBAGENT_MODEL` in `.claude/settings.json` makes Haiku the default for any agent spawned without a model too.
