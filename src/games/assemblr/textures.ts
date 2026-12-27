import type Phaser from 'phaser';
import { drawColorGlyph, PALETTE } from '../../shared/palette';
import { MACHINE_RECIPES, PART_DEFS } from './parts';
import type { PartKey } from './types';

export const ASSEMBLR_TEX = {
  part: (key: PartKey) => `assemblr_part_${key}`,
  robot: (tier: 0 | 1 | 2) => `assemblr_robot_${tier}`,
  machine: (idx: number) => `assemblr_machine_${idx % MACHINE_RECIPES.length}`,
  beltH: 'assemblr_belt_h',
  beltV: 'assemblr_belt_v',
  inputBeltV: 'assemblr_input_belt_v',
  feederV: 'assemblr_feeder_v',
  spark: 'assemblr_spark',
  steam: 'assemblr_steam',
  check: 'assemblr_check',
} as const;

/** Generates crisp procedural textures unique to assemblr (`assemblr_` namespaced). */
export function registerAssemblrTextures(scene: Phaser.Scene): void {
  for (const def of PART_DEFS) {
    const texKey = ASSEMBLR_TEX.part(def.key);
    if (scene.textures.exists(texKey)) continue;
    const entry = PALETTE[def.color];
    const size = 64;
    const cx = size / 2;
    const cy = size / 2;

    const g = scene.make.graphics({ x: 0, y: 0 });
    // Soft ground contact shadow
    g.fillStyle(0x020617, 0.36);
    g.fillEllipse(cx, cy + 5, 48, 42);

    switch (def.key) {
      case 'gear': {
        // 8-tooth industrial gear
        const teeth = 8;
        const outerR = 26;
        const innerR = 19;
        g.fillStyle(entry.dark, 1);
        g.beginPath();
        for (let i = 0; i < teeth * 4; i++) {
          const a = (i * Math.PI * 2) / (teeth * 4);
          const phase = i % 4;
          const r = phase === 1 || phase === 2 ? outerR : innerR;
          const x = cx + Math.cos(a) * r;
          const y = cy + 2 + Math.sin(a) * r;
          if (i === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.closePath();
        g.fillPath();

        g.fillStyle(entry.color, 1);
        g.beginPath();
        for (let i = 0; i < teeth * 4; i++) {
          const a = (i * Math.PI * 2) / (teeth * 4);
          const phase = i % 4;
          const r = phase === 1 || phase === 2 ? outerR : innerR;
          const x = cx + Math.cos(a) * r;
          const y = cy - 1 + Math.sin(a) * r;
          if (i === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        }
        g.closePath();
        g.fillPath();

        g.fillStyle(entry.light, 0.45);
        g.fillCircle(cx, cy - 1, 14);
        g.fillStyle(0x0f172a, 1);
        g.fillCircle(cx, cy - 1, 8.5);
        g.lineStyle(2, entry.light, 0.85);
        g.strokeCircle(cx, cy - 1, 8.5);
        drawColorGlyph(g, entry.glyph, cx, cy - 1, 4.2, entry.light, 0.9);
        break;
      }

      case 'plate': {
        // Beveled metallic steel plate with corner rivets
        g.fillStyle(entry.dark, 1);
        g.fillRoundedRect(8, 13, 48, 42, 8);
        g.fillStyle(entry.color, 1);
        g.fillRoundedRect(8, 9, 48, 42, 8);

        g.fillStyle(entry.light, 0.42);
        g.fillRoundedRect(13, 13, 38, 13, 5);
        g.lineStyle(2.5, 0x0f172a, 0.45);
        g.strokeRoundedRect(12, 13, 40, 34, 6);

        // Diagonal industrial ribs
        g.lineStyle(3, entry.dark, 0.5);
        g.lineBetween(18, 42, 26, 30);
        g.lineBetween(27, 42, 35, 30);
        g.lineBetween(36, 42, 44, 30);

        // 4 corner rivets
        const rivets: [number, number][] = [
          [16, 17],
          [48, 17],
          [16, 43],
          [48, 43],
        ];
        for (const [rx, ry] of rivets) {
          g.fillStyle(0x0f172a, 0.72);
          g.fillCircle(rx, ry, 3.2);
          g.fillStyle(0xffffff, 0.7);
          g.fillCircle(rx - 0.8, ry - 0.8, 1.3);
        }
        drawColorGlyph(g, entry.glyph, cx, cy - 2, 7.5, 0x0f172a, 0.6);
        break;
      }

      case 'rod': {
        // Angled hydraulic piston rod with hex end collars
        g.fillStyle(0x0f172a, 0.65);
        g.fillRoundedRect(9, 25, 46, 18, 6);
        g.fillStyle(entry.dark, 1);
        g.fillRoundedRect(12, 26, 40, 14, 4);
        g.fillStyle(entry.color, 1);
        g.fillRoundedRect(12, 21, 40, 14, 4);
        g.fillStyle(entry.light, 0.82);
        g.fillRoundedRect(14, 23, 36, 5, 2.5);

        // Center collar sleeve
        g.fillStyle(0x1e293b, 1);
        g.fillRoundedRect(26, 18, 12, 24, 3);
        g.fillStyle(entry.light, 0.65);
        g.fillRoundedRect(28, 20, 8, 5, 1.5);

        // Left & right end flanges
        g.fillStyle(entry.dark, 1);
        g.fillRoundedRect(7, 15, 11, 32, 4);
        g.fillRoundedRect(46, 15, 11, 32, 4);
        g.fillStyle(entry.color, 1);
        g.fillRoundedRect(7, 12, 11, 30, 4);
        g.fillRoundedRect(46, 12, 11, 30, 4);
        g.fillStyle(0xffffff, 0.45);
        g.fillRoundedRect(9, 15, 4, 22, 2);
        g.fillRoundedRect(48, 15, 4, 22, 2);

        drawColorGlyph(g, entry.glyph, cx, 30, 5.2, entry.light, 0.95);
        break;
      }

      case 'bolt': {
        // Heavy hex bolt with threaded shank
        // Shank
        g.fillStyle(entry.dark, 1);
        g.fillRoundedRect(22, 26, 20, 29, 5);
        g.fillStyle(entry.color, 1);
        g.fillRoundedRect(22, 24, 20, 28, 5);
        // Thread grooves
        g.lineStyle(2.6, 0x0f172a, 0.6);
        for (let ty = 32; ty <= 48; ty += 5.5) {
          g.lineBetween(22, ty + 1, 42, ty - 1);
        }
        g.fillStyle(entry.light, 0.35);
        g.fillRect(25, 28, 4.5, 21);

        // Hex head
        const drawHex = (ox: number, oy: number, r: number, col: number) => {
          g.fillStyle(col, 1);
          g.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = -Math.PI / 6 + (i * Math.PI) / 3;
            const x = cx + ox + Math.cos(a) * r;
            const y = 20 + oy + Math.sin(a) * r;
            if (i === 0) g.moveTo(x, y);
            else g.lineTo(x, y);
          }
          g.closePath();
          g.fillPath();
        };
        drawHex(0, 4, 18, entry.dark);
        drawHex(0, 0, 18, entry.color);
        drawHex(0, -1, 12, entry.light);
        g.fillStyle(0x0f172a, 0.68);
        g.fillCircle(cx, 19, 7);
        drawColorGlyph(g, entry.glyph, cx, 19, 5, entry.light, 0.95);
        break;
      }

      case 'spring': {
        // Coiled industrial tension spring with top/bottom caps
        g.fillStyle(entry.dark, 1);
        for (let i = 0; i < 4; i++) {
          g.fillRoundedRect(14, 17 + i * 8, 36, 7.5, 4);
        }
        // Highlighted tilted coils
        g.lineStyle(6.5, entry.dark, 1);
        for (let i = 0; i < 4; i++) {
          const y = 20 + i * 8;
          g.lineBetween(15, y + 3, 49, y - 3);
        }
        g.lineStyle(5, entry.color, 1);
        for (let i = 0; i < 4; i++) {
          const y = 19 + i * 8;
          g.lineBetween(15, y + 3, 49, y - 3);
        }
        g.lineStyle(2.2, entry.light, 0.9);
        for (let i = 0; i < 4; i++) {
          const y = 17.5 + i * 8;
          g.lineBetween(18, y + 2, 46, y - 3);
        }
        // End caps
        g.fillStyle(0x1e293b, 1);
        g.fillRoundedRect(11, 9, 42, 9, 4);
        g.fillRoundedRect(11, 46, 42, 9, 4);
        g.fillStyle(entry.light, 0.8);
        g.fillRoundedRect(15, 11, 34, 3.5, 1.5);
        drawColorGlyph(g, entry.glyph, cx, 32, 6.2, 0x0f172a, 0.72);
        drawColorGlyph(g, entry.glyph, cx, 32, 4.2, entry.light, 0.95);
        break;
      }

      case 'coil': {
        // Electromagnetic copper/energy coil with glowing center core
        // Flanges
        g.fillStyle(0x0f172a, 1);
        g.fillRoundedRect(10, 10, 44, 10, 4);
        g.fillRoundedRect(10, 44, 44, 10, 4);
        g.fillStyle(entry.dark, 1);
        g.fillRoundedRect(15, 18, 34, 28, 5);
        g.fillStyle(entry.color, 1);
        g.fillRoundedRect(16, 17, 32, 28, 5);

        // Horizontal copper windings
        g.lineStyle(3, entry.dark, 0.8);
        for (let wy = 22; wy <= 41; wy += 4.5) {
          g.lineBetween(15, wy, 49, wy);
        }
        g.lineStyle(1.8, entry.light, 0.75);
        for (let wy = 20.5; wy <= 39.5; wy += 4.5) {
          g.lineBetween(17, wy, 47, wy);
        }

        // End flange highlight caps
        g.fillStyle(entry.light, 0.85);
        g.fillRoundedRect(12, 11, 40, 4, 2);
        g.fillRoundedRect(12, 46, 40, 4, 2);

        // Central glowing star emblem
        g.fillStyle(0x0f172a, 0.82);
        g.fillCircle(cx, cy - 1, 9.5);
        drawColorGlyph(g, entry.glyph, cx, cy - 1, 6.8, entry.light, 1);
        break;
      }

      case 'chip': {
        // Logic microchip with gold pins & luminous die
        // Gold contact pins
        g.fillStyle(0xfbbf24, 1);
        for (let i = 0; i < 4; i++) {
          const offset = 18 + i * 9;
          g.fillRect(offset - 2, 7, 4, 8);
          g.fillRect(offset - 2, 49, 4, 8);
          g.fillRect(7, offset - 2, 8, 4);
          g.fillRect(49, offset - 2, 8, 4);
        }

        // Dark package body
        g.fillStyle(0x0f172a, 1);
        g.fillRoundedRect(13, 15, 38, 38, 7);
        g.fillStyle(entry.dark, 1);
        g.fillRoundedRect(13, 12, 38, 38, 7);
        g.fillStyle(entry.color, 1);
        g.fillRoundedRect(15, 14, 34, 34, 6);

        // Inner silicon die
        g.fillStyle(0x0f172a, 0.9);
        g.fillRoundedRect(20, 19, 24, 24, 4);
        g.lineStyle(1.8, entry.light, 0.8);
        g.strokeRoundedRect(20, 19, 24, 24, 4);

        // Glowing heart glyph die
        drawColorGlyph(g, entry.glyph, cx, cy - 1, 7.6, entry.light, 1);
        break;
      }
    }

    g.generateTexture(texKey, size, size);
    g.destroy();
  }

  registerRobotTextures(scene);
  registerMachineTextures(scene);
  registerBeltAndFxTextures(scene);
}

function registerRobotTextures(scene: Phaser.Scene): void {
  const configs: Array<{
    tier: 0 | 1 | 2;
    body: number;
    shade: number;
    trim: number;
    visor: number;
    accent: number;
  }> = [
    {
      tier: 0,
      body: 0x475569,
      shade: 0x1e293b,
      trim: 0x94a3b8,
      visor: 0x38bdf8,
      accent: 0x22c55e,
    },
    {
      tier: 1,
      body: 0x334155,
      shade: 0x0f172a,
      trim: 0xf59e0b,
      visor: 0x00cccb,
      accent: 0xfbbf24,
    },
    {
      tier: 2,
      body: 0x312e81,
      shade: 0x1e1b4b,
      trim: 0xc950ba,
      visor: 0xf46c46,
      accent: 0xe52d6d,
    },
  ];

  for (const cfg of configs) {
    const texKey = ASSEMBLR_TEX.robot(cfg.tier);
    if (scene.textures.exists(texKey)) continue;

    const w = 68;
    const h = 60;
    const cx = w / 2;
    const g = scene.make.graphics({ x: 0, y: 0 });

    // Contact shadow
    g.fillStyle(0x020617, 0.35);
    g.fillEllipse(cx, h - 7, 50, 14);

    // Shoulder vents / armor pads for higher tiers
    if (cfg.tier >= 1) {
      g.fillStyle(cfg.shade, 1);
      g.fillRoundedRect(4, 24, 14, 22, 4);
      g.fillRoundedRect(w - 18, 24, 14, 22, 4);
      g.fillStyle(cfg.trim, 1);
      g.fillRoundedRect(6, 26, 10, 6, 2);
      g.fillRoundedRect(w - 16, 26, 10, 6, 2);
    }

    // Antenna
    g.lineStyle(3, cfg.trim, 1);
    g.lineBetween(cx, 12, cx, 5);
    g.fillStyle(cfg.accent, 1);
    g.fillCircle(cx, 5, cfg.tier >= 2 ? 4.5 : 3.5);
    if (cfg.tier >= 2) {
      g.lineBetween(cx - 12, 16, cx - 18, 7);
      g.lineBetween(cx + 12, 16, cx + 18, 7);
      g.fillStyle(cfg.visor, 1);
      g.fillCircle(cx - 18, 7, 3);
      g.fillCircle(cx + 18, 7, 3);
    }

    // Base chassis
    g.fillStyle(cfg.shade, 1);
    g.fillRoundedRect(12, 17, 44, 34, 12);
    g.fillStyle(cfg.body, 1);
    g.fillRoundedRect(12, 13, 44, 34, 12);
    g.lineStyle(2, cfg.trim, 0.8);
    g.strokeRoundedRect(13, 14, 42, 32, 11);

    // Top sheen
    g.fillStyle(0xffffff, 0.16);
    g.fillRoundedRect(18, 16, 32, 7, 3.5);

    // Visor screen
    g.fillStyle(0x090d16, 1);
    g.fillRoundedRect(18, 22, 32, 14, 6);
    if (cfg.tier === 0) {
      g.fillStyle(cfg.visor, 1);
      g.fillCircle(cx - 7, 29, 3.8);
      g.fillCircle(cx + 7, 29, 3.8);
      g.fillStyle(0xffffff, 0.85);
      g.fillCircle(cx - 8.2, 27.8, 1.3);
      g.fillCircle(cx + 5.8, 27.8, 1.3);
    } else if (cfg.tier === 1) {
      g.fillStyle(cfg.visor, 1);
      g.fillRoundedRect(22, 26, 24, 6, 3);
      g.fillStyle(0xffffff, 0.7);
      g.fillRoundedRect(24, 27, 10, 2, 1);
    } else {
      g.fillStyle(cfg.visor, 1);
      g.fillRoundedRect(21, 25, 26, 8, 3);
      g.fillStyle(0xfef08a, 1);
      g.fillCircle(cx, 29, 3);
      g.fillStyle(0xffffff, 0.75);
      g.fillCircle(cx - 8, 29, 2);
      g.fillCircle(cx + 8, 29, 2);
    }

    // Chest power indicator strip
    g.fillStyle(cfg.accent, 0.9);
    g.fillRoundedRect(cx - 8, 40, 16, 4, 2);

    g.generateTexture(texKey, w, h);
    g.destroy();
  }
}

function registerMachineTextures(scene: Phaser.Scene): void {
  const accentForBand = [0, 0xf46c46, 0xffb423, 0x34851c, 0xc950ba, 0xe52d6d];

  for (const recipe of MACHINE_RECIPES) {
    const texKey = ASSEMBLR_TEX.machine(recipe.id);
    if (scene.textures.exists(texKey)) continue;

    const size = 64;
    const cx = size / 2;
    const cy = size / 2;
    const g = scene.make.graphics({ x: 0, y: 0 });
    const glowColor = accentForBand[recipe.band];

    // Subtle luminous backdrop halo matching complexity band
    g.fillStyle(glowColor, 0.22);
    g.fillCircle(cx, cy - 1, 28);

    // Metallic plinth / chassis base
    g.fillStyle(0x0f172a, 1);
    g.fillRoundedRect(10, 44, 44, 12, 5);
    g.fillStyle(0x334155, 1);
    g.fillRoundedRect(10, 41, 44, 12, 5);
    g.lineStyle(1.8, 0x94a3b8, 0.55);
    g.strokeRoundedRect(11, 42, 42, 10, 4);

    // Unique silhouette driven by the recipe's actual part mix
    const p = recipe.parts;
    const hasGear = (p.gear ?? 0) > 0;
    const hasPlate = (p.plate ?? 0) > 0;
    const hasRod = (p.rod ?? 0) > 0;
    const hasBolt = (p.bolt ?? 0) > 0;
    const hasSpring = (p.spring ?? 0) > 0;
    const hasCoil = (p.coil ?? 0) > 0;
    const hasChip = (p.chip ?? 0) > 0;

    // Back structural plate frame
    if (hasPlate) {
      g.fillStyle(PALETTE.amber.dark, 1);
      g.fillRoundedRect(14, 18, 36, 26, 6);
      g.fillStyle(PALETTE.amber.color, 1);
      g.fillRoundedRect(14, 16, 36, 25, 6);
      g.fillStyle(PALETTE.amber.light, 0.35);
      g.fillRoundedRect(17, 18, 30, 8, 3);
    } else {
      g.fillStyle(0x1e293b, 1);
      g.fillRoundedRect(18, 22, 28, 21, 6);
    }

    // Side rods / pistons
    if (hasRod) {
      g.fillStyle(PALETTE.teal.dark, 1);
      g.fillRoundedRect(9, 14 + (recipe.id % 3) * 2, 9, 28, 3);
      g.fillStyle(PALETTE.teal.color, 1);
      g.fillRoundedRect(10, 11 + (recipe.id % 3) * 2, 7, 26, 3);
      if ((p.rod ?? 0) >= 2 || recipe.band >= 3) {
        g.fillStyle(PALETTE.teal.dark, 1);
        g.fillRoundedRect(46, 14, 9, 28, 3);
        g.fillStyle(PALETTE.teal.color, 1);
        g.fillRoundedRect(47, 11, 7, 26, 3);
      } else {
        g.fillStyle(PALETTE.teal.light, 0.85);
        g.fillRoundedRect(21, 10, 22, 6, 3);
      }
    }

    // Spring shock column
    if (hasSpring) {
      const sx = hasRod ? cx - 6 : 16;
      g.lineStyle(3.5, PALETTE.green.color, 1);
      for (let i = 0; i < 4; i++) {
        const sy = 19 + i * 5.5;
        g.lineBetween(sx - 5, sy + 2, sx + 5, sy - 1);
      }
      if ((p.spring ?? 0) >= 2) {
        g.lineStyle(3.5, PALETTE.green.light, 1);
        for (let i = 0; i < 4; i++) {
          const sy = 19 + i * 5.5;
          g.lineBetween(cx + 3, sy + 2, cx + 13, sy - 1);
        }
      }
    }

    // Gears (1 or twin meshing gears)
    if (hasGear) {
      const gx = hasCoil ? 24 : cx - ((p.gear ?? 0) >= 2 ? 7 : 0);
      const gy = hasPlate ? 29 : 27;
      g.fillStyle(PALETTE.coral.dark, 1);
      g.fillCircle(gx, gy + 2, 11);
      g.fillStyle(PALETTE.coral.color, 1);
      g.fillCircle(gx, gy, 11);
      g.fillStyle(0x0f172a, 1);
      g.fillCircle(gx, gy, 4.5);
      if ((p.gear ?? 0) >= 2) {
        g.fillStyle(PALETTE.coral.light, 1);
        g.fillCircle(gx + 14, gy - 6, 8);
        g.fillStyle(0x0f172a, 1);
        g.fillCircle(gx + 14, gy - 6, 3);
      }
    }

    // Energy coil tower
    if (hasCoil) {
      const tx = hasGear ? 39 : cx;
      g.fillStyle(PALETTE.purple.dark, 1);
      g.fillRoundedRect(tx - 8, 12, 16, 26, 4);
      g.fillStyle(PALETTE.purple.color, 1);
      g.fillRoundedRect(tx - 7, 10, 14, 24, 4);
      g.lineStyle(2, PALETTE.purple.light, 0.85);
      g.lineBetween(tx - 6, 16, tx + 6, 16);
      g.lineBetween(tx - 6, 22, tx + 6, 22);
      g.lineBetween(tx - 6, 28, tx + 6, 28);
      // Glowing arc bulb on top
      g.fillStyle(0xfef08a, 1);
      g.fillCircle(tx, 9, (p.coil ?? 0) >= 2 ? 6.5 : 5);
    }

    // Heavy bolt crown / side studs
    if (hasBolt) {
      g.fillStyle(PALETTE.blue.color, 1);
      g.fillCircle(20, 46, 3.8);
      g.fillCircle(44, 46, 3.8);
      if (!hasCoil) {
        g.fillStyle(PALETTE.blue.light, 1);
        g.fillRoundedRect(cx - 7, 10, 14, 7, 3);
      }
    }

    // Microchip glowing core window
    if (hasChip) {
      g.fillStyle(0x0f172a, 1);
      g.fillRoundedRect(cx - 9, 22, 18, 15, 4);
      g.lineStyle(2, PALETTE.pink.light, 0.95);
      g.strokeRoundedRect(cx - 9, 22, 18, 15, 4);
      g.fillStyle(PALETTE.pink.color, 1);
      g.fillRoundedRect(cx - 5.5, 25.5, 11, 8, 2);
      g.fillStyle(0xffffff, 0.9);
      g.fillCircle(cx, 29.5, 2.2);
    }

    // Power LED pip on base plinth
    g.fillStyle(recipe.band >= 4 ? 0x4ade80 : 0x38bdf8, 1);
    g.fillCircle(cx, 46, 2.5);

    g.generateTexture(texKey, size, size);
    g.destroy();
  }
}

function registerBeltAndFxTextures(scene: Phaser.Scene): void {
  // Horizontal track tile for central rectangular belt (moves right by default when tilePositionX decreases)
  if (!scene.textures.exists(ASSEMBLR_TEX.beltH)) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0x1b2538, 1);
    g.fillRect(0, 0, 32, 40);
    g.fillStyle(0x283550, 0.95);
    g.fillRect(2, 4, 4, 32);
    g.lineStyle(3, 0x3b4d70, 0.72);
    g.beginPath();
    g.moveTo(12, 11);
    g.lineTo(22, 20);
    g.lineTo(12, 29);
    g.strokePath();
    g.fillStyle(0x0f172a, 0.9);
    g.fillRect(0, 0, 32, 4);
    g.fillRect(0, 36, 32, 4);
    g.generateTexture(ASSEMBLR_TEX.beltH, 32, 40);
    g.destroy();
  }

  // Vertical track tile for central rectangular belt (moves down by default)
  if (!scene.textures.exists(ASSEMBLR_TEX.beltV)) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0x1b2538, 1);
    g.fillRect(0, 0, 40, 32);
    g.fillStyle(0x283550, 0.95);
    g.fillRect(4, 2, 32, 4);
    g.lineStyle(3, 0x3b4d70, 0.72);
    g.beginPath();
    g.moveTo(11, 12);
    g.lineTo(20, 22);
    g.lineTo(29, 12);
    g.strokePath();
    g.fillStyle(0x0f172a, 0.9);
    g.fillRect(0, 0, 4, 32);
    g.fillRect(36, 0, 4, 32);
    g.generateTexture(ASSEMBLR_TEX.beltV, 40, 32);
    g.destroy();
  }

  // Vertical input belt column tile (moves upward, matching Drones & Ants pattern)
  if (!scene.textures.exists(ASSEMBLR_TEX.inputBeltV)) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0x162033, 1);
    g.fillRect(0, 0, 86, 48);
    g.fillStyle(0x23314b, 0.95);
    g.fillRect(5, 3, 76, 5);
    g.lineStyle(3.5, 0x3b4d70, 0.72);
    g.beginPath();
    g.moveTo(21, 34);
    g.lineTo(43, 18);
    g.lineTo(65, 34);
    g.strokePath();
    g.fillStyle(0x0b1220, 0.85);
    g.fillRect(0, 0, 5, 48);
    g.fillRect(81, 0, 5, 48);
    g.generateTexture(ASSEMBLR_TEX.inputBeltV, 86, 48);
    g.destroy();
  }

  // Dedicated vertical feeder belt tile (moves upward into central belt)
  if (!scene.textures.exists(ASSEMBLR_TEX.feederV)) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0x121d30, 1);
    g.fillRect(0, 0, 26, 28);
    g.lineStyle(2.2, 0x38bdf8, 0.48);
    g.beginPath();
    g.moveTo(6, 19);
    g.lineTo(13, 11);
    g.lineTo(20, 19);
    g.strokePath();
    g.fillStyle(0x0b1220, 0.9);
    g.fillRect(0, 0, 3, 28);
    g.fillRect(23, 0, 3, 28);
    g.generateTexture(ASSEMBLR_TEX.feederV, 26, 28);
    g.destroy();
  }

  if (!scene.textures.exists(ASSEMBLR_TEX.spark)) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0xfef08a, 1);
    g.fillTriangle(6, 0, 8, 6, 4, 6);
    g.fillTriangle(6, 12, 8, 6, 4, 6);
    g.fillTriangle(0, 6, 6, 4, 6, 8);
    g.fillTriangle(12, 6, 6, 4, 6, 8);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(6, 6, 2.2);
    g.generateTexture(ASSEMBLR_TEX.spark, 12, 12);
    g.destroy();
  }

  if (!scene.textures.exists(ASSEMBLR_TEX.steam)) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0xe2e8f0, 0.85);
    g.fillCircle(10, 10, 8);
    g.generateTexture(ASSEMBLR_TEX.steam, 20, 20);
    g.destroy();
  }

  if (!scene.textures.exists(ASSEMBLR_TEX.check)) {
    const g = scene.make.graphics({ x: 0, y: 0 });
    g.lineStyle(4.5, 0x4ade80, 1);
    g.beginPath();
    g.moveTo(4, 12);
    g.lineTo(10, 18);
    g.lineTo(20, 6);
    g.strokePath();
    g.generateTexture(ASSEMBLR_TEX.check, 24, 24);
    g.destroy();
  }
}
