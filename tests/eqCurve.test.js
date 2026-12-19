import { describe, expect, it } from "vitest";
import {
	EQ_CURVE_HEIGHT,
	EQ_CURVE_WIDTH,
	EQ_POINT_X,
	eqCurve,
	pointY,
} from "../extension/eqCurve.js";

// The equalizer curve (DESIGN.md "Equalizer curve"): one smooth curve through
// the six band points, 296 × 140 px, ±12 dB. Checked on the path data; how it
// looks is a browser check.

// The path's cubic segments: [x0, y0, c1x, c1y, c2x, c2y, x1, y1].
function segments(line) {
	const numbers = line.match(/-?\d+(?:\.\d+)?/g).map(Number);
	const result = [];

	for (let i = 2; i + 6 <= numbers.length; i += 6) {
		result.push([numbers[i - 2], numbers[i - 1], ...numbers.slice(i, i + 6)]);
	}

	return result;
}

function bezierY([, y0, , c1, , c2, , y1], t) {
	const u = 1 - t;
	return u * u * u * y0 + 3 * u * u * t * c1 + 3 * u * t * t * c2 + t * t * t * y1;
}

describe("equalizer curve", () => {
	it("is 296 × 140 px with six points from 60 Hz to 15 kHz", () => {
		expect(EQ_CURVE_WIDTH).toBe(296);
		expect(EQ_CURVE_HEIGHT).toBe(140);
		expect(EQ_POINT_X).toEqual([12, 66.4, 120.8, 175.2, 229.6, 284]);
	});

	it("puts 0 dB in the middle and ±12 dB near the top and bottom", () => {
		expect(pointY(0)).toBe(70);
		expect(pointY(12)).toBe(12);
		expect(pointY(-12)).toBe(128);
	});

	it("is a straight line at 0 dB when the EQ is flat", () => {
		const { line, points } = eqCurve([0, 0, 0, 0, 0, 0]);

		for (const segment of segments(line)) {
			expect(segment.filter((_, i) => i % 2 === 1)).toEqual([70, 70, 70, 70]);
		}
		expect(points.map((point) => point.y)).toEqual([70, 70, 70, 70, 70, 70]);
	});

	it("passes through every band point", () => {
		const gains = [3, 1, 0, -4, 2, 12];
		const { line, points } = eqCurve(gains);
		const parts = segments(line);

		expect(parts).toHaveLength(5);
		gains.forEach((gain, i) => {
			expect(points[i]).toEqual({ x: EQ_POINT_X[i], y: pointY(gain) });
		});
		parts.forEach((part, i) => {
			expect(part[0]).toBe(EQ_POINT_X[i]);
			expect(part[1]).toBeCloseTo(pointY(gains[i]), 1);
			expect(part[6]).toBe(EQ_POINT_X[i + 1]);
			expect(part[7]).toBeCloseTo(pointY(gains[i + 1]), 1);
		});
	});

	it("never overshoots a band's value between points", () => {
		const gains = [12, -12, 12, 0, 0, -12];
		const parts = segments(eqCurve(gains).line);

		parts.forEach((part) => {
			const low = Math.min(part[1], part[7]);
			const high = Math.max(part[1], part[7]);

			for (let t = 0; t <= 1; t += 0.05) {
				const y = bezierY(part, t);
				expect(y).toBeGreaterThanOrEqual(low - 0.05);
				expect(y).toBeLessThanOrEqual(high + 0.05);
			}
		});
	});

	it("fills between the curve and the 0 dB line, so a flat EQ has no fill (F16)", () => {
		const { line, fill } = eqCurve([2, 2, 2, 2, 2, 2]);

		expect(fill.startsWith(line)).toBe(true);
		expect(fill.endsWith("L284,70 L12,70 Z")).toBe(true);
	});
});
