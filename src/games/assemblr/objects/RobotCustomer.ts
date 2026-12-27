import Phaser from 'phaser';
import { sound } from '../../../shared/audio';
import { PALETTE, UI_FONT } from '../../../shared/palette';
import { getOrderRemainingCount, isOrderComplete, PART_MAP } from '../parts';
import { ASSEMBLR_TEX } from '../textures';
import type { PartKey, RobotOrder, RobotSide } from '../types';

export type RobotState = 'empty' | 'arriving' | 'active' | 'assembling' | 'despawning';

interface OrderBadge {
  part: PartKey;
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  icon: Phaser.GameObjects.Image;
  countText: Phaser.GameObjects.Text;
  checkIcon: Phaser.GameObjects.Image;
}

export class RobotCustomer extends Phaser.GameObjects.Container {
  readonly side: RobotSide;
  readonly homeX: number;
  readonly homeY: number;
  /** World coordinates where the robot's grabber arm meets the central belt centerline. */
  readonly intakeX: number;
  readonly intakeY: number;

  state: RobotState = 'empty';
  order: RobotOrder | null = null;
  grabCooldownMs = 0;

  private bodyRig: Phaser.GameObjects.Container;
  private bodySprite: Phaser.GameObjects.Image;
  private machineBadge: Phaser.GameObjects.Container;
  private machineIcon: Phaser.GameObjects.Image;
  private armGfx: Phaser.GameObjects.Graphics;
  private orderContainer: Phaser.GameObjects.Container;
  private orderBg: Phaser.GameObjects.Graphics;
  private badges: OrderBadge[] = [];
  private fxLayer: Phaser.GameObjects.Container;

  private armExtend = 0;
  private idlePhase = Math.random() * Math.PI * 2;
  private recipeNameText: Phaser.GameObjects.Text | null = null;

  constructor(
    scene: Phaser.Scene,
    side: RobotSide,
    homeX: number,
    homeY: number,
    intakeX: number,
    intakeY: number,
  ) {
    super(scene, homeX, homeY);
    this.side = side;
    this.homeX = homeX;
    this.homeY = homeY;
    this.intakeX = intakeX;
    this.intakeY = intakeY;

    this.armGfx = scene.add.graphics();
    this.add(this.armGfx);

    this.bodyRig = scene.add.container(0, 0);
    this.add(this.bodyRig);

    this.bodySprite = scene.add.image(0, 0, ASSEMBLR_TEX.robot(0)).setScale(0.84);
    this.bodyRig.add(this.bodySprite);

    // Small decorative machine preview badge anchored to bottom-right of robot
    this.machineBadge = scene.add.container(22, 15);
    const badgeBg = scene.add.graphics();
    badgeBg.fillStyle(0xffffff, 0.96);
    badgeBg.fillRoundedRect(-12, -12, 24, 24, 6);
    badgeBg.lineStyle(1.4, 0x0f172a, 0.7);
    badgeBg.strokeRoundedRect(-12, -12, 24, 24, 6);
    this.machineIcon = scene.add.image(0, 0, ASSEMBLR_TEX.machine(0)).setDisplaySize(20, 20);
    this.machineBadge.add([badgeBg, this.machineIcon]);
    this.bodyRig.add(this.machineBadge);

    this.orderContainer = scene.add.container(0, 0);
    this.orderBg = scene.add.graphics();
    this.orderContainer.add(this.orderBg);
    this.add(this.orderContainer);

    this.fxLayer = scene.add.container(0, 0);
    this.add(this.fxLayer);

    this.positionOrderContainer();
    this.drawArm(0, 0x64748b);
    this.setVisible(false);
    scene.add.existing(this);
  }

  private positionOrderContainer(): void {
    switch (this.side) {
      case 'north':
        this.orderContainer.setPosition(0, -48);
        break;
      case 'south':
        this.orderContainer.setPosition(0, 48);
        break;
      case 'west':
        this.orderContainer.setPosition(-2, 50);
        break;
      case 'east':
        this.orderContainer.setPosition(2, 50);
        break;
    }
  }

  private getSlideOffset(): { dx: number; dy: number } {
    switch (this.side) {
      case 'north':
        return { dx: 0, dy: -90 };
      case 'south':
        return { dx: 0, dy: 90 };
      case 'west':
        return { dx: -96, dy: 0 };
      case 'east':
        return { dx: 96, dy: 0 };
    }
  }

