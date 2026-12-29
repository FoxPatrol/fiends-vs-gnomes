# Thornhold model production

[Browse the 13 studies](index.html) · [Blender workflow and review checklist](BLENDER.md) · [Demon reference](imp-demon/preview.png)

Give an agent the link to one brief and repository access. Each brief links to the shared instructions. A ready-to-send assignment follows.

> Build only the asset in the linked BUILD.md. Read art/BLENDER.md, inspect the finished Demon through MCP, then follow the brief through export and playback review. Return the files and verification report. Leave game integration for a separate change.

## Build queue

These 13 models are in the game and still come from their brief. The other models are built from an image, see [art.md](../docs/art.md#models-from-an-image-draft).

### Structures

[Lantern](lantern/BUILD.md) · [Library](library/BUILD.md) · [Hall](hall/BUILD.md) · [Granary](granary/BUILD.md) · [Barrier](barrier/BUILD.md)

### Terrain

[Pine](pine/BUILD.md) · [Boulder](boulder/BUILD.md) · [Crystal Seam](crystal-seam/BUILD.md) · [Gold Seam](gold-seam/BUILD.md) · [Ramp Beacon](ramp-beacon/BUILD.md) · [Den Pillar](den-pillar/BUILD.md)

### Pickups

[Gold Pickup](gold-pickup/BUILD.md) · [Hunter Cache](hunter-cache/BUILD.md)

## Scope and integration

The Den uses four corner pillars and a painted floor around the [Imp Bazaar, Heartwell, Claw Rack and Fang Vault](den.png). See [Pit props](../docs/art.md#pit-props) for the builder and preview. Upgrades share silhouettes in these studies; [refresh-plan.md](refresh-plan.md) replaces that with a new form every six levels. Keep UI, floor markings, particles, icons and sound separate.

For a later integration change, follow [fiend.ts](../src/client/fiend.ts) and [board.ts](../src/client/board.ts). Load each GLB once. Clone skinned hierarchies independently, share immutable geometry, instance static assets and keep procedural fallbacks while loading or on failure. Preserve simulation positions, picking, fog, visibility, time scaling and restart behavior. Dispose resources on teardown.

Run `npm run build` and `npm test` after integration. With a server running, run `npm run test:browser`, `npm run test:multiplayer` and `npm run test:duel`. Compare draw calls and frame times on all three maps, including crowded bases. Check missing URLs, restart and map changes.
