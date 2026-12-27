import type { BlockGameDefinition, ColorKey } from '../../shared/types';
import { addMiniPixelGridImage } from '../../shared/ui';
import { DRONE_LEVELS } from './levels';
import { DroneSprite } from './objects/DroneSprite';
import { DronesGameScene } from './scenes/GameScene';
import {
  DRONES_GAME_ID,
  DRONES_SCENES,
  DronesMenuScene,
} from './scenes/MenuScene';
import { DronesResultScene } from './scenes/ResultScene';
import { registerDronesTextures } from './textures';

export const dronesGame: BlockGameDefinition = {
  id: DRONES_GAME_ID,
  title: 'Drones',
  tagline: 'Deploy drones from 5 conveyor belts into 5 slots to destroy every pixel block.',
  accentColor: 0x00cccb,
  entrySceneKey: DRONES_SCENES.menu,
  levelCount: DRONE_LEVELS.length,
  createScenes: () => [
    new DronesMenuScene(),
    new DronesGameScene(),
    new DronesResultScene(),
  ],
  registerTextures: registerDronesTextures,
  drawPreview: (scene, container) => {
    const previewImg = addMiniPixelGridImage(scene, DRONE_LEVELS[0], 96, 96, 0, -24, DRONES_GAME_ID);
    container.add(previewImg);

    const colors: ColorKey[] = ['coral', 'amber', 'teal', 'purple'];
    const previewAmmo = [10, 12, 14, 15];
    const drones: DroneSprite[] = colors.map((color, idx) => {
      const d = new DroneSprite(scene, (idx - 1.5) * 44, 50, {
        id: idx + 1,
        color,
        ammo: previewAmmo[idx],
        maxAmmo: previewAmmo[idx],
      });
      d.setBaseScale(0.45);
      d.setRotorSpeed(0.24 + idx * 0.03);
      container.add(d);
      return d;
    });

    return {
      update: (delta: number) => {
        for (const d of drones) d.step(delta);
      },
    };
  },
};
