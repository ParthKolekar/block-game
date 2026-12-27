import type Phaser from 'phaser';
import { PALETTE } from '../../../shared/palette';
import {
  BELT_RECT,
  getBeltPoint,
  GRAB_RADIUS,
  JAM_GRACE_MS,
  LOOP_BOTTOM,
  LOOP_H,
  LOOP_LEFT,
  LOOP_MID_Y,
  LOOP_PERIMETER,
  LOOP_RIGHT,
  LOOP_TOP,
  LOOP_W,
  loopDistance,
  type Point,
  SLOT_SPACING,
  TRACK_W,
  TRANSFER_RADIUS,
} from '../layout';
import { CENTRAL_BELT_CAPACITY, PART_MAP } from '../parts';
import { ASSEMBLR_TEX } from '../textures';
import type { PartKey } from '../types';

export interface BeltPallet {
  index: number;
  part: PartKey | null;
  container: Phaser.GameObjects.Container;
  pad: Phaser.GameObjects.Graphics;
  sprite: Phaser.GameObjects.Image;
}

/** Revolving clockwise 16-pallet rectangular belt. */
export class CentralBelt {
  private scene: Phaser.Scene;
  private beltProgress = 0;
  private pallets: BeltPallet[] = [];
  private tiles: {
    top: Phaser.GameObjects.TileSprite;
    right: Phaser.GameObjects.TileSprite;
    bottom: Phaser.GameObjects.TileSprite;
    left: Phaser.GameObjects.TileSprite;
  };
  private courtyardGfx: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;

    const housing = scene.add.graphics().setDepth(6);
    housing.fillStyle(0x020617, 0.45);
    housing.fillRoundedRect(BELT_RECT.x - 6, BELT_RECT.y - 2, BELT_RECT.w + 12, BELT_RECT.h + 12, 22);
    housing.fillStyle(0x0f172a, 1);
    housing.fillRoundedRect(BELT_RECT.x - 4, BELT_RECT.y - 4, BELT_RECT.w + 8, BELT_RECT.h + 8, 18);

    // Bottom and left use angle=180 (not flipX/flipY) so UV scroll matches chevron direction.
    const top = scene.add
      .tileSprite(270, LOOP_TOP, LOOP_W + TRACK_W, TRACK_W, ASSEMBLR_TEX.beltH)
      .setDepth(8);
    const bottom = scene.add
      .tileSprite(270, LOOP_BOTTOM, LOOP_W + TRACK_W, TRACK_W, ASSEMBLR_TEX.beltH)
      .setAngle(180)
      .setDepth(8);
    const right = scene.add
      .tileSprite(LOOP_RIGHT, LOOP_MID_Y, TRACK_W, LOOP_H + TRACK_W, ASSEMBLR_TEX.beltV)
      .setDepth(8);
    const left = scene.add
      .tileSprite(LOOP_LEFT, LOOP_MID_Y, TRACK_W, LOOP_H + TRACK_W, ASSEMBLR_TEX.beltV)
      .setAngle(180)
      .setDepth(8);
    this.tiles = { top, right, bottom, left };

    const corners: Point[] = [
      { x: LOOP_LEFT, y: LOOP_TOP },
      { x: LOOP_RIGHT, y: LOOP_TOP },
      { x: LOOP_RIGHT, y: LOOP_BOTTOM },
      { x: LOOP_LEFT, y: LOOP_BOTTOM },
    ];
    const cornerGfx = scene.add.graphics().setDepth(9);
    for (const c of corners) {
      cornerGfx.fillStyle(0x1e293b, 1);
      cornerGfx.fillRoundedRect(c.x - 21, c.y - 21, 42, 42, 10);
      cornerGfx.lineStyle(2, 0x334155, 0.9);
      cornerGfx.strokeRoundedRect(c.x - 20, c.y - 20, 40, 40, 10);
      cornerGfx.fillStyle(0x475569, 0.8);
      cornerGfx.fillCircle(c.x, c.y, 4);
    }

    const border = scene.add.graphics().setDepth(10);
    border.lineStyle(3, 0x475569, 0.9);
    border.strokeRoundedRect(BELT_RECT.x, BELT_RECT.y, BELT_RECT.w, BELT_RECT.h, 16);

    const innerX = BELT_RECT.x + TRACK_W;
    const innerY = BELT_RECT.y + TRACK_W;
    const innerW = BELT_RECT.w - TRACK_W * 2;
    const innerH = BELT_RECT.h - TRACK_W * 2;
    const pit = scene.add.graphics().setDepth(10);
    pit.fillStyle(0x09101c, 0.98);
    pit.fillRoundedRect(innerX + 2, innerY + 2, innerW - 4, innerH - 4, 14);
    pit.lineStyle(2, 0x334155, 0.85);
    pit.strokeRoundedRect(innerX + 2, innerY + 2, innerW - 4, innerH - 4, 14);
    pit.fillStyle(0x475569, 0.7);
    pit.fillCircle(innerX + 14, innerY + 14, 3);
    pit.fillCircle(innerX + innerW - 14, innerY + 14, 3);
    pit.fillCircle(innerX + 14, innerY + innerH - 14, 3);
    pit.fillCircle(innerX + innerW - 14, innerY + innerH - 14, 3);

