import { LevelSelectScene } from '../../../shared/scenes/LevelSelectScene';
import { COLOR_KEYS } from '../../../shared/palette';
import { DRONE_LEVELS } from '../levels';
import { DEFAULT_MODE_ID } from '../modes';
import { DroneSprite } from '../objects/DroneSprite';
import { DRONES_TEX } from '../textures';

export const DRONES_GAME_ID = 'drones';

export const DRONES_SCENES = {
  menu: 'drones:menu',
  game: 'drones:game',
} as const;

export class DronesMenuScene extends LevelSelectScene {
  private heroDrones: DroneSprite[] = [];

  constructor() {
    super({
      sceneKey: DRONES_SCENES.menu,
      gameId: DRONES_GAME_ID,
      gameSceneKey: DRONES_SCENES.game,
      defaultModeId: DEFAULT_MODE_ID,
      title: 'DRONES',
      titleColor: '#ffb423',
      beltTextureKey: DRONES_TEX.beltTile,
      beltAlpha: 0.28,
      levels: DRONE_LEVELS,
      accentColor: 0x00cccb,
      selectedCardFill: 0x1e2d48,
      playButtonTopColor: 0x34851c,
      playButtonBottomColor: 0x1d540d,
    });
  }

  protected createShowcase(): void {
    const { width } = this.scale;
    this.heroDrones = [];

    // Floating showcase drones displaying all 7 palette colors
    const span = 68;
    const rowStartX = width / 2 - ((COLOR_KEYS.length - 1) * span) / 2;
    COLOR_KEYS.forEach((color, idx) => {
      const x = rowStartX + idx * span;
      const y = 304 + (idx % 2 === 0 ? -7 : 7);
      const drone = new DroneSprite(this, x, y, {
        id: idx + 1,
        color,
        ammo: 10 + (idx % 6),
        maxAmmo: 10 + (idx % 6),
      });
      drone.setBaseScale(0.6);
      drone.setRotorSpeed(0.24 + idx * 0.025);
      this.heroDrones.push(drone);

      this.tweens.add({
        targets: drone,
        y: y - 9,
        duration: 1150 + idx * 120,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    });
  }

  protected override updateShowcase(delta: number): void {
    for (const drone of this.heroDrones) {
      drone.step(delta);
    }
  }
}
