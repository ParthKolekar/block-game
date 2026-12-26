import Phaser from 'phaser';
import { PALETTE, UI_FONT } from '../../../shared/palette';
import type { ColorKey } from '../../../shared/types';
import { PIXEL_DRONES_TEX } from '../textures';
import type { DroneSpec } from '../types';

const ROTOR_OFFSETS: [number, number][] = [
  [-23, -23],
  [23, -23],
  [-23, 23],
  [23, 23],
];

/**
 * Reusable visual + lightweight animation wrapper for a quad-rotor drone.
 * Used on conveyor belts, in active dock slots, and in menu/hub previews.
 */
export class DroneSprite extends Phaser.GameObjects.Container {
  public readonly spec: DroneSpec;
  public readonly bodyImage: Phaser.GameObjects.Image;
  public readonly ammoText: Phaser.GameObjects.Text;
  public readonly statusRing: Phaser.GameObjects.Arc;
  private readonly rig: Phaser.GameObjects.Container;
  private readonly chassis: Phaser.GameObjects.Container;
  private readonly rotors: Phaser.GameObjects.Image[] = [];
  private rotorSpeed = 0.28;
  private hitZone: Phaser.GameObjects.Zone;

  constructor(scene: Phaser.Scene, x: number, y: number, spec: DroneSpec) {
    super(scene, x, y);
    this.spec = spec;

    const palette = PALETTE[spec.color];

    this.statusRing = scene.add.circle(0, 0, 38, palette.glow, 0);
    this.statusRing.setStrokeStyle(3, palette.glow, 0);
    this.add(this.statusRing);

    // Rig translates on recoil so chassis + rotors + badge always move together
    this.rig = scene.add.container(0, 0);
    this.add(this.rig);

    // Chassis rotates toward target so all 4 rotors stay locked onto the drone arms
    this.chassis = scene.add.container(0, 0);
    this.rig.add(this.chassis);

    this.bodyImage = scene.add.image(0, 0, PIXEL_DRONES_TEX.drone(spec.color));
    this.chassis.add(this.bodyImage);

    for (const [rx, ry] of ROTOR_OFFSETS) {
      const rotor = scene.add.image(rx, ry, PIXEL_DRONES_TEX.rotor);
      rotor.setRotation(Math.random() * Math.PI);
      this.rotors.push(rotor);
      this.chassis.add(rotor);
    }

    this.ammoText = scene.add
      .text(0, -1, String(spec.ammo), {
        fontFamily: UI_FONT,
        fontSize: '21px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#0f172a',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    this.rig.add(this.ammoText);

    this.hitZone = scene.add.zone(0, 0, 82, 82);
    this.add(this.hitZone);

    scene.add.existing(this);
  }

  get color(): ColorKey {
    return this.spec.color;
  }

  get hitArea(): Phaser.GameObjects.Zone {
    return this.hitZone;
  }

  setBaseScale(scale: number): void {
    this.setScale(scale);
  }

  setRotorSpeed(speed: number): void {
    this.rotorSpeed = speed;
  }

  updateAmmo(ammo: number): void {
    this.spec.ammo = Math.max(0, ammo);
    this.ammoText.setText(String(this.spec.ammo));
    this.scene.tweens.add({
      targets: this.ammoText,
      scale: { from: 1.32, to: 1 },
      duration: 120,
      ease: 'Back.easeOut',
    });
  }

  setReadyHighlight(enabled: boolean): void {
    const palette = PALETTE[this.spec.color];
    if (enabled) {
      this.statusRing.setStrokeStyle(3.2, palette.glow, 0.85);
      this.statusRing.setFillStyle(palette.glow, 0.08);
    } else {
      this.statusRing.setStrokeStyle(0, palette.glow, 0);
      this.statusRing.setFillStyle(palette.glow, 0);
    }
  }

  setWaitingState(state: 'active' | 'waiting' | 'jammed'): void {
    const palette = PALETTE[this.spec.color];
    if (state === 'jammed') {
      this.statusRing.setStrokeStyle(3.5, 0xf87171, 0.95);
      this.statusRing.setFillStyle(0xef4444, 0.14);
      this.setRotorSpeed(0.08);
    } else if (state === 'waiting') {
      this.statusRing.setStrokeStyle(3, 0xfbbf24, 0.72);
      this.statusRing.setFillStyle(0xfbbf24, 0.06);
      this.setRotorSpeed(0.14);
    } else {
      this.statusRing.setStrokeStyle(3, palette.glow, 0.8);
      this.statusRing.setFillStyle(palette.glow, 0.09);
      this.setRotorSpeed(0.38);
    }
  }

  playRecoil(targetX: number, targetY: number): void {
    const angle = Math.atan2(targetY - this.y, targetX - this.x);
    const kick = 4.5;
    this.scene.tweens.killTweensOf(this.rig);
    this.rig.setPosition(0, 0);
    this.scene.tweens.add({
      targets: this.rig,
      x: -Math.cos(angle) * kick,
      y: -Math.sin(angle) * kick,
      duration: 50,
      yoyo: true,
      ease: 'Quad.easeOut',
    });

    const desiredRot = Phaser.Math.Clamp((angle + Math.PI / 2) * 0.35, -0.45, 0.45);
    this.scene.tweens.killTweensOf(this.chassis);
    this.scene.tweens.add({
      targets: this.chassis,
      rotation: desiredRot,
      duration: 75,
      ease: 'Quad.easeOut',
    });
  }

  step(delta: number): void {
    const stepRad = (delta / 16.667) * this.rotorSpeed;
    for (let i = 0; i < this.rotors.length; i++) {
      const dir = i % 2 === 0 ? 1 : -1;
      this.rotors[i].rotation += stepRad * dir;
    }
  }
}
