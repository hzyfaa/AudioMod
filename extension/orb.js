// The orb's dust: about 900 dots drawn on one canvas (DESIGN.md "Orb").
// Off, the dots pack into a small sphere lit from the top left. On Start they
// spring outward into a cloud of violet and teal dust that slowly changes
// shape; Stop gathers every dot back to its own resting place. The orb shows
// this tab's settings, never the music: speed sets the tempo of the shape
// change, and reverb spreads the dust out with fainter echo layers.
//
// Ported from the approved prototype (docs/redesign/prototype/Motion4.dc.html).
// The parts are separate so they can be tested without a real canvas:
// createDots (the dust), createMotion/stepMotion (the springs and timing),
// drawOrb (one picture), and createOrb (the animation loop).

// The canvas is 170 × 170 CSS px, centred on the 120 px orb button.
export const ORB_CANVAS_SIZE = 170;

const CENTRE = ORB_CANVAS_SIZE / 2;
const RADIUS_OFF = 26; // the condensed sphere, about 52 px across
const RADIUS_ON = 42; // the open cloud, about 84 px across
const RADIUS_REVERB = 11; // added at full reverb: about 106 px across
const HOVER_GROWTH = 0.07;

// Dust colours while on (DESIGN.md "Dust"): EQ line, EQ fill, dust violet,
// teal glow and dust lilac. The canvas keeps its own copies of these tokens
// (reading CSS every frame would be slow); tests/orb.test.js keeps them equal
// to popup.css.
export const DUST_COLOURS = [
	[185, 178, 255],
	[139, 124, 255],
	[111, 99, 255],
	[63, 214, 194],
	[201, 168, 255],
];

// The glow behind the sphere: the indigo glow token, copied the same way.
export const GLOW_COLOUR = [88, 70, 230];

// The light that falls on the condensed sphere, from the top left.
const LIGHT = [-0.45, -0.55, 0.7];

const clamp01 = (value) => Math.max(0, Math.min(1, value));

// The same dust every time: a fixed seed, so the off orb never changes.
export function createDots(count = 900) {
	let seed = 11;
	const random = () => {
		seed = (seed * 16807) % 2147483647;
		return seed / 2147483647;
	};
	const randomDirection = () => {
		const u = random() * 2 - 1;
		const angle = random() * 2 * Math.PI;
		const s = Math.sqrt(1 - u * u);
		return [s * Math.cos(angle), u, s * Math.sin(angle)];
	};
	// Evenly spread numbers (base 2), so the resting depths have no clumps.
	const evenly = (n) => {
		let value = 0;
		let part = 0.5;
		while (n) {
			value += part * (n & 1);
			n >>= 1;
			part /= 2;
		}
		return value;
	};
	const goldenAngle = Math.PI * (3 - Math.sqrt(5));

	const dots = [];

	for (let i = 0; i < count; i += 1) {
		// Resting place: an even golden-angle spiral. This is the off picture.
		const y = 1 - ((i + 0.5) / count) * 2;
		const ring = Math.sqrt(1 - y * y);
		const rest = [
			Math.cos(goldenAngle * i) * ring,
			y,
			Math.sin(goldenAngle * i) * ring,
		];

		// 70% of the dots sit near the surface, 30% inside.
		const surface = random() < 0.7;
		const r = surface
			? 0.86 + 0.14 * random()
			: 0.22 + 0.62 * Math.pow(random(), 0.6);
		// At rest every dot is on the surface: one resting inside would leave
		// a hole in the sphere.
		const restR = 0.93 + 0.07 * evenly(i + 1);

		// Free place while on: near the resting direction, loosened, so Start
		// is an outward spring rather than a shuffle.
		const jitter = randomDirection();
		const free = rest.map((value, axis) => value + 0.22 * jitter[axis]);
		const length = Math.hypot(...free);

		const drift = (0.05 + 0.13 * random()) * (random() < 0.5 ? -1 : 1);
		const pick = random();

		dots.push({
			rest,
			restR,
			dir: free.map((value) => value / length),
			axis: randomDirection(),
			w: drift,
			r,
			size: 0.35 + 0.65 * Math.pow(random(), 1.8),
			colour:
				pick < 0.34 ? 0 : pick < 0.6 ? 1 : pick < 0.78 ? 2 : pick < 0.92 ? 3 : 4,
			echo: random(),
			fade: random(),
			layer: random() < 0.55 ? 1 : 2,
			jit: random() * 2 - 1,
		});
	}

	return dots;
}

