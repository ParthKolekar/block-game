# Block Games

A mobile-friendly collection of HTML5 pixel block games built with **[Phaser](https://phaser.io/) 4**, **TypeScript**, and **Vite**.

All games share a cohesive primary-color palette, procedural beveled block textures, pixel-art level library, Web Audio SFX, UI primitives, and progress storage, launched from a single hub screen.

## Included Games

- **Drones** (`src/games/drones/`, `/drones`) — Deploy color-coded drones (10–15 charges each) from **5 scrolling conveyor belts** into **5 active dock slots**. Docked drones shoot only the **lowest remaining block in each column** of a **64×64** image until depleted and despawned.
- **Ants** (`src/games/ants/`, `/ants`) — Place color-coded colony blocks from **5 conveyor belts** onto **5 active pads**. Ants march out to eat **8-way exposed blocks** (at least one cardinal or diagonal neighbor open) on a **32×32** image, then carry crumbs back to the central **anthill** to despawn. A strict **active ant cap (20 simultaneous ants)** requires planning which colonies to deploy together!

## Quick Start

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (works in both desktop browsers and mobile portrait viewports).

> **Registry note:** If your global npm config points to a private registry that blocks public packages, run `npm install --registry=https://registry.npmjs.org`.

### Scripts

- `npm run dev` — Start the Vite dev server (accessible on your LAN for mobile testing)
- `npm run typecheck` — Run strict TypeScript type-checking (`tsc --noEmit`)
- `npm run build` — Build the production bundle to `dist/`
- `npm run preview` — Preview the production `dist/` build locally

## Repository Architecture

```text
src/
├── main.ts                       # Boots Phaser 4 and auto-registers all game scenes
├── hub/
│   ├── BootScene.ts              # Generates shared + game-specific procedural textures
│   └── HubScene.ts               # Multi-game launcher (expands automatically to a grid)
├── shared/
│   ├── types.ts                  # BlockGameDefinition contract & shared grid types
│   ├── palette.ts                # Fixed 5-color palette, glyph helper & UI font stack
│   ├── textures.ts               # Shared block, particle, bolt & ring textures
│   ├── levels.ts                 # Shared ASCII pixel-art levels & flood-fill utilities
│   ├── audio.ts                  # Synthesized Web Audio SFX manager
│   ├── routing.ts                # Direct URL entrypoint routing (`/<game-id>`) & title sync
│   ├── storage.ts                # Per-game cleared-level persistence (localStorage)
│   ├── ui.ts                     # Shared background, icon/pill buttons & mini previews
│   └── scenes/
│       ├── LevelSelectScene.ts   # Shared paginated 3×2 level-select base scene
│       └── ResultScene.ts        # Shared end-of-game result card (`ResultScene`)
└── games/
    ├── registry.ts               # Single source of truth listing all block games
    ├── drones/                   # Game 1: Drones (fully self-contained, `/drones`)
    │   ├── index.ts              # Exports `dronesGame: BlockGameDefinition`
    │   ├── types.ts              # Drone & mode types
    │   ├── modes.ts              # Classic mode config (extensible for mode variations)
    │   ├── levelBelts.ts         # Hard-coded 5-belt queues for all 6 levels
    │   ├── generator.ts          # Static level + hard-coded belt loader
    │   ├── textures.ts           # Namespaced drone, rotor & belt textures (`drones_*`)
    │   ├── objects/DroneSprite.ts
    │   └── scenes/
    │       ├── MenuScene.ts      # `drones:menu` (with home button back to Hub)
    │       └── GameScene.ts      # `drones:game` (launches shared `ResultScene`)
    └── ants/                     # Game 2: Ants (fully self-contained, `/ants`)
```

## Adding a New Block Game

1. Create `src/games/<game-id>/` with its own scenes (use namespaced scene keys like `<game-id>:menu` and texture keys like `<prefix>_*`).
2. Reuse shared modules from `src/shared/` (`SHARED_LEVELS`, `parsePixelGrid`, `computeExposedCells`, `PALETTE`, `sound`, `markLevelCleared`, `ui`).
3. Export a `BlockGameDefinition` from `src/games/<game-id>/index.ts` (implementing `id`, `title`, `tagline`, `accentColor`, `entrySceneKey`, `createScenes`, and optional `registerTextures` / `drawPreview`).
4. Add it to `BLOCK_GAMES` in `src/games/registry.ts`.

`BootScene`, `HubScene`, and `main.ts` automatically register and display the new game with no other wiring changes required.
