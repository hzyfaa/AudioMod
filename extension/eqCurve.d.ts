// Types for eqCurve.js, which is plain JavaScript so the extension can load
// it without a build step. The website imports the same file through Vite.

/** The curve's drawing size in the popup, in px (the website stretches the width). */
export const EQ_CURVE_WIDTH: 296;
export const EQ_CURVE_HEIGHT: 140;

/** Where each band's point sits across the 296 px curve (60 Hz … 15 kHz). */
export const EQ_POINT_X: readonly number[];

/** The height of a band's point, in px from the top, for a gain in dB. */
export function pointY(gain: number): number;

export interface EqCurvePaths {
  /** SVG path data for the curve. */
  readonly line: string;
  /** The area between the curve and the 0 dB line. */
  readonly fill: string;
  readonly points: readonly { readonly x: number; readonly y: number }[];
}

/** One smooth monotone curve through the six band points (gains in dB). */
export function eqCurve(gains: readonly number[]): EqCurvePaths;