  private drawArm(extendRatio: number, clawColor: number): void {
    this.armGfx.clear();
    const dx = this.intakeX - this.homeX;
    const dy = this.intakeY - this.homeY;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ux = dx / len;
    const uy = dy / len;
    const reach = 18 + (len - 18) * extendRatio;
    const ex = ux * reach;
    const ey = uy * reach;

    // Arm strut
    this.armGfx.lineStyle(8, 0x0f172a, 0.95);
    this.armGfx.lineBetween(ux * 14, uy * 14, ex, ey);
    this.armGfx.lineStyle(4.5, 0x64748b, 1);
    this.armGfx.lineBetween(ux * 14, uy * 14, ex, ey);

    // Pincer head
    const px = -uy;
    const py = ux;
    const spread = 6 + extendRatio * 3;
    this.armGfx.lineStyle(3.2, clawColor, 1);
    this.armGfx.lineBetween(ex + px * spread, ey + py * spread, ex + ux * 8 + px * 4, ey + uy * 8 + py * 4);
    this.armGfx.lineBetween(ex - px * spread, ey - py * spread, ex + ux * 8 - px * 4, ey + uy * 8 - py * 4);
    this.armGfx.fillStyle(clawColor, 1);
    this.armGfx.fillCircle(ex, ey, 4);
  }

  needsPart(part: PartKey): boolean {
    if (this.state !== 'active' || !this.order) return false;
    return getOrderRemainingCount(this.order, part) > 0;
  }

  isActiveOrder(): boolean {
    return this.state === 'active' && this.order !== null;
  }

  step(deltaMs: number): void {
    if (this.grabCooldownMs > 0) {
      this.grabCooldownMs = Math.max(0, this.grabCooldownMs - deltaMs);
    }
    if (this.state === 'active') {
      this.idlePhase += (deltaMs / 1000) * 3.2;
      this.bodyRig.y = Math.sin(this.idlePhase) * 1.6;
    }
    if (this.armExtend > 0 && this.state === 'active') {
      this.armExtend = Math.max(0, this.armExtend - deltaMs / 180);
      this.drawArm(this.armExtend, this.armExtend > 0.2 ? 0x4ade80 : 0x64748b);
    }
  }

  arriveWithOrder(order: RobotOrder, delayMs = 0): void {
    this.scene.tweens.killTweensOf([this, this.bodyRig, this.orderContainer, this.machineBadge]);
    this.fxLayer.removeAll(true);
    this.order = order;
    this.state = 'arriving';
    this.grabCooldownMs = 0;
    this.armExtend = 0;

    this.bodySprite.setTexture(ASSEMBLR_TEX.robot(order.recipe.frameTier));
    this.bodySprite.setScale(0.84);
    this.machineIcon.setTexture(ASSEMBLR_TEX.machine(order.recipe.id)).setDisplaySize(20, 20);
    this.machineBadge.setScale(1).setAlpha(1).setVisible(true);
    this.bodyRig.setPosition(0, 0).setScale(1).setAlpha(1);
    this.rebuildOrderTray();
    this.drawArm(0, 0x64748b);

    const { dx, dy } = this.getSlideOffset();
    this.setPosition(this.homeX + dx, this.homeY + dy);
    this.setAlpha(0);
    this.setVisible(true);
    this.orderContainer.setScale(0.6).setAlpha(0);

    this.scene.tweens.add({
      targets: this,
      x: this.homeX,
      y: this.homeY,
      alpha: 1,
      delay: delayMs,
      duration: 320,
      ease: 'Back.easeOut',
      onComplete: () => {
        if (this.state !== 'arriving') return;
        this.state = 'active';
        this.scene.tweens.add({
          targets: this.orderContainer,
          scale: 1,
          alpha: 1,
          duration: 180,
          ease: 'Back.easeOut',
        });
      },
    });
  }

  hideEmpty(): void {
    this.scene.tweens.killTweensOf([this, this.bodyRig, this.orderContainer, this.machineBadge]);
    this.fxLayer.removeAll(true);
    this.order = null;
    this.state = 'empty';
    this.setVisible(false);
  }

