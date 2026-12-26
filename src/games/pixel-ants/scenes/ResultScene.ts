import Phaser from 'phaser';
import { sound } from '../../../shared/audio';
import { SHARED_LEVELS } from '../../../shared/levels';
import { UI_FONT } from '../../../shared/palette';
import { createPillButton } from '../../../shared/ui';
import type { AntResultSceneData } from '../types';
import { PIXEL_ANTS_SCENES } from './MenuScene';

export class PixelAntsResultScene extends Phaser.Scene {
  constructor() {
    super(PIXEL_ANTS_SCENES.result);
  }

  create(data: AntResultSceneData): void {
    const { width, height } = this.scale;
    const level = SHARED_LEVELS[data.levelIndex] ?? SHARED_LEVELS[0];
    const hasNext = data.levelIndex + 1 < SHARED_LEVELS.length;

    const backdrop = this.add.rectangle(width / 2, height / 2, width, height, 0x070b14, 0.72);
    backdrop.setInteractive();

    const card = this.add.container(width / 2, height / 2);
    card.setScale(0.75);
    card.setAlpha(0);

    const cardW = 404;
    const cardH = data.victory ? 444 : 390;

    const bg = this.add.graphics();
    bg.fillStyle(0x0f172a, 0.98);
    bg.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 28);
    bg.lineStyle(3, data.victory ? 0xf46c46 : 0xe52d6d, 0.85);
    bg.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 28);
    card.add(bg);

    card.add(
      this.add
        .text(0, -cardH / 2 + 54, data.victory ? 'COLONY FEASTED!' : 'COLONY JAMMED', {
          fontFamily: UI_FONT,
          fontSize: '29px',
          fontStyle: 'bold',
          color: data.victory ? '#ffb423' : '#f46c46',
        })
        .setOrigin(0.5),
    );

    card.add(
      this.add
        .text(0, -cardH / 2 + 90, `Level ${data.levelIndex + 1} · ${level.name}`, {
          fontFamily: UI_FONT,
          fontSize: '16px',
          color: '#cbd5e1',
        })
        .setOrigin(0.5),
    );

    const statsY = data.victory ? -28 : -14;
    const statsBg = this.add.graphics();
    statsBg.fillStyle(0x1e293b, 0.85);
    statsBg.fillRoundedRect(-162, statsY - 46, 324, 92, 16);
    card.add(statsBg);

    const seconds = Math.max(1, Math.round(data.elapsedMs / 1000));
    const stats = [
      { label: 'EATEN', value: `${data.blocksEaten}/${data.totalBlocks}`, x: -102 },
      { label: 'COLONIES', value: String(data.coloniesDeployed), x: 0 },
      { label: 'TIME', value: `${seconds}s`, x: 102 },
    ];
    for (const st of stats) {
      card.add(
        this.add
          .text(st.x, statsY - 12, st.value, {
            fontFamily: UI_FONT,
            fontSize: '21px',
            fontStyle: 'bold',
            color: '#f8fafc',
          })
          .setOrigin(0.5),
      );
      card.add(
        this.add
          .text(st.x, statsY + 18, st.label, {
            fontFamily: UI_FONT,
            fontSize: '11px',
            fontStyle: 'bold',
            color: '#94a3b8',
            letterSpacing: 1,
          })
          .setOrigin(0.5),
      );
    }

    const btnStartY = data.victory ? 58 : 74;
    const addAction = (
      y: number,
      label: string,
      topColor: number,
      bottomColor: number,
      textColor: string,
      onClick: () => void,
    ) => {
      card.add(
        createPillButton(
          this,
          0,
          y,
          284,
          52,
          label,
          topColor,
          bottomColor,
          textColor,
          () => {
            sound.playTap();
            onClick();
          },
          '19px',
        ),
      );
    };

    if (data.victory && hasNext) {
      addAction(btnStartY, 'NEXT LEVEL', 0xf46c46, 0xb84323, '#ffffff', () => {
        this.scene.stop(PIXEL_ANTS_SCENES.result);
        this.scene.start(PIXEL_ANTS_SCENES.game, {
          levelIndex: data.levelIndex + 1,
          modeId: data.modeId,
        });
      });
      addAction(btnStartY + 64, 'REPLAY LEVEL', 0x5b69d4, 0x38439c, '#ffffff', () => {
        this.scene.stop(PIXEL_ANTS_SCENES.result);
        this.scene.start(PIXEL_ANTS_SCENES.game, {
          levelIndex: data.levelIndex,
          modeId: data.modeId,
        });
      });
      addAction(btnStartY + 128, 'MENU', 0x334155, 0x1e293b, '#e2e8f0', () => {
        this.scene.stop(PIXEL_ANTS_SCENES.result);
        this.scene.stop(PIXEL_ANTS_SCENES.game);
        this.scene.start(PIXEL_ANTS_SCENES.menu);
      });
    } else {
      addAction(btnStartY, 'RETRY LEVEL', 0xf46c46, 0xb84323, '#ffffff', () => {
        this.scene.stop(PIXEL_ANTS_SCENES.result);
        this.scene.start(PIXEL_ANTS_SCENES.game, {
          levelIndex: data.levelIndex,
          modeId: data.modeId,
        });
      });
      addAction(btnStartY + 70, 'MENU', 0x334155, 0x1e293b, '#e2e8f0', () => {
        this.scene.stop(PIXEL_ANTS_SCENES.result);
        this.scene.stop(PIXEL_ANTS_SCENES.game);
        this.scene.start(PIXEL_ANTS_SCENES.menu);
      });
    }

    this.tweens.add({
      targets: card,
      scale: 1,
      alpha: 1,
      duration: 240,
      ease: 'Back.easeOut',
    });
  }
}
