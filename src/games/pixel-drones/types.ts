import type { ColorKey, ParsedPixelGrid } from '../../shared/types';

export type TargetingRule = 'exposed' | 'bottom' | 'any';

export type BeltPickRule = 'front-only' | 'any-in-belt';

export interface GameModeConfig {
  id: string;
  name: string;
  tagline: string;
  beltCount: number;
  slotCount: number;
  targetingRule: TargetingRule;
  beltPickRule: BeltPickRule;
  fireIntervalMs: number;
  allowManualTarget: boolean;
  allowDragToSlot: boolean;
  allowSlotJam: boolean;
}

export interface DroneSpec {
  id: number;
  color: ColorKey;
  ammo: number;
  maxAmmo: number;
}

export interface DroneLevelInstance extends ParsedPixelGrid {
  belts: DroneSpec[][];
}

export interface DroneGameSceneData {
  levelIndex: number;
  modeId: string;
}

export interface DroneResultSceneData {
  victory: boolean;
  levelIndex: number;
  modeId: string;
  blocksCleared: number;
  totalBlocks: number;
  dronesDeployed: number;
  elapsedMs: number;
}