  /**
   * Grabs a part from the central belt, updates the order tray, and returns
   * true if this delivery completed the robot's machine order.
   */
  deliverPart(part: PartKey, fromWorldX: number, fromWorldY: number): boolean {
    if (!this.order || this.state !== 'active') return false;
    const item = this.order.items.find((i) => i.part === part);
    if (!item || item.delivered >= item.required) return false;

    item.delivered += 1;
    this.grabCooldownMs = 120;
    this.armExtend = 1;
    this.drawArm(1, PALETTE[PART_MAP[part].color].light);
    sound.playGrab();

    // Animate grabbed part snapping from belt into robot torso
    const flying = this.scene.add
      .image(fromWorldX, fromWorldY, ASSEMBLR_TEX.part(part))
      .setDisplaySize(32, 32)
      .setDepth(40);

    this.scene.tweens.add({
      targets: flying,
      x: this.homeX,
      y: this.homeY,
      scale: { from: 0.58, to: 0.25 },
      duration: 170,
      ease: 'Quad.easeIn',
      onComplete: () => {
        flying.destroy();
        this.spawnSparkBurst(0, 0, PALETTE[PART_MAP[part].color].light, 4);
      },
    });

    // Subtle chassis recoil
    this.scene.tweens.killTweensOf(this.bodyRig);
    this.bodyRig.setScale(1.12, 0.9);
    this.scene.tweens.add({
      targets: this.bodyRig,
      scaleX: 1,
      scaleY: 1,
      duration: 180,
      ease: 'Back.easeOut',
    });

    this.updateOrderBadges();

    if (isOrderComplete(this.order)) {
      this.state = 'assembling';
      return true;
    }
    return false;
  }

  /**
   * Plays the satisfying machine assembly animation:
   * parts converge on a glowing workbench, robot welds/bounces, the finished
   * machine pops out with sparks & steam, ships away, and the robot despawns.
   */
  playAssembleAndDespawn(onFinished: () => void): void {
    const completedOrder = this.order;
    if (!completedOrder) {
      onFinished();
      return;
    }

    this.state = 'assembling';
    this.armExtend = 0;
    this.drawArm(0, 0x4ade80);
    sound.playAssemble();

    // Flash & fold away order tray and preview badge
    this.scene.tweens.add({
      targets: [this.orderContainer, this.machineBadge],
      scale: 1.12,
      alpha: 0,
      duration: 210,
      ease: 'Quad.easeIn',
    });

    // Expand blueprint assembly halo
    const ring = this.scene.add.circle(0, 0, 14, 0x38bdf8, 0.16);
    ring.setStrokeStyle(3, 0x4ade80, 0.9);
    this.fxLayer.add(ring);
    this.scene.tweens.add({
      targets: ring,
      scale: 2.3,
      alpha: 0,
      duration: 620,
      ease: 'Quad.easeOut',
      onComplete: () => ring.destroy(),
    });

    // Converge each part used in the recipe toward the center workbench
    const allParts: PartKey[] = [];
    for (const item of completedOrder.items) {
      for (let i = 0; i < item.required; i++) {
        allParts.push(item.part);
      }
    }

    allParts.forEach((part, idx) => {
      const angle = (idx / Math.max(1, allParts.length)) * Math.PI * 2 - Math.PI / 2;
      const startX = Math.cos(angle) * 44;
      const startY = Math.sin(angle) * 44;
      const piece = this.scene.add
        .image(startX, startY, ASSEMBLR_TEX.part(part))
        .setDisplaySize(26, 26)
        .setAlpha(0);
      this.fxLayer.add(piece);

      this.scene.tweens.add({
        targets: piece,
        alpha: 1,
        x: Math.cos(angle) * 28,
        y: Math.sin(angle) * 28,
        duration: 130,
        delay: idx * 55,
        ease: 'Back.easeOut',
        onComplete: () => {
          this.scene.tweens.add({
            targets: piece,
            x: 0,
            y: -4,
            scale: 0.25,
            alpha: 0.2,
            duration: 190,
            ease: 'Quad.easeIn',
            onComplete: () => {
              piece.destroy();
              this.spawnSparkBurst(0, -4, 0xfef08a, 4);
            },
          });
        },
      });
    });

    // Rhythmic hammering / welding bounce on robot chassis
    this.scene.tweens.add({
      targets: this.bodyRig,
      scaleY: { from: 1, to: 0.84 },
      scaleX: { from: 1, to: 1.14 },
      duration: 110,
      yoyo: true,
      repeat: 3,
      ease: 'Sine.easeInOut',
    });

    // Reveal the finished assembled machine!
    const revealDelay = Math.max(380, allParts.length * 70 + 180);
    this.scene.time.delayedCall(revealDelay, () => {
      if (!this.scene) return;
      this.spawnSparkBurst(0, -6, 0x4ade80, 10);
      this.spawnSteamPuffs(0, -10, 4);

      const machine = this.scene.add
        .image(0, -6, ASSEMBLR_TEX.machine(completedOrder.recipe.id))
        .setDisplaySize(60, 60)
        .setScale(0.2);
      this.fxLayer.add(machine);

      const plusOne = this.scene.add
        .text(0, -40, '+1', {
          fontFamily: UI_FONT,
          fontSize: '18px',
          fontStyle: 'bold',
          color: '#4ade80',
          stroke: '#052e16',
          strokeThickness: 4,
        })
        .setOrigin(0.5)
        .setAlpha(0);
      this.fxLayer.add(plusOne);

      this.scene.tweens.add({
        targets: machine,
        scale: 1.05,
        duration: 240,
        ease: 'Back.easeOut',
      });

      this.scene.tweens.add({
        targets: plusOne,
        y: -64,
        alpha: { from: 1, to: 0 },
        duration: 650,
        ease: 'Quad.easeOut',
        onComplete: () => plusOne.destroy(),
      });

      // Ship out machine & despawn robot
      this.scene.time.delayedCall(460, () => {
        if (!this.scene) return;
        this.state = 'despawning';
        this.scene.tweens.add({
          targets: machine,
          y: -52,
          scale: 0.4,
          alpha: 0,
          duration: 280,
          ease: 'Quad.easeIn',
          onComplete: () => machine.destroy(),
        });

        const { dx, dy } = this.getSlideOffset();
        this.scene.tweens.add({
          targets: this,
          x: this.homeX + dx,
          y: this.homeY + dy,
          alpha: 0,
          duration: 260,
          ease: 'Quad.easeIn',
          onComplete: () => {
            this.fxLayer.removeAll(true);
            this.order = null;
            this.state = 'empty';
            onFinished();
          },
        });
      });
    });
  }

