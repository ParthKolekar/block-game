import type Phaser from 'phaser';
import { LevelSelectScene } from '../../../shared/scenes/LevelSelectScene';
import { COLOR_KEYS } from '../../../shared/palette';
import { ANT_LEVELS } from '../levels';
import { DEFAULT_ANT_MODE_ID } from '../modes';
import { ANTS_TEX } from '../textures';

export const ANTS_GAME_ID = 'ants';

export const ANTS_SCENES = {
  menu: 'ants:menu',
  game: 'ants:game',
} as const;

export class AntsMenuScene extends LevelSelectScene {
  private ants: { sprite: Phaser.GameObjects.Image; phase: number; speed: number }[] = [];

  constructor() {
    super({
      sceneKey: ANTS_SCENES.menu,
      gameId: ANTS_GAME_ID,
      gameSceneKey: ANTS_SCENES.game,
      defaultModeId: DEFAULT_ANT_MODE_ID,
      title: 'ANTS',
      titleColor: '#f46c46',
      beltTextureKey: ANTS_TEX.beltTile,
      beltAlpha: 0.32,
      levels: ANT_LEVELS,
      accentColor: 0xf46c46,
      selectedCardFill: 0x2a1f18,
      playButtonTopColor: 0xf46c46,
      playButtonBottomColor: 0xb84323,
    });
  }

  protected createShowcase(): void {
    const { width } = this.scale;
    this.ants = [];

    // Decorative anthill + scurrying showcase ants across all 7 accessible colors
    this.add.image(width / 2, 316, ANTS_TEX.anthill).setScale(0.76);
    const span = 62;
    const rowStartX = width / 2 - ((COLOR_KEYS.length - 1) * span) / 2;
    COLOR_KEYS.forEach((color, idx) => {
      const ant = this.add.image(rowStartX + idx * span, 280, ANTS_TEX.ant(color));
      ant.setScale(1.15);
      this.ants.push({ sprite: ant, phase: idx * 0.9, speed: 5 + (idx % 3) });
    });
  }

  protected override updateShowcase(delta: number): void {
    const dt = delta / 1000;
    for (const a of this.ants) {
      a.phase += dt * a.speed;
      a.sprite.rotation = Math.sin(a.phase * 1.4) * 0.22;
      a.sprite.y = 280 + Math.sin(a.phase) * 4;
    }
  }
}
