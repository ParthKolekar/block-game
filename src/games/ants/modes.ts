import type { AntModeConfig } from './types';

export const CLASSIC_ANT_MODE: AntModeConfig = {
  id: 'classic',
  name: 'Classic',
  tagline: '32×32 · max 20 active ants · anthill return',
  beltCount: 5,
  slotCount: 5,
  maxActiveAnts: 20,
  maxActiveAntsPerSlot: 8,
  antSpeed: 310,
  eatDurationMs: 195,
  spawnIntervalMs: 140,
  targetingRule: 'exposed-8',
  allowManualTarget: true,
  allowDragToSlot: true,
};

export const ANT_MODES: Record<string, AntModeConfig> = {
  [CLASSIC_ANT_MODE.id]: CLASSIC_ANT_MODE,
};

export const DEFAULT_ANT_MODE_ID = CLASSIC_ANT_MODE.id;

export function getAntMode(modeId: string | undefined): AntModeConfig {
  if (modeId && ANT_MODES[modeId]) {
    return ANT_MODES[modeId];
  }
  return CLASSIC_ANT_MODE;
}
