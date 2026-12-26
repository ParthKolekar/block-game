import Phaser from 'phaser';
import { PALETTE, UI_FONT } from '../../../shared/palette';
import type { ColorKey } from '../../../shared/types';
import { PIXEL_ANTS_TEX } from '../textures';
import type { ColonyBlockSpec } from '../types';

/**
 * Interactive color-coded colony block placed on conveyor belts & active dock pads.
 * Displays its accessibility glyph and remaining number of ants to spawn.
 */
export class ColonyBlockSprite extends Phaser.GameObjects.Container {
  public readonly spec: ColonyBlockSpec;
  public readonly bodyImage: Phaser.GameObjects.Image;
  public readonly countText: Phaser.GameObjects.Text;
  public readonly statusRing: Phaser.GameObjects.Rectangle;
  private hitZone: Phaser.GameObjects.Zone;

  constructor(scene: Phaser.Scene, x: number, y: number, spec: ColonyBlockSpec) {
    super(scene, x, y);
    this.spec = spec;
    const palette = PALETTE[spec.color];

    this.statusRing = scene.add.rectangle(0, -1, 70, 70, palette.glow, 0);
    this.statusRing.setStrokeStyle(3, palette.glow, 0);
    this.add(this.statusRing);

    this.bodyImage = scene.add.image(0, 0, PIXEL_ANTS_TEX.colony(spec.color));
    this.add(this.bodyImage);

    this.countText = scene.add
      .text(0, 4, String(spec.antsLeft), {
        fontFamily: UI_FONT,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0f172a',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    this.add(this.countText);

    this.hitZone = scene.add.zone(0, 0, 78, 78);
    this.add(this.hitZone);

    scene.add.existing(this);
  }

  get color(): ColorKey {
    return this.spec.color;
  }

  get hitArea(): Phaser.GameObjects.Zone {
    return this.hitZone;
  }

  updateCount(antsLeft: number): void {
    this.spec.antsLeft = Math.max(0, antsLeft);
    this.countText.setText(String(this.spec.antsLeft));
    this.scene.tweens.add({
      targets: this.bodyImage,
      scale: { from: 1.07, to: 1 },
      duration: 95,
      ease: 'Quad.easeOut',
    });
  }

  setReadyHighlight(enabled: boolean): void {
    const palette = PALETTE[this.spec.color];
    if (enabled) {
      this.statusRing.setStrokeStyle(3, palette.glow, 0.85);
      this.statusRing.setFillStyle(palette.glow, 0.08);
    } else {
      this.statusRing.setStrokeStyle(0, palette.glow, 0);
      this.statusRing.setFillStyle(palette.glow, 0);
    }
  }

  setStatus(state: 'active' | 'capped' | 'waiting' | 'jammed'): void {
    const palette = PALETTE[this.spec.color];
    if (state === 'jammed') {
      this.statusRing.setStrokeStyle(3.2, 0xe52d6d, 0.95);
      this.statusRing.setFillStyle(0xe52d6d, 0.14);
    } else if (state === 'waiting') {
      this.statusRing.setStrokeStyle(2.6, 0xffb423, 0.72);
      this.statusRing.setFillStyle(0xffb423, 0.06);
    } else if (state === 'capped') {
      this.statusRing.setStrokeStyle(2.4, 0x00cccb, 0.65);
      this.statusRing.setFillStyle(0x00cccb, 0.05);
    } else {
      this.statusRing.setStrokeStyle(2.8, palette.glow, 0.85);
      this.statusRing.setFillStyle(palette.glow, 0.09);
    }
  }
}
