import type { BlockGameDefinition, ColorKey } from '../../shared/types';
import { addMiniPixelGridImage } from '../../shared/ui';
import { ANT_LEVELS } from './levels';
import { AntsGameScene } from './scenes/GameScene';
import {
  ANTS_GAME_ID,
  ANTS_SCENES,
  AntsMenuScene,
} from './scenes/MenuScene';
import { AntsResultScene } from './scenes/ResultScene';
import { ANTS_TEX, registerAntsTextures } from './textures';

export const antsGame: BlockGameDefinition = {
  id: ANTS_GAME_ID,
  title: 'Ants',
  tagline: 'Spawn ants from colony blocks to eat a 32×32 image and carry crumbs home.',
  accentColor: 0xf46c46,
  entrySceneKey: ANTS_SCENES.menu,
  levelCount: ANT_LEVELS.length,
  createScenes: () => [
    new AntsMenuScene(),
    new AntsGameScene(),
    new AntsResultScene(),
  ],
  registerTextures: registerAntsTextures,
  drawPreview: (scene, container) => {
    const previewImg = addMiniPixelGridImage(scene, ANT_LEVELS[1], 88, 88, 0, -28, ANTS_GAME_ID);
    container.add(previewImg);

    const mound = scene.add.image(0, 42, ANTS_TEX.anthill).setScale(0.6);
    container.add(mound);

    const colors: ColorKey[] = ['coral', 'amber', 'teal'];
    const ants = colors.map((color, idx) => {
      const a = scene.add.image((idx - 1) * 40, 18, ANTS_TEX.ant(color)).setScale(0.88);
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
