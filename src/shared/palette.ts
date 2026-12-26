import type Phaser from 'phaser';
import type { ColorKey, PaletteEntry } from './types';

export const UI_FONT =
  "ui-rounded, 'SF Pro Rounded', 'Nunito', 'Segoe UI', system-ui, -apple-system, sans-serif";

/**
 * 7 accessibility-optimized colors selected from the project's 20-swatch palette strip
 * to maximize pairwise perceptual distance (CIELAB dE) across normal vision,
 * deuteranopia, protanopia, and tritanopia while keeping >= 4.0:1 contrast on #0a101d:
 *   Swatch  1: #f46c46 (coral)   - CR  6.4:1  (diamond)
 *   Swatch  3: #ffb423 (amber)   - CR 10.7:1  (triangle)
 *   Swatch  6: #34851c (green)   - CR  4.1:1  (square)
 *   Swatch  9: #00cccb (teal)    - CR  9.5:1  (hexagon)
 *   Swatch 13: #5b69d4 (blue)    - CR  4.0:1  (circle)
 *   Swatch 17: #c950ba (purple)  - CR  4.8:1  (star)
 *   Swatch 19: #e52d6d (pink)    - CR  4.5:1  (heart)
 *
 * Pairwise minimum dE76: normal=42.6, deuteranopia=19.9, protanopia=13.7, tritanopia=16.0.
 */
export const PALETTE: Record<ColorKey, PaletteEntry> = {
  coral: {
    key: 'coral',
    label: 'Coral',
    hex: '#f46c46',
    color: 0xf46c46,
    light: 0xffa68a,
    dark: 0xb84323,
    glow: 0xff845e,
    glyph: 'diamond',
  },
  amber: {
    key: 'amber',
    label: 'Amber',
    hex: '#ffb423',
    color: 0xffb423,
    light: 0xffd87a,
    dark: 0xbd7900,
    glow: 0xffca4f,
    glyph: 'triangle',
  },
  green: {
    key: 'green',
    label: 'Green',
    hex: '#34851c',
    color: 0x34851c,
    light: 0x73c458,
    dark: 0x1d540d,
    glow: 0x56b438,
    glyph: 'square',
  },
  teal: {
    key: 'teal',
    label: 'Teal',
    hex: '#00cccb',
    color: 0x00cccb,
    light: 0x7ef3f2,
    dark: 0x008787,
    glow: 0x36e6e5,
    glyph: 'hexagon',
  },
  blue: {
    key: 'blue',
    label: 'Blue',
    hex: '#5b69d4',
    color: 0x5b69d4,
    light: 0xa2acef,
    dark: 0x38439c,
    glow: 0x7d89eb,
    glyph: 'circle',
  },
  purple: {
    key: 'purple',
    label: 'Purple',
    hex: '#c950ba',
    color: 0xc950ba,
    light: 0xeb9be0,
    dark: 0x8e2c82,
    glow: 0xdf72d2,
    glyph: 'star',
  },
  pink: {
    key: 'pink',
    label: 'Pink',
    hex: '#e52d6d',
    color: 0xe52d6d,
    light: 0xff80ac,
    dark: 0xa11749,
    glow: 0xfc5690,
    glyph: 'heart',
  },
};

export const COLOR_KEYS: ColorKey[] = [
  'coral',
  'amber',
  'green',
  'teal',
  'blue',
  'purple',
  'pink',
];

export type CompactBeltCode = 'C' | 'A' | 'G' | 'T' | 'B' | 'P' | 'K';
export type CompactBeltItem = readonly [CompactBeltCode, number];

export const COMPACT_TO_COLOR: Record<CompactBeltCode, ColorKey> = {
  C: 'coral',
  A: 'amber',
  G: 'green',
  T: 'teal',
  B: 'blue',
  P: 'purple',
  K: 'pink',
};

export function createEmptyColorCounts(): Record<ColorKey, number> {
  return {
    coral: 0,
    amber: 0,
    green: 0,
    teal: 0,
    blue: 0,
    purple: 0,
    pink: 0,
  };
}

export function drawColorGlyph(
  g: Phaser.GameObjects.Graphics,
  glyph: PaletteEntry['glyph'],
  cx: number,
  cy: number,
  r: number,
  color: number,
  alpha: number,
): void {
  g.fillStyle(color, alpha);
  switch (glyph) {
    case 'diamond':
      g.beginPath();
      g.moveTo(cx, cy - r);
      g.lineTo(cx + r, cy);
      g.lineTo(cx, cy + r);
      g.lineTo(cx - r, cy);
      g.closePath();
      g.fillPath();
      break;
    case 'circle':
      g.fillCircle(cx, cy, r * 0.85);
      break;
    case 'triangle':
      g.beginPath();
      g.moveTo(cx, cy - r * 0.95);
      g.lineTo(cx + r * 0.95, cy + r * 0.8);
      g.lineTo(cx - r * 0.95, cy + r * 0.8);
      g.closePath();
      g.fillPath();
      break;
    case 'square':
      g.fillRoundedRect(cx - r * 0.78, cy - r * 0.78, r * 1.56, r * 1.56, 2);
      break;
    case 'hexagon': {
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const angle = -Math.PI / 6 + (i * Math.PI) / 3;
        const px = cx + Math.cos(angle) * r * 0.92;
        const py = cy + Math.sin(angle) * r * 0.92;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.fillPath();
      break;
    }
    case 'heart': {
      g.fillCircle(cx - r * 0.42, cy - r * 0.25, r * 0.46);
      g.fillCircle(cx + r * 0.42, cy - r * 0.25, r * 0.46);
      g.fillTriangle(
        cx - r * 0.86,
        cy - r * 0.1,
        cx + r * 0.86,
        cy - r * 0.1,
        cx,
        cy + r * 0.92,
      );
      break;
    }
    case 'star': {
      const spikes = 5;
      const outer = r;
      const inner = r * 0.48;
      g.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const rad = i % 2 === 0 ? outer : inner;
        const angle = -Math.PI / 2 + (i * Math.PI) / spikes;
        const px = cx + Math.cos(angle) * rad;
        const py = cy + Math.sin(angle) * rad;
        if (i === 0) g.moveTo(px, py);
        else g.lineTo(px, py);
      }
      g.closePath();
      g.fillPath();
      break;
    }
  }
}