    this.courtyardGfx = scene.add.graphics().setDepth(11);

    for (let i = 0; i < CENTRAL_BELT_CAPACITY; i++) {
      const container = scene.add.container(0, 0).setDepth(16);
      const pad = scene.add.graphics();
      const sprite = scene.add
        .image(0, 0, ASSEMBLR_TEX.part('gear'))
        .setDisplaySize(32, 32)
        .setVisible(false);
      container.add([pad, sprite]);

      const pallet: BeltPallet = { index: i, part: null, container, pad, sprite };
      this.pallets.push(pallet);
      this.redrawPallet(pallet, false);
    }

    this.positionPallets();
  }

  step(speed: number, dtSec: number): void {
    this.tiles.top.tilePositionX -= speed * dtSec;
    this.tiles.bottom.tilePositionX -= speed * dtSec;
    this.tiles.right.tilePositionY -= speed * dtSec;
    this.tiles.left.tilePositionY -= speed * dtSec;

    this.beltProgress = (this.beltProgress + speed * dtSec) % LOOP_PERIMETER;
    this.positionPallets();
  }

  getOccupiedCount(): number {
    let count = 0;
    for (const pallet of this.pallets) {
      if (pallet.part !== null) count += 1;
    }
    return count;
  }

  tryLoadAtGate(gateS: number, part: PartKey): boolean {
    let best: BeltPallet | null = null;
    let bestDist = Infinity;
    for (const pallet of this.pallets) {
      if (pallet.part !== null) continue;
      const d = loopDistance(this.getPalletS(pallet.index), gateS);
      if (d <= TRANSFER_RADIUS && d < bestDist) {
        bestDist = d;
        best = pallet;
      }
    }
    if (!best) return false;

    best.part = part;
    this.redrawPallet(best, false);
    this.scene.tweens.add({
      targets: best.sprite,
      scale: { from: 0.25, to: 29 / 64 },
      duration: 130,
      ease: 'Back.easeOut',
    });
    return true;
  }

  tryTakeMatchingPart(
    intakeS: number,
    needsPart: (part: PartKey) => boolean,
  ): { part: PartKey; x: number; y: number } | null {
    for (const pallet of this.pallets) {
      if (!pallet.part || !needsPart(pallet.part)) continue;
      const ps = this.getPalletS(pallet.index);
      if (loopDistance(ps, intakeS) > GRAB_RADIUS) continue;

      const part = pallet.part;
      const pt = getBeltPoint(ps);
      pallet.part = null;
      this.redrawPallet(pallet, false);
      return { part, x: pt.x, y: pt.y };
    }
    return null;
  }

  setDangerBlink(danger: boolean): void {
    for (const pallet of this.pallets) {
      this.redrawPallet(pallet, danger);
    }
  }

  updateJamRing(jamTimerMs: number): void {
    const jamRatio = Math.min(1, jamTimerMs / JAM_GRACE_MS);
    this.courtyardGfx.clear();

    if (jamRatio > 0) {
      // Frame the courtyard perimeter in red so the centered South robot stays unobstructed.
      const x = BELT_RECT.x + TRACK_W + 4;
      const y = BELT_RECT.y + TRACK_W + 4;
      const w = BELT_RECT.w - TRACK_W * 2 - 8;
      const h = BELT_RECT.h - TRACK_W * 2 - 8;
      this.courtyardGfx.lineStyle(5, 0xef4444, 0.35 + jamRatio * 0.6);
      this.courtyardGfx.strokeRoundedRect(x, y, w, h, 12);
      this.courtyardGfx.fillStyle(0xef4444, 0.14 * jamRatio);
      this.courtyardGfx.fillRoundedRect(x, y, w, h, 12);
    }
  }

  private getPalletS(index: number): number {
    return (index * SLOT_SPACING + this.beltProgress) % LOOP_PERIMETER;
  }

  private positionPallets(): void {
    for (const pallet of this.pallets) {
      const pt = getBeltPoint(this.getPalletS(pallet.index));
      pallet.container.setPosition(pt.x, pt.y);
    }
  }

  private redrawPallet(pallet: BeltPallet, highlightDanger: boolean): void {
    pallet.pad.clear();
    if (!pallet.part) {
      pallet.pad.fillStyle(0x0f172a, 0.72);
      pallet.pad.fillRoundedRect(-14, -14, 28, 28, 7);
      pallet.pad.lineStyle(1.2, 0x334155, 0.55);
      pallet.pad.strokeRoundedRect(-14, -14, 28, 28, 7);
      pallet.sprite.setVisible(false);
      return;
    }

    const entry = PALETTE[PART_MAP[pallet.part].color];
    pallet.pad.fillStyle(0x0f172a, 0.92);
    pallet.pad.fillRoundedRect(-17, -17, 34, 34, 8);
    pallet.pad.lineStyle(2, highlightDanger ? 0xf87171 : entry.color, 0.92);
    pallet.pad.strokeRoundedRect(-17, -17, 34, 34, 8);

    pallet.sprite.setTexture(ASSEMBLR_TEX.part(pallet.part)).setDisplaySize(29, 29).setVisible(true);
  }
}