  private spawnSparkBurst(cx: number, cy: number, tint: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const dist = 16 + Math.random() * 20;
      const sp = this.scene.add
        .image(cx, cy, ASSEMBLR_TEX.spark)
        .setTint(tint)
        .setScale(0.75 + Math.random() * 0.5);
      this.fxLayer.add(sp);
      this.scene.tweens.add({
        targets: sp,
        x: cx + Math.cos(a) * dist,
        y: cy + Math.sin(a) * dist,
        scale: 0.1,
        alpha: 0,
        duration: 260 + Math.random() * 140,
        ease: 'Quad.easeOut',
        onComplete: () => sp.destroy(),
      });
    }
  }

  private spawnSteamPuffs(cx: number, cy: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const ox = (Math.random() - 0.5) * 30;
      const puff = this.scene.add
        .image(cx + ox, cy, ASSEMBLR_TEX.steam)
        .setScale(0.45)
        .setAlpha(0.75);
      this.fxLayer.add(puff);
      this.scene.tweens.add({
        targets: puff,
        y: cy - 22 - Math.random() * 16,
        x: cx + ox * 1.4,
        scale: 1.15,
        alpha: 0,
        duration: 460 + Math.random() * 160,
        ease: 'Quad.easeOut',
        onComplete: () => puff.destroy(),
      });
    }
  }

  private rebuildOrderTray(): void {
    for (const badge of this.badges) {
      badge.container.destroy();
    }
    this.badges = [];
    this.orderBg.clear();
    if (this.recipeNameText) {
      this.recipeNameText.destroy();
      this.recipeNameText = null;
    }

    if (!this.order) return;

    const items = this.order.items;
    const isHorizontal = this.side === 'north' || this.side === 'south';
    const badgeW = isHorizontal ? 38 : 42;
    const badgeH = 30;
    const gap = 4;

    if (isHorizontal) {
      const totalW = items.length * badgeW + Math.max(0, items.length - 1) * gap + 14;
      const totalH = badgeH + 10;
      this.orderBg.fillStyle(0x0b1220, 0.94);
      this.orderBg.fillRoundedRect(-totalW / 2, -totalH / 2, totalW, totalH, 10);
      this.orderBg.lineStyle(1.8, 0x475569, 0.9);
      this.orderBg.strokeRoundedRect(-totalW / 2, -totalH / 2, totalW, totalH, 10);

      const startX = -((items.length - 1) * (badgeW + gap)) / 2;
      items.forEach((item, idx) => {
        this.createBadge(item.part, startX + idx * (badgeW + gap), 0, badgeW);
      });
    } else {
      // Compact 2-column grid for West / East robots (fits up to 5 parts effortlessly)
      const cols = Math.min(2, items.length);
      const rows = Math.ceil(items.length / 2);
      const totalW = cols * badgeW + Math.max(0, cols - 1) * gap + 10;
      const totalH = rows * badgeH + Math.max(0, rows - 1) * gap + 10;
      this.orderBg.fillStyle(0x0b1220, 0.94);
      this.orderBg.fillRoundedRect(-totalW / 2, -totalH / 2, totalW, totalH, 10);
      this.orderBg.lineStyle(1.8, 0x475569, 0.9);
      this.orderBg.strokeRoundedRect(-totalW / 2, -totalH / 2, totalW, totalH, 10);

      items.forEach((item, idx) => {
        const row = Math.floor(idx / 2);
        const col = idx % 2;
        const itemsInRow = row === rows - 1 && items.length % 2 === 1 ? 1 : 2;
        const rowStartX = -((itemsInRow - 1) * (badgeW + gap)) / 2;
        const bx = rowStartX + col * (badgeW + gap);
        const by = -((rows - 1) * (badgeH + gap)) / 2 + row * (badgeH + gap);
        this.createBadge(item.part, bx, by, badgeW);
      });
    }

    this.updateOrderBadges();
  }

  private createBadge(part: PartKey, x: number, y: number, w: number): void {
    const c = this.scene.add.container(x, y);
    const bg = this.scene.add.graphics();
    c.add(bg);

    const icon = this.scene.add.image(-w * 0.19, 0, ASSEMBLR_TEX.part(part)).setDisplaySize(20, 20);
    c.add(icon);

    const countText = this.scene.add
      .text(w * 0.23, 0, '1', {
        fontFamily: UI_FONT,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#f8fafc',
      })
      .setOrigin(0.5);
    c.add(countText);

    const checkIcon = this.scene.add
      .image(w * 0.22, 0, ASSEMBLR_TEX.check)
      .setDisplaySize(14, 14)
      .setVisible(false);
    c.add(checkIcon);

    this.orderContainer.add(c);
    this.badges.push({ part, container: c, bg, icon, countText, checkIcon });
  }

  private updateOrderBadges(): void {
    if (!this.order) return;
    for (const badge of this.badges) {
      const remaining = getOrderRemainingCount(this.order, badge.part);
      const entry = PALETTE[PART_MAP[badge.part].color];
      badge.bg.clear();

      if (remaining > 0) {
        badge.bg.fillStyle(0x1e293b, 0.96);
        badge.bg.fillRoundedRect(-18, -14, 36, 28, 7);
        badge.bg.lineStyle(1.4, entry.color, 0.78);
        badge.bg.strokeRoundedRect(-18, -14, 36, 28, 7);
        badge.icon.setAlpha(1);
        badge.countText.setText(`${remaining}`).setVisible(true);
        badge.checkIcon.setVisible(false);
      } else {
        badge.bg.fillStyle(0x052e16, 0.92);
        badge.bg.fillRoundedRect(-18, -14, 36, 28, 7);
        badge.bg.lineStyle(1.4, 0x4ade80, 0.85);
        badge.bg.strokeRoundedRect(-18, -14, 36, 28, 7);
        badge.icon.setAlpha(0.5);
        badge.countText.setVisible(false);
        badge.checkIcon.setVisible(true);
      }
    }
  }
}
