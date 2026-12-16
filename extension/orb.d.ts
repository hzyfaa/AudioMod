// Types for the part of orb.js the website uses. orb.js is plain JavaScript
// so the extension can load it without a build step; the website imports the
// same file through Vite.

/** The canvas's size in the popup, in CSS px. */
export const ORB_CANVAS_SIZE: 170;

export interface OrbSettings {
  /** The open cloud (on) or the condensed sphere (off). */
  on: boolean;
  /** Sets the tempo of the shape change (0.5–2). */
  speed: number;
  /** Spreads the dust out with echo layers (0–100). */
  reverb: number;
  /** Jump there with no animation. */
  instant?: boolean;
}

export interface Orb {
  update(settings: OrbSettings): void;
  setHover(hovering: boolean): void;
  destroy(): void;
}

export function createOrb(
  canvas: HTMLCanvasElement,
  options?: {
    reducedMotion?: () => boolean;
    /** How many times larger than 170 CSS px the canvas is shown. */
    scale?: () => number;
  },
): Orb;
