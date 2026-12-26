import type { ColorKey, ParsedPixelGrid } from '../../shared/types';

export type AntTargetingRule = 'exposed-8' | 'exposed' | 'bottom' | 'any';

export interface AntModeConfig {
  id: string;
  name: string;
  tagline: string;
  beltCount: number;
  slotCount: number;
  maxActiveAnts: number;
  maxActiveAntsPerSlot: number;
  antSpeed: number;
  eatDurationMs: number;
  spawnIntervalMs: number;
  targetingRule: AntTargetingRule;
  allowManualTarget: boolean;
  allowDragToSlot: boolean;
}

export interface ColonyBlockSpec {
  id: number;
  color: ColorKey;
  antsLeft: number;
  maxAnts: number;
}

export interface AntLevelInstance extends ParsedPixelGrid {
  belts: ColonyBlockSpec[][];
}

export interface AntGameSceneData {
  levelIndex: number;
  modeId: string;
}

export interface AntResultSceneData {
  victory: boolean;
  levelIndex: number;
  modeId: string;
  blocksEaten: number;
  totalBlocks: number;
  coloniesDeployed: number;
  elapsedMs: number;
}
