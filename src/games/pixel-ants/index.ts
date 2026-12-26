import { SHARED_LEVELS } from '../../shared/levels';
import type { BlockGameDefinition, ColorKey } from '../../shared/types';
import { addMiniPixelGridImage } from '../../shared/ui';
import { PixelAntsGameScene } from './scenes/GameScene';
import {
  PIXEL_ANTS_GAME_ID,
  PIXEL_ANTS_SCENES,
  PixelAntsMenuScene,
} from './scenes/MenuScene';
import { PixelAntsResultScene } from './scenes/ResultScene';
import { PIXEL_ANTS_TEX, registerPixelAntsTextures } from './textures';

export const pixelAntsGame: BlockGameDefinition = {
  id: PIXEL_ANTS_GAME_ID,
  title: 'Pixel Ants',
  tagline: 'Spawn ants from colony blocks to eat a 32×32 image and carry crumbs home.',
  accentColor: 0xf46c46,
  entrySceneKey: PIXEL_ANTS_SCENES.menu,
  createScenes: () => [
    new PixelAntsMenuScene(),
    new PixelAntsGameScene(),
    new PixelAntsResultScene(),
  ],
  registerTextures: registerPixelAntsTextures,
  drawPreview: (scene, container) => {
    const previewImg = addMiniPixelGridImage(scene, SHARED_LEVELS[1], 88, 88, 0, -28);
    container.add(previewImg);

    const mound = scene.add.image(0, 42, PIXEL_ANTS_TEX.anthill).setScale(0.6);
    container.add(mound);

    const colors: ColorKey[] = ['coral', 'amber', 'teal'];
    const ants = colors.map((color, idx) => {
      const a = scene.add.image((idx - 1) * 40, 18, PIXEL_ANTS_TEX.ant(color)).setScale(0.88);
      container.add(a);
      return a;
    });

    let phase = 0;
    return {
      update: (delta: number) => {
        phase += (delta / 1000) * 6;
        ants.forEach((ant, idx) => {
          ant.rotation = Math.sin(phase + idx * 1.4) * 0.25;
          ant.y = 18 + Math.sin(phase * 0.8 + idx) * 3.5;
        });
      },
    };
  },
};
