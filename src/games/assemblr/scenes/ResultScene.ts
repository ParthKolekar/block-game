import Phaser from 'phaser';
import { sound } from '../../../shared/audio';
import { UI_FONT } from '../../../shared/palette';
import { navigateToHub } from '../../../shared/routing';
import { createPillButton, drawBlueprintBackground } from '../../../shared/ui';
import { ASSEMBLR_SCENES, TOTAL_CUSTOMERS } from '../parts';
import { ASSEMBLR_TEX } from '../textures';
import type { AssemblrResultData } from '../types';

export class AssemblrResultScene extends Phaser.Scene {
  private resultData!: AssemblrResultData;

  constructor() {
    super(ASSEMBLR_SCENES.result);
  }

  init(data: AssemblrResultData): void {
    this.resultData = {
      won: data.won ?? false,
      customersServed: data.customersServed ?? 0,
      totalCustomers: data.totalCustomers ?? TOTAL_CUSTOMERS,
      partsDelivered: data.partsDelivered ?? 0,
      elapsedSeconds: data.elapsedSeconds ?? 0,
    };
  }

  create(): void {
    const { width, height } = this.scale;
    const { won, customersServed, totalCustomers, partsDelivered, elapsedSeconds } = this.resultData;

    drawBlueprintBackground(this, width, height);

    const cardW = 432;
    const cardH = 384;
    const card = this.add.container(width / 2, height / 2 - 12);

    const bg = this.add.graphics();
    bg.fillStyle(0x131e33, 0.96);
    bg.fillRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 28);
    bg.lineStyle(2.5, won ? 0x4ade80 : 0xf46c46, 0.85);
    bg.strokeRoundedRect(-cardW / 2, -cardH / 2, cardW, cardH, 28);
    card.add(bg);

    // Decorative assembled machine icon
    const icon = this.add
      .image(0, -118, ASSEMBLR_TEX.machine(won ? 19 : Math.max(0, Math.min(19, customersServed))))
      .setDisplaySize(76, 76);
    card.add(icon);
    this.tweens.add({
      targets: icon,
      y: -124,
      duration: 950,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    card.add(
      this.add
        .text(0, -56, won ? 'COMPLETE' : 'BELT JAMMED', {
          fontFamily: UI_FONT,
          fontSize: '30px',
          fontStyle: 'bold',
          color: won ? '#4ade80' : '#f8fafc',
          stroke: '#0f172a',
          strokeThickness: 6,
        })
        .setOrigin(0.5),
    );

    const mins = Math.floor(elapsedSeconds / 60);
    const secs = Math.floor(elapsedSeconds % 60);
    const timeStr = `${mins}:${secs.toString().padStart(2, '0')}`;

    const stats: Array<[string, string]> = [
      ['MACHINES', `${customersServed} / ${totalCustomers}`],
      ['PARTS', `${partsDelivered}`],
      ['TIME', timeStr],
    ];

    const tileW = 114;
    const tileGap = 12;
    stats.forEach(([label, value], idx) => {
      const sx = (idx - 1) * (tileW + tileGap);
      const sy = 24;

      const tile = this.add.graphics();
      tile.fillStyle(0x0b1220, 0.92);
      tile.fillRoundedRect(sx - tileW / 2, sy - 30, tileW, 60, 14);
      tile.lineStyle(1.5, 0x334155, 0.8);
      tile.strokeRoundedRect(sx - tileW / 2, sy - 30, tileW, 60, 14);
      card.add(tile);

      card.add(
        this.add
          .text(sx, sy - 11, label, {
            fontFamily: UI_FONT,
            fontSize: '11px',
            fontStyle: 'bold',
            color: '#64748b',
            letterSpacing: 1.2,
          })
          .setOrigin(0.5),
      );
      card.add(
        this.add
          .text(sx, sy + 11, value, {
            fontFamily: UI_FONT,
            fontSize: '19px',
            fontStyle: 'bold',
            color: '#f8fafc',
          })
          .setOrigin(0.5),
      );
    });

    card.add(
      createPillButton(
        this,
        0,
        120,
        204,
        46,
        'PLAY AGAIN',
        0x22c55e,
        0x16a34a,
        '#052e16',
        () => {
          sound.playDock();
          this.scene.start(ASSEMBLR_SCENES.game);
        },
        '17px',
      ),
    );

    this.add.existing(
      createPillButton(
        this,
        width / 2,
        height / 2 + 232,
        180,
        44,
        'HUB',
        0x334155,
        0x1e293b,
        '#e2e8f0',
        () => {
          sound.playTap();
          navigateToHub(this);
        },
        '16px',
      ),
    );

    card.setScale(0.92).setAlpha(0);
    this.tweens.add({
      targets: card,
      scale: 1,
      alpha: 1,
      duration: 240,
      ease: 'Back.easeOut',
    });
  }
}
