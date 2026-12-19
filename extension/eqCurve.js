// The equalizer curve (DESIGN.md "Equalizer curve"): one smooth curve
// through the six band points, drawn in a 296 × 140 px SVG, ±12 dB.
//
// The curve is a monotone cubic (Fritsch–Carlson): it passes through every
// point and never overshoots a band's value between two points, so the
// drawing never shows a boost or cut that isn't set. Ported from the approved
// prototype (docs/redesign/prototype/Motion4.dc.html).

export const EQ_CURVE_WIDTH = 296;
export const EQ_CURVE_HEIGHT = 140;

// Where each band's point sits across the curve (60 Hz … 15 kHz).
export const EQ_POINT_X = [12, 66.4, 120.8, 175.2, 229.6, 284];

const ZERO_Y = 70; // 0 dB, the middle
const RANGE_Y = 58; // 12 dB up or down, in px
const MAX_GAIN = 12;

// The height of a band's point for a gain in dB.
export function pointY(gain) {
	return ZERO_Y - (gain / MAX_GAIN) * RANGE_Y;
}

const fixed = (value) => value.toFixed(1);

// SVG path data for gains (one per band, in dB): the line, the area between
// it and the 0 dB line (fill: above for a boost, below for a cut, nothing for
// a flat EQ; critique F16), and the six points.
export function eqCurve(gains) {
	const xs = EQ_POINT_X;
	const ys = gains.map(pointY);
	const n = xs.length;

	// Each segment's width and slope.
	const widths = [];
	const slopes = [];
	for (let i = 0; i < n - 1; i += 1) {
		widths.push(xs[i + 1] - xs[i]);
		slopes.push((ys[i + 1] - ys[i]) / widths[i]);
	}

	// The tangent at each point: flat at a peak or dip (where the slope
	// changes sign), otherwise a weighted harmonic mean of the two slopes,
	// which keeps every segment monotone.
	const tangents = [slopes[0]];
	for (let i = 1; i < n - 1; i += 1) {
		if (slopes[i - 1] * slopes[i] <= 0) {
			tangents.push(0);
		} else {
			const w1 = 2 * widths[i] + widths[i - 1];
			const w2 = widths[i] + 2 * widths[i - 1];
			tangents.push((w1 + w2) / (w1 / slopes[i - 1] + w2 / slopes[i]));
		}
	}
	tangents.push(slopes[n - 2]);

	// Each segment as a cubic Bézier with control points a third of the way.
	let line = `M${xs[0]},${fixed(ys[0])}`;
	for (let i = 1; i < n; i += 1) {
		const third = (xs[i] - xs[i - 1]) / 3;
		line +=
			` C${fixed(xs[i - 1] + third)},${fixed(ys[i - 1] + tangents[i - 1] * third)}` +
			` ${fixed(xs[i] - third)},${fixed(ys[i] - tangents[i] * third)}` +
			` ${xs[i]},${fixed(ys[i])}`;
	}

	return {
		line,
		fill: `${line} L${xs[n - 1]},${ZERO_Y} L${xs[0]},${ZERO_Y} Z`,
		points: xs.map((x, i) => ({ x, y: ys[i] })),
	};
}
