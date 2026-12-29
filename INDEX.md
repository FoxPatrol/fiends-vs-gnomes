# Index

Map of the project's docs. Start here when you need to know how something works, then open the one doc that owns it. Each line is that doc's `summary`. Keep this file in sync with the `update-docs` skill (`.claude/skills/update-docs/SKILL.md`).

| Doc | What it answers |
|---|---|
| [docs/recipes.md](docs/recipes.md) | Which files to touch, in order, to add a spell, building, item, command action or snapshot field |
| [docs/simulation.md](docs/simulation.md) | How a match is simulated: ticks, commands, movement, combat, economy, vision, bots and shared balance data |
| [docs/rendering.md](docs/rendering.md) | How the 3D board draws snapshots: models, animation, terrain, fog, effects and placement previews |
| [docs/client-ui.md](docs/client-ui.md) | How the solo menu, HUD, input and styling work in the browser |
| [docs/lobby.md](docs/lobby.md) | How the browser joins a room: lobby, chat, tickets, reconnect, guest page and name escaping |
| [docs/sound.md](docs/sound.md) | How sound cues and music are loaded, triggered and mixed |
| [docs/server-and-rooms.md](docs/server-and-rooms.md) | How the server hosts games: HTTP, WebSocket, rooms, seats, reconnects, public invites and Docker |
| [docs/maps.md](docs/maps.md) | How maps are generated, checked and loaded |
| [docs/art.md](docs/art.md) | How 3D models, icons and logos are made, checked and brought into the game |
| [docs/testing.md](docs/testing.md) | How the game is tested: unit tests, seeded bot matches, browser suites and their traps |

Design documents (what the game should be):
- `game-design.md`: the rules of the game
- `balance.md`: every gameplay number, mirrored in `src/shared/balance.ts`
- `maps.md`: the rules every map follows, with pictures
- `research.md`: what was learned from the source map
- `suggestions.md`: ideas that are not adopted; don't build from it
- `art/README.md` and `art/BLENDER.md`: asset list and the Blender workflow
- `art/rebrand.md`: the finished art plan for the Fiends vs Gnomes rebrand
- `art/item-looks.md`: how each Fiend item, building level and unit level looks
- `art/moonlit-plan.md`: the plan for the night look, not built yet: art briefs with drafts, then code slices
- `art/refresh-plan.md`: the finished plan for the models that show items and levels

Other files:
- `AGENTS.md`: project rules and commands
- `CLAUDE.md`: imports `AGENTS.md` and adds the subagent workflow and hooks for Claude Code
- `README.md`: what the project is, how to run, host and play it
