import Phaser from 'phaser';
import { sound } from '../shared/audio';
import { UI_FONT } from '../shared/palette';
import { navigateToHub } from '../shared/routing';
import { createPillButton } from '../shared/ui';

export const RESULT_SCENE_KEY = 'ResultScene';

export interface ResultStat {
  label: string;
  value: string;
}

export interface ResultSceneData {
  /** Scene key of the active game to stop when leaving to level select or the Hub. */
  gameSceneKey: string;
  victory: boolean;
  title: string;
  subtitle?: string;
  /** Optional texture key rendered as a gently bobbing icon above the title. */
  iconTexture?: string;
  stats: ResultStat[];
  /** Called for the primary "NEXT LEVEL" button when another level is available. */
  onNext?: (scene: Phaser.Scene) => void;
  /** Called for "REPLAY LEVEL" (when onNext is set) or the retry/replay button. */
  onReplay: (scene: Phaser.Scene) => void;
  /** Label for the replay button when no next level exists (defaults to 'RETRY LEVEL'). */
  replayLabel?: string;
  /** Optional "LEVEL SELECT" callback for games that have a dedicated level-select scene. */
  onLevelSelect?: (scene: Phaser.Scene) => void;
}

interface ButtonStyle {
  topColor: number;
  bottomColor: number;
  textColor: string;
  soundEffect: 'tap' | 'dock';
}

const VICTORY_THEME = {
  borderColor: 0x22c55e,
  titleColor: '#4ade80',
} as const;

const DEFEAT_THEME = {
  borderColor: 0xf46c46,
  titleColor: '#f46c46',
} as const;

const BUTTON_STYLES = {
  primaryVictory: {
    topColor: 0x22c55e,
    bottomColor: 0x16a34a,
    textColor: '#052e16',
    soundEffect: 'dock',
  },
  primaryDefeat: {
    topColor: 0xf46c46,
    bottomColor: 0xb84323,
    textColor: '#ffffff',
    soundEffect: 'tap',
  },
  secondary: {
    topColor: 0x3b82f6,
    bottomColor: 0x1d4ed8,
    textColor: '#ffffff',
    soundEffect: 'tap',
  },
  neutral: {
    topColor: 0x334155,
    bottomColor: 0x1e293b,
    textColor: '#e2e8f0',
    soundEffect: 'tap',
  },
} satisfies Record<string, ButtonStyle>;

export class ResultScene extends Phaser.Scene {
  constructor() {
    super(RESULT_SCENE_KEY);
  }

  create(data: ResultSceneData): void {
    const { width, height } = this.scale;
    const theme = data.victory ? VICTORY_THEME : DEFEAT_THEME;

    const backdrop = this.add.rectangle(width / 2, height / 2, width, height, 0x070b14, 0.72);
    backdrop.setInteractive();

    const buttons: Array<{ label: string; style: ButtonStyle; onClick: () => void }> = [];
    if (data.onNext) {
      const onNext = data.onNext;
      buttons.push({
        label: 'NEXT LEVEL',
        style: BUTTON_STYLES.primaryVictory,
        onClick: () => {
          this.scene.stop(RESULT_SCENE_KEY);
          onNext(this);
        },
      });
      buttons.push({
        label: 'REPLAY LEVEL',
        style: BUTTON_STYLES.secondary,
        onClick: () => {
          this.scene.stop(RESULT_SCENE_KEY);
          data.onReplay(this);
        },
      });
    } else {
      buttons.push({
        label: data.replayLabel ?? 'RETRY LEVEL',
        style: data.victory ? BUTTON_STYLES.primaryVictory : BUTTON_STYLES.primaryDefeat,
        onClick: () => {
          this.scene.stop(RESULT_SCENE_KEY);
          data.onReplay(this);
        },
      });
    }
    if (data.onLevelSelect) {
      const onLevelSelect = data.onLevelSelect;
      buttons.push({
        label: 'LEVEL SELECT',
        style: BUTTON_STYLES.neutral,
        onClick: () => {
          this.scene.stop(RESULT_SCENE_KEY);
          this.scene.stop(data.gameSceneKey);
          onLevelSelect(this);
        },
      });
    }
    buttons.push({
      label: 'HUB',
      style: BUTTON_STYLES.neutral,
      onClick: () => {
        this.scene.stop(RESULT_SCENE_KEY);
        this.scene.stop(data.gameSceneKey);
        navigateToHub(this);
      },
    });

    const cardW = 424;
    const padX = 24;
    const padTop = 34;
    const padBottom = 32;
    const iconSize = 76;
    const statsH = 74;
    const btnW = 284;
    const btnH = 50;
    const btnGap = 12;

    const sections: Array<{ key: 'icon' | 'title' | 'subtitle' | 'stats' | 'buttons'; h: number; gapAfter: number }> = [];
    if (data.iconTexture) {
      sections.push({ key: 'icon', h: iconSize, gapAfter: 16 });
    }
    sections.push({ key: 'title', h: 36, gapAfter: data.subtitle ? 6 : 24 });
    if (data.subtitle) {
      sections.push({ key: 'subtitle', h: 22, gapAfter: 24 });
    }
    if (data.stats.length > 0) {
      sections.push({ key: 'stats', h: statsH, gapAfter: 28 });
    }
    const buttonsH = buttons.length * btnH + (buttons.length - 1) * btnGap;
    sections.push({ key: 'buttons', h: buttonsH, gapAfter: 0 });

    const contentH = sections.reduce((sum, s) => sum + s.h + s.gapAfter, 0);
    const cardH = padTop + contentH + padBottom;

    const card = this.add.container(width / 2, height / 2);
    card.setScale(0.84).setAlpha(0);

    const bg = this.add.graphics();
    bg.fillStyle(0x0f172a, 0.97);
    bg.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 28);
    bg.lineStyle(2.8, theme.borderColor, 0.85);
    bg.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 28);
    card.add(bg);

    let y = -cardH / 2 + padTop;
    for (const section of sections) {
      const centerY = y + section.h / 2;
      if (section.key === 'icon' && data.iconTexture) {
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
      } else if (section.key === 'title') {
        card.add(
          this.add
            .text(0, centerY, data.title, {
              fontFamily: UI_FONT,
              fontSize: '30px',
              fontStyle: 'bold',
              color: theme.titleColor,
              stroke: '#0b1220',
              strokeThickness: 6,
            })
            .setOrigin(0.5),
        );
      } else if (section.key === 'subtitle' && data.subtitle) {
        card.add(
          this.add
            .text(0, centerY, data.subtitle, {
              fontFamily: UI_FONT,
              fontSize: '16px',
              color: '#cbd5e1',
            })
            .setOrigin(0.5),
        );
      } else if (section.key === 'stats') {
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
      } else if (section.key === 'buttons') {
        buttons.forEach((btn, idx) => {
          const btnY = y + btnH / 2 + idx * (btnH + btnGap);
          card.add(
            createPillButton(
              this,
              0,
              btnY,
              btnW,
              btnH,
              btn.label,
              btn.style.topColor,
              btn.style.bottomColor,
              btn.style.textColor,
              () => {
                if (btn.style.soundEffect === 'dock') {
                  sound.playDock();
                } else {
                  sound.playTap();
                }
                btn.onClick();
              },
              '18px',
            ),
          );
        });
      }
      y += section.h + section.gapAfter;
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
