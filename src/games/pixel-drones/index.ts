import { SHARED_LEVELS } from '../../shared/levels';
import type { BlockGameDefinition, ColorKey } from '../../shared/types';
import { addMiniPixelGridImage } from '../../shared/ui';
import { DroneSprite } from './objects/DroneSprite';
import { PixelDronesGameScene } from './scenes/GameScene';
import {
  PIXEL_DRONES_GAME_ID,
  PIXEL_DRONES_SCENES,
  PixelDronesMenuScene,
} from './scenes/MenuScene';
import { PixelDronesResultScene } from './scenes/ResultScene';
import { registerPixelDronesTextures } from './textures';

export const pixelDronesGame: BlockGameDefinition = {
  id: PIXEL_DRONES_GAME_ID,
  title: 'Pixel Drones',
  tagline: 'Deploy drones from 5 conveyor belts into 5 slots to destroy every pixel block.',
  accentColor: 0x00cccb,
  entrySceneKey: PIXEL_DRONES_SCENES.menu,
  createScenes: () => [
    new PixelDronesMenuScene(),
    new PixelDronesGameScene(),
    new PixelDronesResultScene(),
  ],
  registerTextures: registerPixelDronesTextures,
  drawPreview: (scene, container) => {
    const previewImg = addMiniPixelGridImage(scene, SHARED_LEVELS[0], 96, 96, 0, -24);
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
