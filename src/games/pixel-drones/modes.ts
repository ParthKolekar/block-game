import type { GameModeConfig } from './types';

/**
 * Mode registry for Pixel Drones.
 * Alternate variations (e.g. Rush, Bottom-Only, Free-Target, Any-Lane)
 * can be registered here without changing the core scene logic.
 */
export const CLASSIC_MODE: GameModeConfig = {
  id: 'classic',
  name: 'Classic',
  tagline: '5 belts · 5 slots · lowest block per column',
  beltCount: 5,
  slotCount: 5,
  targetingRule: 'bottom',
  beltPickRule: 'front-only',
  fireIntervalMs: 68,
  allowManualTarget: true,
  allowDragToSlot: true,
  allowSlotJam: true,
};

export const GAME_MODES: Record<string, GameModeConfig> = {
  [CLASSIC_MODE.id]: CLASSIC_MODE,
};

export const DEFAULT_MODE_ID = CLASSIC_MODE.id;

export function getGameMode(modeId: string | undefined): GameModeConfig {
  if (modeId && GAME_MODES[modeId]) {
    return GAME_MODES[modeId];
  }
  return CLASSIC_MODE;
}