// The orb's moving values:
// p: how open the cloud is (0 condensed, 1 open; a spring, so it overshoots)
// pv: its speed; col: how much colour has flowed in (0 grey, 1 violet)
// hov, hv: the hover spring and its speed; hoverTarget: 0 or 1
// tau: shape time (advances at the tab's speed while on)
// tempo: the speed the shape follows; rv: the reverb spread (0 to 1)
export function createMotion() {
	return {
		p: 0,
		pv: 0,
		col: 0,
		hov: 0,
		hv: 0,
		hoverTarget: 0,
		tau: 0,
		tempo: 1,
		rv: 0,
	};
}

// Jumps straight to a state, with no animation (a reopened popup).
export function settleMotion(motion, { on, speed, reverb }) {
	motion.p = on ? 1 : 0;
	motion.pv = 0;
	motion.col = on ? 1 : 0;
	motion.tempo = speed;
	motion.rv = on ? reverb / 100 : 0;
}

// Advances the motion by dt seconds towards { on, speed, reverb }.
// reduce: the system asks for less motion; changes become 0.15 s and the
// shape stands still.
export function stepMotion(motion, dt, { on, speed, reverb, reduce }) {
	const target = on ? 1 : 0;

	if (reduce) {
		const step = dt / 0.15;
		motion.p += Math.max(-step, Math.min(step, target - motion.p));
		motion.pv = 0;
		motion.col = motion.p;
		motion.hov = motion.hoverTarget;
		motion.hv = 0;
	} else {
		// Start: a bouncy spring (slight overshoot). Stop: a calmer spring.
		const stiffness = on ? 140 : 170;
		const damping = on ? 13 : 22;

		for (let i = 0; i < 4; i += 1) {
			const force =
				-stiffness * (motion.p - target) - damping * motion.pv;
			motion.pv += (force * dt) / 4;
			motion.p += (motion.pv * dt) / 4;
		}

		// Colour flows in over 0.8 s and drains over 0.7 s.
		const rate = dt / (on ? 0.8 : 0.7);
		motion.col += Math.max(-rate, Math.min(rate, target - motion.col));

		// Hover: a quick spring with a small bounce.
		for (let i = 0; i < 4; i += 1) {
			const force =
				-300 * (motion.hov - motion.hoverTarget) - 11 * motion.hv;
			motion.hv += (force * dt) / 4;
			motion.hov += (motion.hv * dt) / 4;
		}
	}

	// Settings follow over about 0.4 s: tempo = speed, spread = reverb.
	const follow = reduce ? 1 : 1 - Math.exp(-dt / 0.4);
	motion.tempo += (speed - motion.tempo) * follow;
	motion.rv += ((on ? reverb / 100 : 0) - motion.rv) * follow;

	if (!reduce) {
		motion.tau += dt * motion.tempo * clamp01(motion.p);
	}

	// Once a spring has settled, snap it exactly, so the resting orb is the
	// same picture every time.
	if (Math.abs(motion.p - target) < 0.004 && Math.abs(motion.pv) < 0.02) {
		motion.p = target;
		motion.pv = 0;
	}

	if (
		Math.abs(motion.hov - motion.hoverTarget) < 0.002 &&
		Math.abs(motion.hv) < 0.01
	) {
		motion.hov = motion.hoverTarget;
		motion.hv = 0;
	}
}

// True when nothing would change between frames, so drawing can stop.
// While on (and motion is allowed) the shape keeps changing.
export function isAtRest(motion, { on, speed, reverb, reduce = false }) {
	const target = on ? 1 : 0;

	if (on && !reduce) return false;

	return (
		motion.p === target &&
		motion.col === target &&
		motion.hov === motion.hoverTarget &&
		Math.abs(motion.tempo - speed) < 0.001 &&
		Math.abs(motion.rv - (on ? reverb / 100 : 0)) < 0.001
	);
}

// The drawn radius of the cloud, in CSS px.
export function orbRadius(motion) {
	const open = clamp01(motion.p);
	const onRadius = RADIUS_ON + RADIUS_REVERB * motion.rv;
	const hover = 1 + HOVER_GROWTH * motion.hov;

	return (RADIUS_OFF + (onRadius - RADIUS_OFF) * open) * hover;
}

