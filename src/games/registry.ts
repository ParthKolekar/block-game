import type { BlockGameDefinition } from '../shared/types';
import { pixelAntsGame } from './pixel-ants';
import { pixelDronesGame } from './pixel-drones';

/**
 * Central registry of all block games in this repository.
 * To add a new block game:
 *   1. Create `src/games/<game-id>/index.ts` exporting a `BlockGameDefinition`.
 *   2. Add it to `BLOCK_GAMES` below.
 * BootScene, HubScene, and main.ts pick it up automatically.
 */
export const BLOCK_GAMES: BlockGameDefinition[] = [pixelDronesGame, pixelAntsGame];
