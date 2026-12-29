# AGENTS.md

Guidance and documented design decisions for AI agents working in this repository.

## Core Engineering Preferences

- **Use battle-tested open-source engines, not custom ones.** This project uses **Phaser 4** (`^4.3.0`), **TypeScript** (strict), and **Vite** — extend Phaser primitives rather than rolling a custom renderer/loop/input system.
- **Registry note:** If the shell's global npm config points to a private registry that returns `403` for public packages, install with `--registry=https://registry.npmjs.org` (never bypass auth/access controls silently; ask first if unsure).
- **Keep the codebase clean.** Remove unused exports, dead fields, and duplicated helpers promptly (for example, `pathfinding.ts` shares one `runEdgeWeightedSearch` helper).
- **No backwards compatibility while pre-alpha.** Prefer clean renames and removals over migration shims, legacy storage keys, or compatibility aliases until the project reaches alpha.
- **Keep `AGENTS.md` up to date.** Update this file in the same change whenever architecture, routes, naming, storage keys, or design decisions change.
- **Verify changes thoroughly:**
  - Always run `npm run typecheck && npm run build`.
  - When modifying levels, `levelBelts.ts`, targeting rules, or pathfinding, run a Node/Vite SSR simulation verifying exact per-color parity, solvability (`remaining === 0`), and path invariants.
  - When changing visuals or layouts, verify with a headless browser screenshot if available.

## Architecture (Multi-Game Hub)

The repository hosts a **collection of mobile-friendly HTML5 block games** built on shared primitives:

