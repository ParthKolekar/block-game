import Phaser from 'phaser';
import { sound } from '../shared/audio';
import { UI_FONT } from '../shared/palette';
import { createPillButton, drawBlueprintBackground } from '../shared/ui';

export const RESULT_SCENE_KEY = 'ResultScene';

export interface ResultStat {
  label: string;
  value: string;
}

export interface ResultAction {
  label: string;
  topColor: number;
  bottomColor: number;
  textColor: string;
  soundEffect?: 'tap' | 'dock';
  onClick: (scene: Phaser.Scene) => void;
}

export interface ResultSceneData {
  /** 'overlay' dims the active game scene beneath; 'screen' draws the blueprint background. */
  mode?: 'overlay' | 'screen';
  title: string;
  titleColor: string;
  borderColor: number;
  subtitle?: string;
  /** Optional texture key rendered as a gently bobbing icon above the title. */
  iconTexture?: string;
  iconSize?: number;
  stats: ResultStat[];
  actions: ResultAction[];
  /** Optional secondary button placed below the card (e.g., HUB). */
  footerAction?: ResultAction;
}

export class ResultScene extends Phaser.Scene {
  constructor() {
    super(RESULT_SCENE_KEY);
  }

  create(data: ResultSceneData): void {
    const { width, height } = this.scale;
    const mode = data.mode ?? 'overlay';

    if (mode === 'screen') {
      drawBlueprintBackground(this, width, height);
    } else {
      const backdrop = this.add.rectangle(width / 2, height / 2, width, height, 0x070b14, 0.72);
      backdrop.setInteractive();
    }

    const cardW = 424;
    const padX = 24;
    const padTop = 34;
    const padBottom = 32;
    const iconSize = data.iconSize ?? 76;
    const statsH = 74;
    const btnW = 284;
    const btnH = 50;
    const btnGap = 12;

    // Measure vertical layout from top of card so every optional section fits cleanly.
    const cursorParts: Array<{ key: 'icon' | 'title' | 'subtitle' | 'stats' | 'actions'; h: number; gapAfter: number }> = [];
    if (data.iconTexture) {
      cursorParts.push({ key: 'icon', h: iconSize, gapAfter: 16 });
    }
    cursorParts.push({ key: 'title', h: 36, gapAfter: data.subtitle ? 6 : 24 });
    if (data.subtitle) {
      cursorParts.push({ key: 'subtitle', h: 22, gapAfter: 24 });
    }
    if (data.stats.length > 0) {
      cursorParts.push({ key: 'stats', h: statsH, gapAfter: 28 });
    }
    if (data.actions.length > 0) {
      const actionsH = data.actions.length * btnH + (data.actions.length - 1) * btnGap;
      cursorParts.push({ key: 'actions', h: actionsH, gapAfter: 0 });
    }

    const contentH = cursorParts.reduce((sum, p) => sum + p.h + p.gapAfter, 0);
    const cardH = padTop + contentH + padBottom;
    const cardY = data.footerAction ? height / 2 - 22 : height / 2;

    const card = this.add.container(width / 2, cardY);
    card.setScale(0.84).setAlpha(0);

    const bg = this.add.graphics();
    bg.fillStyle(0x0f172a, 0.97);
    bg.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 28);
    bg.lineStyle(2.8, data.borderColor, 0.85);
    bg.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 28);
    card.add(bg);

    let y = -cardH / 2 + padTop;
    for (const part of cursorParts) {
      const centerY = y + part.h / 2;
      if (part.key === 'icon' && data.iconTexture) {
        const icon = this.add.image(0, centerY, data.iconTexture).setDisplaySize(iconSize, iconSize);
        card.add(icon);
        this.tweens.add({
          targets: icon,
          y: centerY - 6,
          duration: 950,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
      } else if (part.key === 'title') {
        card.add(
          this.add
            .text(0, centerY, data.title, {
              fontFamily: UI_FONT,
              fontSize: '30px',
              fontStyle: 'bold',
              color: data.titleColor,
              stroke: '#0b1220',
              strokeThickness: 6,
            })
            .setOrigin(0.5),
        );
      } else if (part.key === 'subtitle' && data.subtitle) {
        card.add(
          this.add
            .text(0, centerY, data.subtitle, {
              fontFamily: UI_FONT,
              fontSize: '16px',
              color: '#cbd5e1',
            })
            .setOrigin(0.5),
        );
      } else if (part.key === 'stats') {
        const count = data.stats.length;
        const innerW = cardW - padX * 2;
        const tileGap = 10;
        const tileW = (innerW - tileGap * (count - 1)) / count;

        data.stats.forEach((st, idx) => {
          const sx = -innerW / 2 + tileW / 2 + idx * (tileW + tileGap);
          const tile = this.add.graphics();
          tile.fillStyle(0x0b1220, 0.9);
          tile.fillRoundedRect(sx - tileW / 2, centerY - statsH / 2, tileW, statsH, 14);
          tile.lineStyle(1.5, 0x334155, 0.78);
          tile.strokeRoundedRect(sx - tileW / 2, centerY - statsH / 2, tileW, statsH, 14);
          card.add(tile);

          card.add(
            this.add
              .text(sx, centerY - 11, st.value, {
                fontFamily: UI_FONT,
                fontSize: st.value.length >= 9 ? '17px' : '19px',
                fontStyle: 'bold',
                color: '#f8fafc',
              })
              .setOrigin(0.5),
          );
          card.add(
            this.add
              .text(sx, centerY + 17, st.label, {
                fontFamily: UI_FONT,
                fontSize: '11px',
                fontStyle: 'bold',
                color: '#94a3b8',
                letterSpacing: 1,
              })
              .setOrigin(0.5),
          );
        });
      } else if (part.key === 'actions') {
        data.actions.forEach((action, idx) => {
          const btnY = y + btnH / 2 + idx * (btnH + btnGap);
          card.add(this.makeActionButton(0, btnY, btnW, btnH, action, '18px'));
        });
      }
      y += part.h + part.gapAfter;
    }

    this.tweens.add({
      targets: card,
      scale: 1,
      alpha: 1,
      duration: 240,
      ease: 'Back.easeOut',
    });

    if (data.footerAction) {
      const footerY = cardY + cardH / 2 + 46;
      const footerBtn = this.makeActionButton(width / 2, footerY, 180, 44, data.footerAction, '16px');
      footerBtn.setAlpha(0);
      this.add.existing(footerBtn);
      this.tweens.add({
        targets: footerBtn,
        alpha: 1,
        duration: 240,
        ease: 'Quad.easeOut',
      });
    }
  }

  private makeActionButton(
    x: number,
    y: number,
    w: number,
    h: number,
    action: ResultAction,
    fontSize: string,
  ): Phaser.GameObjects.Container {
    return createPillButton(
      this,
      x,
      y,
      w,
      h,
      action.label,
      action.topColor,
      action.bottomColor,
      action.textColor,
      () => {
        if (action.soundEffect === 'dock') {
          sound.playDock();
        } else {
          sound.playTap();
        }
        action.onClick(this);
      },
      fontSize,
    );
  }
}
