import { afterEach, describe, expect, it, vi } from "vitest";
import {
	createDots,
	createMotion,
	createOrb,
	drawOrb,
	isAtRest,
	orbRadius,
	settleMotion,
	stepMotion,
	DUST_COLOURS,
	GLOW_COLOUR,
	ORB_CANVAS_SIZE,
} from "../extension/orb.js";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// The orb's dust (DESIGN.md "Orb"). These are mock checks of the maths and the
// drawing calls; how the orb looks and moves in Chrome is a browser check.

const FRAME = 1 / 60;
const VIOLET_DUST = [
	"185,178,255",
	"139,124,255",
	"111,99,255",
	"63,214,194",
	"201,168,255",
];

// Runs the motion for a number of seconds at 60 frames a second.
function run(motion, seconds, settings, onFrame = () => {}) {
	for (let t = 0; t < seconds; t += FRAME) {
		stepMotion(motion, FRAME, { reduce: false, ...settings });
		onFrame(motion, t + FRAME);
	}
}

const ON = { on: true, speed: 1, reverb: 0 };
const OFF = { on: false, speed: 1, reverb: 0 };

// A stand-in 2D context that records each dot drawn.
function recordingContext() {
	const dots = [];
	let fill = "";

	return {
		dots,
		setTransform() {},
		clearRect() {},
		fillRect() {},
		beginPath() {},
		fill() {},
		createRadialGradient: () => ({ addColorStop() {} }),
		set fillStyle(value) {
			fill = value;
		},
		get fillStyle() {
			return fill;
		},
		arc(x, y, radius) {
			dots.push({ x, y, radius, fill });
		},
	};
}

function draw(motion, dots = createDots()) {
	const context = recordingContext();
	drawOrb(context, dots, motion);
	return context.dots;
}