- `src/main.ts` — Boots Phaser (`540×960` portrait, `Phaser.Scale.FIT`, `CENTER_BOTH`, multi-touch enabled), auto-registers `[BootScene, HubScene, ResultScene, ...BLOCK_GAMES.flatMap(g => g.createScenes())]`, and handles `popstate` for browser Back/Forward navigation.
- `src/hub/` — `BootScene` (generates shared textures, calls each game's `registerTextures`, and routes directly to `/<game-id>` when matched) and `HubScene` (featured card for 1 game, 2-column grid for 2+; syncs URL and `document.title` on launch).
- `vite.config.ts` — Uses `base: '/'` so `/assets/*` resolves cleanly on direct routes with or without trailing slashes (e.g. `/drones/`, `/ants/`).
- `wrangler.jsonc` — Configures Cloudflare Workers Static Assets (`./dist`, `not_found_handling: "single-page-application"`) for direct SPA routes and includes an empty `previews: {}` block required by `npx wrangler preview`.
- `src/shared/` — Reusable cross-game modules:
  - `types.ts` — `BlockGameDefinition` (including `levelCount`), `ColorKey`, `PaletteEntry`, `PixelLevelDefinition`, `ParsedPixelGrid`.
  - `palette.ts` — 7 accessibility-optimized colors, `drawColorGlyph`, compact belt tuple types (`CompactBeltCode`, `CompactBeltItem`, `COMPACT_TO_COLOR`), and `UI_FONT`.
  - `textures.ts` — Shared procedural textures (`block_<color>`, `particle_px`, `bolt`, `ring`).
  - `levels.ts` — Game-agnostic grid utilities only (`parsePixelGrid` cached via `WeakMap<PixelLevelDefinition, ParsedPixelGrid>`, `computeExposedCells` 4-way flood fill, and `computeExposedCells8` 8-way open neighbors). **No shared level data lives here** — each game owns its own completely separate level definitions.
  - `audio.ts` — Zero-asset Web Audio synthesizer with throttling for rapid-fire clears (includes `playGrab`, `playLaunch`, `playAssemble`).
  - `routing.ts` — Direct URL entrypoint resolution (`/<game-id>`), `document.title` syncing, and Hub navigation.
  - `storage.ts` — Per-game cleared-level persistence (`localStorage` under `block_games_progress_v1`).
  - `ui.ts` — Blueprint backdrop, cached nearest-neighbor mini previews (namespaced by `texKeyPrefix`), icon buttons, and pill buttons.
  - `scenes/LevelSelectScene.ts` — Abstract paginated 3×2 level-select base class extended by `AntsMenuScene` and `DronesMenuScene` with `createShowcase()`/`updateShowcase()` hooks.
  - `scenes/ResultScene.ts` — Shared overlay result card scene keyed `ResultScene` owning unified victory/defeat colors, button styles, derived retry/replay labels, `elapsedMs` `TIME` tile formatting, self-teardown, universal `HUB` exit button, and data-driven `replayData`/`nextData`/`levelSelectSceneKey` transitions.
- **Hub layout:** `HubScene` uses a featured card for 1 game, 2-column grid for 2+, compacting card height (`268px`) when more than 2 games exist so 2 rows fit cleanly inside `540×960`.
- `src/games/registry.ts` — Single source of truth (`BLOCK_GAMES`) for plugging in games.
- `src/games/<game-id>/` — Self-contained game module:
  - **Namespace scene keys** (`<game-id>:menu`, `<game-id>:game`) and **texture keys** (`drones_*`, `ants_*`, `assemblr_*`) so games never collide. All games share `ResultScene` (`src/shared/scenes/ResultScene.ts`).
  - Export a `BlockGameDefinition` from `src/games/<game-id>/index.ts` and register it in `src/games/registry.ts` (automatically adds it to Hub and exposes `/<game-id>`).

## Product & UX Preferences

- **Minimal, discovery-driven UI — no helper or tutorial text.**
  - Do **not** add "how to play" subtitles, rule explanations, footers, or tooltips explaining mechanics (e.g., no *"Tap or drag..."*, *"Drones shoot only the lowest block..."*, *"ants return here to rest"*). Let players discover mechanics by interacting.
  - Do **not** display mode/grid/color badges or implementation details in player-facing screens (no *"Classic · 64×64 · 7 colors"*, no *"32×32 · Anthill"*, no *"Shared palette, levels & engine"* or file paths like `src/games/registry.ts`).
  - Keep result screens concise: heading, level name, stats, and action buttons — no explanatory sentences.
- **No difficulty tiers and no three-star scoring.**
  - All levels are treated as equal difficulty (no `Easy`/`Medium`/`Hard` labels or `difficulty` field).
  - Track completion strictly as **cleared / not cleared** (no par times or star ratings).
- **Hard-coded, guaranteed-solvable conveyor belts.**
  - Do **not** dynamically generate conveyor belts at runtime.
  - Each game stores static 5-belt queues in `levelBelts.ts` using compact `[code, count]` tuples (`C`=coral, `A`=amber, `G`=green, `T`=teal, `B`=blue, `P`=purple, `K`=pink).
  - Every hard-coded level must maintain **exact per-color parity** with its pixel grid and have **at least one valid 5-slot completion sequence**.
- **True deadlock detection.**
  - If no projectiles/ants are in flight, no active slot can fire/spawn, and either all 5 slots are full **or** no remaining conveyor-belt item has a valid target, end the game cleanly (Game Over).
- **Colorblind accessibility & contrast.**
  - Use the 7 colors selected from the 20-swatch palette to maximize pairwise CIELAB ΔE across normal vision, deuteranopia, protanopia, and tritanopia, with `>= 4.0:1` contrast against `#0a101d`:
    - `coral` `#f46c46` (diamond) · `amber` `#ffb423` (triangle) · `green` `#34851c` (square) · `teal` `#00cccb` (hexagon) · `blue` `#5b69d4` (circle) · `purple` `#c950ba` (star) · `pink` `#e52d6d` (heart).
  - Always pair colors with their unique shape glyph on blocks, game pieces (drones/colony blocks), and HUD color counters.
- **Performance for dense pixel grids.**
  - Render pixel boards onto a single nearest-neighbor `CanvasTexture` with batched `O(1)` pixel clears and a single interactive hit zone — never spawn thousands of individual block sprites or hit zones.
  - Use a cached `CanvasTexture` overlay for exposed-target highlights instead of redrawing thousands of rectangles every frame.
- **Cohesive, physically believable animations.**
  - Attach sub-parts to shared parent containers so nothing detaches during animation (e.g., `DroneSprite` nests `bodyImage` + 4 `rotors` in `chassis`, and `chassis` + `ammoText` in `rig`, cancelling overlapping tweens during rapid fire).
  - Animations should visually communicate game rules honestly (e.g., ants hug board edges cardinally and never cross unconsumed blocks).

## Game-Specific Decisions

### Drones (`src/games/drones/`, `/drones`)
- **Levels:** Self-contained `src/games/drones/levels.ts` (`DRONE_LEVELS`, **6 hard-coded levels** at native `64×64`, completely separate from Ants), stored as static `64×64` string grids in `RAW_DRONE_LEVELS` (`.`, `C`, `A`, `G`, `T`, `B`, `P`, `K`) with zero runtime level generation.
- **Grid:** `64×64` (rendered at integer `7px` cells = `448×448px`), 5 conveyor belts, 5 active dock slots.
- **Drones:** Intended ammo range `10–15` charges (hard-coded in `levelBelts.ts`; *Sunny Duck* preserves a solvable unmerged tail down to `8` so completion stays guaranteed).
- **Targeting rule:** `'bottom'` — only the **lowest remaining block in each column** is eligible to be shot (preferring lowest row first, tie-breaking by horizontal distance).
- **Fire rate:** `68ms` interval with throttled SFX so 64×64 clears feel brisk and musical.

### Ants (`src/games/ants/`, `/ants`)
- **Levels:** Self-contained `src/games/ants/levels.ts` (`ANT_LEVELS`, **54 hard-coded levels** at native `32×32`, completely separate from Drones), stored uniformly as static `32×32` string grids in `RAW_ANT_LEVELS` (`.`, `C`, `A`, `G`, `T`, `B`, `P`, `K`) with zero runtime level generation — the original 6 levels (`heart`, `duck`, `rocket`, `crown`, `robot`, `island`) followed by 48 kid-friendly levels (plants/nature, fruits/treats, animals/critters, robots, clip art/weather/objects).
  - `AntsMenuScene` paginates `ANT_LEVELS` in a 3×2 grid (9 pages of 6 levels with `<` / `>` controls).
- **Grid:** `32×32` (rendered at `11px` cells = `352×352px` inside a visible 1-cell outer marching track), 5 conveyor belts, 5 active colony pads, central **anthill** between the belts and grid.
- **Concurrency cap:** `maxActiveAnts: 20` simultaneous live ants globally and `maxActiveAntsPerSlot: 8` per active colony pad (marching + eating + returning combined), so 1 active pad spawns up to 8 ants, 2 pads up to 16, and 3+ pads up to 20. Keep these limits and the anthill unlabeled in the UI (no `ACTIVE ANTS` gauge, no `ANTHILL` text marker) so players discover them through play.
- **Targeting rule:** `'exposed-8'` — only blocks with **at least one open neighbor among all 8 surrounding cells** (cardinals + diagonals, or board border) are eligible.
- **Movement & eating:** Ants move **strictly in cardinal directions (N/S/E/W)** using edge-preferring weighted Dijkstra (`border=1`, `interior=5`) over a padded `34×34` grid, **never crossing an unconsumed block**. They stop on any open 8-neighbor cell (cardinal or diagonal), face the block to eat it, pick up a colored crumb, and return cardinally along the outer edges into the anthill tunnel to despawn.
- **Speed tuning:** `antSpeed: 310 px/s`, `eatDurationMs: 195ms`, `spawnIntervalMs: 140ms`.

### assemblr (`src/games/assemblr/`, `/assemblr`)
- **Structure:** Self-contained level-free flow game with **7 factory parts** (`gear` coral, `plate` amber, `rod` teal, `bolt` blue, `spring` green, `coil` purple, `chip` pink), **20 handcrafted machine recipes** (`MACHINE_RECIPES`, each strictly requiring **2–5 total parts**), and **40 total robot customers** (`TOTAL_CUSTOMERS = 40`).
- **Central rectangular belt:** Clockwise revolving loop with **16 pallet stations** (`CENTRAL_BELT_CAPACITY = 16`, 40px track width, `264×204px` centerline) and a `2.6s` jam grace timer (red courtyard border pulse when all 16 stations stay full without a grab; no numeric part counter).
- **5-column input belts & dedicated feeder belts:** Matches the Drones/Ants vertical 5-column belt pattern (`INPUT_BELT_COUNT = 5`). Both the **40-customer queue** and all **5 input belt queues** (`3–5` unit crates) are **programmatically generated fresh every run** by `generateSolvableRun()` — constructing the crate order while simulating an ideal player against the 4 active robots and `16`-part central belt, distributing it across the 5 columns while preserving front-of-belt replayability, and asserting exact solvability via `verifyRunSolution()` (`served === 40`, `peakBeltLoad <= 14`, exact per-part parity, `0` stranded parts). Tapping or dragging a front crate into one of the **5 staging slots** immediately starts auto-unloading its parts independently into that slot's **dedicated feeder belt** (`FEEDER_BELT_CAPACITY = 2`, no global cross-belt freeze). Each feeder belt fills up to its 2-part capacity normally and transfers its front part onto the central belt **only when an empty pallet passes over that feeder's square unload spot** (`TRANSFER_RADIUS = 24`), pausing its scroll animation while held at the dock.
- **Robot customers:** 4 independent robot stations along the upper perimeter (`top-left`, `top-right`, `left-top`, `right-top` — keeping both the central courtyard pit and all 5 feeder belts completely unobstructed) display compact icon-and-count order trays (up to 5 parts, 3-column wrap on top and 2-column on sides), snap their grabber arms out to snatch matching parts passing their intake zone, play a multi-stage machine assembly animation (converging parts, welding bounce, sparks, steam, finished machine popup) using the matching procedural machine texture (`assemblr_machine_0..19`), then despawn and spawn the next queued customer.
- **Completion:** Clearing all 40 customers wins the run; jamming the 16-part central belt ends the run early (no best/top score tracking).
- **Scenes & textures:** `assemblr:game` (no menu/level-select scene — launches straight into play; uses shared `ResultScene` overlay); textures namespaced `assemblr_*`.