// The shape: soft bulges that form and melt. The field moves; the cloud
// never turns.
function field(x, y, z, t) {
	return (
		0.1 *
			Math.sin(2.3 * x + 1.1 * t + 1.7 * Math.sin(0.31 * t)) *
			Math.cos(1.9 * y - 0.8 * t) +
		0.07 * Math.sin(3.1 * z + 2.2 * y + 1.3 * t) +
		0.05 * Math.sin(4.7 * x - 3.3 * z - 1.9 * t + 2 * Math.sin(0.5 * t))
	);
}

// Each dot drifts over the surface around its own axis (Rodrigues rotation).
function flow(dot, t) {
	const angle = dot.w * t;
	const c = Math.cos(angle);
	const s = Math.sin(angle);
	const [kx, ky, kz] = dot.axis;
	const [vx, vy, vz] = dot.dir;
	const along = kx * vx + ky * vy + kz * vz;

	return [
		vx * c + (ky * vz - kz * vy) * s + kx * along * (1 - c),
		vy * c + (kz * vx - kx * vz) * s + ky * along * (1 - c),
		vz * c + (kx * vy - ky * vx) * s + kz * along * (1 - c),
	];
}

// Draws one picture of the orb on a 170 × 170 CSS px 2D context.
export function drawOrb(context, dots, motion) {
	const { p, col, rv, tau: t, hov } = motion;
	const open = clamp01(p);
	const onRadius = RADIUS_ON + RADIUS_REVERB * rv;
	const hover = 1 + HOVER_GROWTH * hov;

	context.clearRect(0, 0, ORB_CANVAS_SIZE, ORB_CANVAS_SIZE);

	// The indigo glow behind the dust while on. It grows with reverb, but never
	// past the canvas: cut off at the edge while still faintly lit, it showed
	// as a square around the orb (at full reverb and hover it wanted 102 px of
	// the canvas's 85).
	if (col > 0.01) {
		const glow = context.createRadialGradient(
			CENTRE,
			CENTRE,
			0,
			CENTRE,
			CENTRE,
			Math.min(orbRadius(motion) * (1.55 + 0.25 * rv), CENTRE),
		);
		glow.addColorStop(
			0,
			`rgba(${GLOW_COLOUR},${(0.36 * col * (1 - 0.3 * rv)).toFixed(3)})`,
		);
		glow.addColorStop(1, `rgba(${GLOW_COLOUR},0)`);
		context.fillStyle = glow;
		context.fillRect(0, 0, ORB_CANVAS_SIZE, ORB_CANVAS_SIZE);
	}

	// A slow squash and stretch: part of the shape change, never a turn.
	const squash = 0.06 * open * Math.sin(0.4 * t);
	const stretchX = 1 + squash;
	const stretchY = 1 - squash;

	// Reverb: up to 45% of the dots move to echo layers, up to 35% fade out.
	const echoShare = 0.45 * rv * open;
	const fadeShare = 0.35 * rv * open;

	for (const dot of dots) {
		const hidden = clamp01((fadeShare - dot.fade) / 0.05);
		if (hidden >= 1) continue;

		const d = flow(dot, t);
		const radius =
			dot.r * (1 + field(d[0], d[1], d[2], t) * open) +
			0.08 * rv * open * dot.jit * (1 - dot.r * 0.5);
		let x = d[0] * radius;
		let y = d[1] * radius;
		let z = d[2] * radius;

		// Echo layers repeat the shape 0.45 s and 0.9 s later.
		const echo = clamp01((echoShare - dot.echo) / 0.06);
		if (echo > 0) {
			const lag = 0.45 * dot.layer;
			const e = flow(dot, t - lag);
			const er = (1 + 0.09 * dot.layer) * (1 + 0.5 * field(e[0], e[1], e[2], t - lag));
			x += (e[0] * er - x) * echo;
			y += (e[1] * er - y) * echo;
			z += (e[2] * er - z) * echo;
		}

		// Between the resting sphere (off) and the free cloud (on).
		const restRadius = dot.restR * RADIUS_OFF;
		const onDepth = clamp01((z / Math.max(0.2, Math.hypot(x, y, z)) + 1) / 2);
		const depth = ((dot.rest[2] + 1) / 2) * (1 - open) + onDepth * open;
		const px =
			CENTRE +
			(dot.rest[0] * restRadius * (1 - p) + x * onRadius * stretchX * p) * hover;
		const py =
			CENTRE +
			(dot.rest[1] * restRadius * (1 - p) + y * onRadius * stretchY * p) * hover;

		// Colour wakes from the centre outward and drains the same way.
		const wake = clamp01(col * 1.35 - dot.r * 0.35);
		const tint = wake * wake * (3 - 2 * wake);

		// Off: grey-lavender, lit from the top left; dots on the far side
		// stay dark, so the condensed sphere reads as solid.
		const [lx, ly, lz] = LIGHT;
		const lit = Math.max(0, dot.rest[0] * lx + dot.rest[1] * ly + dot.rest[2] * lz);
		const front = clamp01((dot.rest[2] + 0.15) / 0.3);
		const facing = 0.1 + 0.9 * front;
		const grey = 96 + 128 * lit;
		const offColour = [grey, grey - 2, grey + 26];
		const onColour = DUST_COLOURS[dot.colour];
		const [red, green, blue] = offColour.map(
			(value, i) => (value + (onColour[i] - value) * tint) | 0,
		);

		const offAlpha =
			(0.2 + 0.75 * lit) * facing * (1 + 0.3 * Math.max(0, hov) * (1 - open));
		const onAlpha = 0.22 + 0.78 * depth;
		const alpha =
			(offAlpha + (onAlpha - offAlpha) * tint) *
			(1 - hidden) *
			(1 - echo * (dot.layer === 1 ? 0.5 : 0.7));
		if (alpha <= 0.01) continue;

		// Condensed dots are larger and nearly touch; open, they are fine dust.
		const size =
			(0.85 + 0.45 * dot.size) * (1 - open) +
			dot.size * (0.75 + 0.5 * depth) * (1 - 0.15 * echo) * open;

		context.fillStyle = `rgba(${red},${green},${blue},${Math.min(1, alpha).toFixed(3)})`;
		context.beginPath();
		context.arc(px, py, size, 0, 2 * Math.PI);
		context.fill();
	}
}