const rgbOf = (fill) => fill.match(/rgba\((\d+),(\d+),(\d+),/).slice(1, 4);

describe("orb dust", () => {
	// A dot resting inside is drawn dark, and leaves a hole in the surface.
	it("rests with every dot on the surface, so the off sphere has no holes", () => {
		for (const dot of createDots()) {
			expect(dot.restR).toBeGreaterThanOrEqual(0.93);
			expect(dot.restR).toBeLessThanOrEqual(1);
		}
	});

	it("is about 900 dots, the same every time, resting on an even sphere", () => {
		const dots = createDots();

		expect(dots).toHaveLength(900);
		expect(createDots()).toEqual(dots);

		for (const dot of dots) {
			expect(Math.hypot(...dot.rest)).toBeCloseTo(1, 6);
		}

		const surface = dots.filter((dot) => dot.r >= 0.86).length / dots.length;
		expect(surface).toBeGreaterThan(0.64);
		expect(surface).toBeLessThan(0.76);
	});

	it("is a small sphere about 52 px across when off, 84 px on, 106 px at full reverb", () => {
		const motion = createMotion();

		expect(orbRadius(motion) * 2).toBeCloseTo(52, 0);

		settleMotion(motion, ON);
		expect(orbRadius(motion) * 2).toBeCloseTo(84, 0);

		settleMotion(motion, { ...ON, reverb: 100 });
		expect(orbRadius(motion) * 2).toBeCloseTo(106, 0);

		// Hover and keyboard focus make it about 7% larger.
		motion.hov = 1;
		expect(orbRadius(motion) * 2).toBeCloseTo(106 * 1.07, 0);
	});
});

describe("orb motion", () => {
	it("springs open on Start with a slight overshoot and settles within 0.9 s", () => {
		const motion = createMotion();
		let peak = 0;

		run(motion, 0.9, ON, (m) => {
			peak = Math.max(peak, m.p);
		});

		expect(peak).toBeGreaterThan(1.05);
		expect(peak).toBeLessThan(1.2);
		expect(motion.p).toBeCloseTo(1, 2);
		// Colour flows in over 0.8 s.
		expect(motion.col).toBe(1);
	});

	it("gathers back on Stop within 0.75 s and comes to rest", () => {
		const motion = createMotion();
		settleMotion(motion, ON);
		let lowest = 1;

		run(motion, 0.75, OFF, (m) => {
			lowest = Math.min(lowest, m.p);
		});

		expect(lowest).toBeGreaterThan(-0.02);
		expect(isAtRest(motion, OFF)).toBe(true);
	});

	it("returns to exactly the same resting picture after a long session", () => {
		const dots = createDots();
		const motion = createMotion();
		const before = draw(motion, dots);

		run(motion, 20, { on: true, speed: 1.5, reverb: 60 });
		run(motion, 3, OFF);

		expect(draw(motion, dots)).toEqual(before);
	});

	it("changes shape at the tab's speed: 2× moves twice as far as 1×, 0.5× half", () => {
		const distance = (speed) => {
			const motion = createMotion();
			settleMotion(motion, { ...ON, speed });
			run(motion, 1, { ...ON, speed });
			return motion.tau;
		};

		expect(distance(1)).toBeCloseTo(1, 1);
		expect(distance(2)).toBeCloseTo(2, 1);
		expect(distance(0.5)).toBeCloseTo(0.5, 1);
	});

	it("follows a new speed within about 0.4 s", () => {
		const motion = createMotion();
		settleMotion(motion, ON);

		run(motion, 0.4, { ...ON, speed: 2 });
		expect(motion.tempo).toBeGreaterThan(1.55);
		expect(motion.tempo).toBeLessThan(1.7);

		run(motion, 2, { ...ON, speed: 2 });
		expect(motion.tempo).toBeCloseTo(2, 2);
	});

	it("does not move while off, and stops drawing once it is at rest", () => {
		const motion = createMotion();

		run(motion, 2, OFF);

		expect(motion.tau).toBe(0);
		expect(isAtRest(motion, OFF)).toBe(true);
		// While on, the shape keeps changing, so it is never at rest.
		settleMotion(motion, ON);
		expect(isAtRest(motion, ON)).toBe(false);
	});

	it("with reduced motion, switches in 0.15 s and stands still", () => {
		const motion = createMotion();

		for (let t = 0; t < 0.15 + FRAME; t += FRAME) {
			stepMotion(motion, FRAME, { ...ON, reverb: 50, reduce: true });
		}

		expect(motion.p).toBe(1);
		expect(motion.tau).toBe(0);
		// The reverb spread still shows, standing still.
		expect(motion.rv).toBe(0.5);
		expect(isAtRest(motion, { ...ON, reverb: 50, reduce: true })).toBe(true);
	});
});

describe("orb drawing", () => {
	it("is grey dust when off and violet-teal dust when on", () => {
		const motion = createMotion();
		const off = draw(motion);

		expect(off.length).toBeGreaterThan(300);
		for (const { fill } of off) {
			const [r, g, b] = rgbOf(fill).map(Number);
			expect(Math.abs(r - g)).toBeLessThanOrEqual(3);
			expect(b).toBeGreaterThan(r);
		}

		settleMotion(motion, ON);
		const on = draw(motion);

		for (const { fill } of on) {
			expect(VIOLET_DUST).toContain(rgbOf(fill).join(","));
		}
	});

	it("keeps its glow inside the canvas, so no square edge shows", () => {
		// Full reverb and hover make the largest glow.
		const motion = createMotion();
		settleMotion(motion, { ...ON, reverb: 100 });
		motion.hov = 1;

		const gradients = [];
		const context = {
			...recordingContext(),
			createRadialGradient(...args) {
				gradients.push(args);
				return { addColorStop() {} };
			},
		};
		drawOrb(context, createDots(), motion);

		const [[, , , cx, cy, outer]] = gradients;
		const half = ORB_CANVAS_SIZE / 2;
		// It fades to nothing before the nearest canvas edge.
		expect(outer).toBeLessThanOrEqual(Math.min(cx, cy, ORB_CANVAS_SIZE - cx, ORB_CANVAS_SIZE - cy));
		expect(outer).toBeGreaterThan(half * 0.9);
	});

	it("spreads out at full reverb: about a third of the dots fade away", () => {
		const motion = createMotion();
		settleMotion(motion, ON);
		const dry = draw(motion).length;

		settleMotion(motion, { ...ON, reverb: 100 });
		const wet = draw(motion).length;

		expect(wet / dry).toBeGreaterThan(0.58);
		expect(wet / dry).toBeLessThan(0.74);
	});

	it("keeps every dot inside its 170 px canvas, even at full reverb", () => {
		const motion = createMotion();
		settleMotion(motion, { ...ON, reverb: 100 });
		motion.hov = 1;

		// Every 10th frame over 5 s; the furthest any dot gets from the centre.
		const dots = createDots();
		let frame = 0;
		let furthest = 0;

		run(motion, 5, { ...ON, reverb: 100 }, (m) => {
			m.hov = 1;
			frame += 1;
			if (frame % 10) return;

			for (const dot of draw(m, dots)) {
				furthest = Math.max(
					furthest,
					Math.abs(dot.x - 85) + dot.radius,
					Math.abs(dot.y - 85) + dot.radius,
				);
			}
		});

		expect(furthest).toBeGreaterThan(60);
		expect(furthest).toBeLessThan(85);
	});
});

describe("orb animation loop", () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	function fakeFrames() {
		const queue = [];
		let now = 0;

		vi.stubGlobal("requestAnimationFrame", (callback) => {
			queue.push(callback);
			return queue.length;
		});
		vi.stubGlobal("cancelAnimationFrame", () => {
			queue.length = 0;
		});

		return {
			pending: () => queue.length,
			// Runs frames until none is requested, or the limit is reached.
			runFor(seconds) {
				for (let t = 0; t < seconds && queue.length; t += FRAME) {
					now += FRAME * 1000;
					queue.shift()(now);
				}
			},
		};
	}

	function fakeCanvas() {
		const context = recordingContext();
		return {
			width: 0,
			height: 0,
			draws: () => context.dots.length,
			getContext: () => context,
		};
	}

	it("draws the off orb once, then stops until something changes", () => {
		const frames = fakeFrames();
		const canvas = fakeCanvas();
		const orb = createOrb(canvas, { reducedMotion: () => false });

		frames.runFor(1);
		expect(canvas.draws()).toBeGreaterThan(0);
		expect(frames.pending()).toBe(0);

		orb.update({ ...ON, instant: false });
		expect(frames.pending()).toBe(1);

		// While on it keeps animating.
		frames.runFor(2);
		expect(frames.pending()).toBe(1);

		orb.update({ ...OFF, instant: false });
		frames.runFor(2);
		expect(frames.pending()).toBe(0);

		orb.destroy();
	});

	it("draws sharp at a larger size (the website): scale multiplies the canvas pixels", () => {
		const frames = fakeFrames();
		vi.stubGlobal("devicePixelRatio", 2);
		const canvas = fakeCanvas();
		const transforms = [];
		canvas.getContext().setTransform = (...matrix) => transforms.push(matrix);

		const orb = createOrb(canvas, {
			reducedMotion: () => false,
			scale: () => 1.5,
		});
		frames.runFor(1);

		// 170 CSS px × 1.5 × 2 device pixels.
		expect(canvas.width).toBe(510);
		expect(canvas.height).toBe(510);
		expect(transforms.at(-1)).toEqual([3, 0, 0, 3, 0, 0]);

		orb.destroy();
	});

	it("opens already on when the popup is reopened during a session", () => {
		fakeFrames();
		const orb = createOrb(fakeCanvas(), { reducedMotion: () => false });

		orb.update({ ...ON, reverb: 45, instant: true });

		expect(orb.motion.p).toBe(1);
		expect(orb.motion.col).toBe(1);
		expect(orb.motion.rv).toBe(0.45);

		orb.destroy();
	});
});

// The canvas can't read CSS variables cheaply on every frame, so orb.js keeps
// its own copies of the colour tokens; this keeps them equal to popup.css.
describe("orb colours", () => {
	const css = readFileSync(
		join(dirname(fileURLToPath(import.meta.url)), "..", "extension", "popup.css"),
		"utf8",
	);
	const token = (name) => {
		const hex = css.match(new RegExp(`--${name}:\\s*#([0-9a-f]{6})`, "i"))?.[1];
		expect(hex, `--${name}`).toBeDefined();
		return [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
	};

	it("uses the dust colour tokens", () => {
		expect(DUST_COLOURS).toEqual(
			["eq-line", "eq-fill", "dust-violet", "teal-glow", "dust-lilac"].map(token),
		);
	});

	it("uses the indigo glow token for the glow behind the sphere", () => {
		expect(GLOW_COLOUR).toEqual(token("indigo-glow"));
	});
});
