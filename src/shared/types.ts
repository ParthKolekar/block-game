import type Phaser from 'phaser';

export type ColorKey = 'coral' | 'amber' | 'green' | 'teal' | 'blue' | 'purple' | 'pink';

export interface PaletteEntry {
  key: ColorKey;
  label: string;
  hex: string;
  color: number;
  light: number;
  dark: number;
  glow: number;
  glyph: 'diamond' | 'triangle' | 'square' | 'hexagon' | 'circle' | 'star' | 'heart';
}

export interface PixelLevelDefinition {
  id: string;
  index: number;
  name: string;
  /** Board width & height in cells (e.g., 64x64 for Drones, 32x32 for Ants) */
  width: number;
  height: number;
  /** Generates the 2D color grid for this level */
  buildGrid: () => (ColorKey | null)[][];
}

export interface ParsedPixelGrid {
  definition: PixelLevelDefinition;
  rows: number;
  cols: number;
  cells: (ColorKey | null)[][];
  totalBlocks: number;
  colorCounts: Record<ColorKey, number>;
}

/**
 * Contract implemented by every block game plugged into this repository.
 * Adding a new game only requires creating `src/games/<id>/index.ts` and
 * registering it in `src/games/registry.ts`.
 */
export interface BlockGameDefinition {
  id: string;
  title: string;
  tagline: string;
  accentColor: number;
  entrySceneKey: string;
  levelCount: number;
  endless?: boolean;
  createScenes: () => Phaser.Scene[];
  registerTextures?: (scene: Phaser.Scene) => void;
  drawPreview?: (
    scene: Phaser.Scene,
    container: Phaser.GameObjects.Container,
    width: number,
    height: number,
  ) => { update?: (delta: number) => void } | void;
}