function systemReducedMotion() {
	return globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

// Runs the orb on a canvas. One requestAnimationFrame loop, which stops while
// nothing moves (the resting off orb) and ends with the popup.
// scale: how many times larger than 170 CSS px the canvas is shown (the
// website shows it larger); read each frame, so the drawing stays sharp.
export function createOrb(
	canvas,
	{ reducedMotion = systemReducedMotion, scale = () => 1 } = {},
) {
	const dots = createDots();
	const motion = createMotion();
	let settings = { on: false, speed: 1, reverb: 0 };
	let frame = null;
	let lastTime = null;

	function draw() {
		const context = canvas.getContext("2d");
		if (!context) return;

		const ratio = (globalThis.devicePixelRatio || 1) * scale();
		const pixels = Math.round(ORB_CANVAS_SIZE * ratio);

		if (canvas.width !== pixels) {
			canvas.width = pixels;
			canvas.height = pixels;
		}

		context.setTransform(ratio, 0, 0, ratio, 0, 0);
		drawOrb(context, dots, motion);
	}

	function tick(now) {
		frame = null;

		// At most 50 ms per frame, so a slow frame doesn't make the springs jump.
		const dt = lastTime === null ? 0 : Math.min(0.05, (now - lastTime) / 1000);
		lastTime = now;

		const current = { ...settings, reduce: reducedMotion() };
		stepMotion(motion, dt, current);
		draw();

		if (isAtRest(motion, current)) {
			lastTime = null;
		} else {
			frame = requestAnimationFrame(tick);
		}
	}

	function wake() {
		if (frame === null) frame = requestAnimationFrame(tick);
	}

	wake();

	return {
		motion,
		// on: open the cloud (starting or on); speed and reverb: this tab's
		// settings; instant: jump there with no animation (popup reopened).
		update({ on, speed, reverb, instant = false }) {
			settings = { on, speed, reverb };
			if (instant) settleMotion(motion, settings);
			wake();
		},
		setHover(hovering) {
			motion.hoverTarget = hovering ? 1 : 0;
			wake();
		},
		destroy() {
			if (frame !== null) cancelAnimationFrame(frame);
			frame = null;
		},
	};
}
