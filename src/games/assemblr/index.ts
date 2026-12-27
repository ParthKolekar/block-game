import type { BlockGameDefinition } from '../../shared/types';
import { ASSEMBLR_GAME_ID, ASSEMBLR_SCENES, TOTAL_CUSTOMERS } from './parts';
import { AssemblrGameScene } from './scenes/GameScene';
import { AssemblrResultScene } from './scenes/ResultScene';
import { ASSEMBLR_TEX, registerAssemblrTextures } from './textures';

export const assemblrGame: BlockGameDefinition = {
  id: ASSEMBLR_GAME_ID,
  title: 'assemblr',
  tagline: 'Feed 7 raw parts through 5 slots onto a 16-part loop to satisfy 40 robot orders.',
  accentColor: 0xffb423,
  entrySceneKey: ASSEMBLR_SCENES.game,
  levelCount: TOTAL_CUSTOMERS,
  endless: true,
  createScenes: () => [new AssemblrGameScene(), new AssemblrResultScene()],
  registerTextures: registerAssemblrTextures,
  drawPreview: (scene, container) => {
    // Mini revolving belt loop preview
    const loop = scene.add.graphics();
    loop.lineStyle(12, 0x1e293b, 1);
    loop.strokeRoundedRect(-58, -34, 116, 62, 14);
    loop.lineStyle(2, 0x475569, 0.9);
    loop.strokeRoundedRect(-64, -40, 128, 74, 18);
    container.add(loop);

    const bot = scene.add.image(0, -4, ASSEMBLR_TEX.robot(1)).setScale(0.7);
    container.add(bot);

    const parts = [
      ASSEMBLR_TEX.part('gear'),
      ASSEMBLR_TEX.part('plate'),
      ASSEMBLR_TEX.part('rod'),
      ASSEMBLR_TEX.part('bolt'),
    ].map((tex) => {
      const img = scene.add.image(0, 0, tex).setDisplaySize(22, 22);
      container.add(img);
      return img;
    });

    const machine = scene.add.image(0, 44, ASSEMBLR_TEX.machine(18)).setDisplaySize(36, 36);
    container.add(machine);

    let phase = 0;
    const positionPart = (img: Phaser.GameObjects.Image, t: number) => {
      const w = 116;
      const h = 62;
      const perim = 2 * (w + h);
      const s = ((((t % 1) + 1) % 1) * perim);
      if (s < w) {
        img.setPosition(-58 + s, -34);
      } else if (s < w + h) {
        img.setPosition(58, -34 + (s - w));
      } else if (s < 2 * w + h) {
        img.setPosition(58 - (s - w - h), 28);
      } else {
        img.setPosition(-58, 28 - (s - 2 * w - h));
      }
    };

    parts.forEach((img, idx) => positionPart(img, idx / parts.length));

    return {
      update: (delta: number) => {
        phase += delta / 3600;
        parts.forEach((img, idx) => positionPart(img, phase + idx / parts.length));
        bot.y = -4 + Math.sin(phase * 14) * 2;
      },
    };
  },
};
