import type Phaser from 'phaser';
import { sound } from '../../../shared/audio';
import { UI_FONT } from '../../../shared/palette';
import { navigateToHub } from '../../../shared/routing';
import { createIconButton } from '../../../shared/ui';
import { TOTAL_CUSTOMERS } from '../parts';

/** Top bar HUD: home, customer progress pill, 1x/2x speed toggle, restart, and mute. */
export class GameHud {
  private progressFill: Phaser.GameObjects.Graphics;
  private progressText: Phaser.GameObjects.Text;
  private speedBtnText: Phaser.GameObjects.Text;
  private soundBtn: { container: Phaser.GameObjects.Container; redraw: (icon: 'sound' | 'muted') => void };
  private speedMultiplier = 1;

  constructor(scene: Phaser.Scene, width: number, onRestart: () => void) {
    createIconButton(scene, 34, 30, 'home', () => {
      sound.playTap();
      navigateToHub(scene);
    });

    const pillW = 164;
    const pillH = 36;
    const pillBg = scene.add.graphics();
    pillBg.fillStyle(0x0f172a, 0.92);
    pillBg.fillRoundedRect(width / 2 - pillW / 2, 12, pillW, pillH, 14);
    pillBg.lineStyle(1.6, 0x334155, 0.9);
    pillBg.strokeRoundedRect(width / 2 - pillW / 2, 12, pillW, pillH, 14);

    this.progressFill = scene.add.graphics();
    this.progressText = scene.add
      .text(width / 2, 30, `0 / ${TOTAL_CUSTOMERS}`, {
        fontFamily: UI_FONT,
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#f8fafc',
        letterSpacing: 0.6,
      })
      .setOrigin(0.5);

    const speedBox = scene.add.container(406, 30);
    const sBg = scene.add.graphics();
    sBg.fillStyle(0x1e293b, 0.95);
    sBg.fillRoundedRect(-24, -18, 48, 36, 11);
    sBg.lineStyle(1.5, 0x475569, 0.75);
    sBg.strokeRoundedRect(-24, -18, 48, 36, 11);
    speedBox.add(sBg);

    this.speedBtnText = scene.add
      .text(0, 0, `${this.speedMultiplier}×`, {
        fontFamily: UI_FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#e2e8f0',
      })
      .setOrigin(0.5);
    speedBox.add(this.speedBtnText);

    const speedZone = scene.add.zone(0, 0, 52, 42).setInteractive({ useHandCursor: true });
    speedBox.add(speedZone);
    speedZone.on('pointerdown', () => {
      sound.unlock();
      sound.playTap();
      this.speedMultiplier = this.speedMultiplier === 1 ? 2 : 1;
      this.speedBtnText.setText(`${this.speedMultiplier}×`);
      this.speedBtnText.setColor(this.speedMultiplier > 1 ? '#ffb423' : '#e2e8f0');
      scene.tweens.add({
        targets: speedBox,
        scale: { from: 0.9, to: 1 },
        duration: 120,
        ease: 'Back.easeOut',
      });
    });

    createIconButton(scene, 458, 30, 'restart', onRestart);

    this.soundBtn = createIconButton(
      scene,
      506,
      30,
      sound.isMuted() ? 'muted' : 'sound',
      () => {
        const muted = sound.toggleMute();
        this.soundBtn.redraw(muted ? 'muted' : 'sound');
        if (!muted) sound.playTap();
      },
    );
  }

  getSpeedMultiplier(): number {
    return this.speedMultiplier;
  }

  refreshProgress(customersServed: number): void {
    const ratio = Math.min(1, customersServed / TOTAL_CUSTOMERS);
    this.progressFill.clear();
    if (ratio > 0) {
      this.progressFill.fillStyle(0x22c55e, 0.28);
      this.progressFill.fillRoundedRect(270 - 80, 14, 160 * ratio, 32, 12);
    }
    this.progressText.setText(`${customersServed} / ${TOTAL_CUSTOMERS}`);
  }
}
