// The sound: a lush dark hall for slowed music. Measured at 48 kHz, it rings
// about 2.75 s, starts 20 ms after the note, and darkens from about 4.7 kHz to
// 1.8 kHz as it fades. Retune by ear; tests/extensionReverb.test.js checks the
// agreed ranges.
function createImpulse(context) {
	const rate = context.sampleRate;
	// Long enough for the tail to fall past -70 dB before the short fade-out.
	const duration = 4;
	// The noise envelope falls 60 dB in this time. The darkening filter removes
	// energy as it goes, so the measured reverb time comes out shorter (2.75 s).
	const decaySeconds = 3.3;
	const length = Math.ceil(rate * duration);
	const buffer = context.createBuffer(2, length, rate);

	for (let channel = 0; channel < 2; channel++) {
		const samples = buffer.getChannelData(channel);

		// The dry note is heard first, so attacks stay clear. The channels differ
		// slightly, which widens the stereo image.
		const preDelay = 0.02 + channel * 0.0013;
		const tailStart = preDelay + 0.012;

		let seed = 1234567 + channel * 89123;

		const random = () => {
			seed ^= seed << 13;
			seed ^= seed >>> 17;
			seed ^= seed << 5;

			return ((seed >>> 0) / 4294967296) * 2 - 1;
		};

		for (let index = Math.ceil(tailStart * rate); index < length; index++) {
			const time = index / rate - tailStart;
			const fadeIn = Math.min(1, time / 0.008);
			const envelope = Math.exp((-Math.log(1000) * time) / decaySeconds);

			samples[index] = random() * 0.16 * fadeIn * envelope;
		}

		const delays = [0, 0.011, 0.023, 0.041];
		const levels = [0.8, 0.52, 0.31, 0.19];

		delays.forEach((delay, index) => {
			const time = preDelay + delay * (channel === 0 ? 1 : 1.07);

			const position = Math.round(time * rate);

			if (position < length) {
				samples[position] += levels[index];
			}
		});

		// Low cut at 150 Hz keeps the long tail from turning bass muddy.
		const highPassPole = Math.exp(
			(-2 * Math.PI * Math.min(150, rate * 0.2)) / rate,
		);

		let previousInput = 0;
		let highPassed = 0;
		let lowPass1 = 0;
		let lowPass2 = 0;

		for (let index = 0; index < length; index++) {
			const time = Math.max(0, index / rate - preDelay);

			// A low-pass that closes from 6 kHz toward 1.2 kHz: a darkening tail.
			const cutoff = Math.min(rate * 0.45, 1200 + 4800 * Math.exp(-time / 0.5));
			const coefficient = 1 - Math.exp((-2 * Math.PI * cutoff) / rate);
			const sample = samples[index];

			highPassed = highPassPole * (highPassed + sample - previousInput);
			previousInput = sample;

			lowPass1 += coefficient * (highPassed - lowPass1);
			lowPass2 += coefficient * (lowPass1 - lowPass2);

			const fadeOut = Math.min(1, (length - 1 - index) / (rate * 0.025));

			samples[index] = lowPass2 * fadeOut;
		}

		// Scale so music-like sound leaves the wet path at the level it entered.
		// The convolver's own normalization is turned off.
		const scale = 1 / Math.sqrt(pinkNoiseGain(samples));
		for (let index = 0; index < length; index++) {
			samples[index] *= scale;
		}
	}

	return buffer;
}

// Paul Kellet's pinking filter. Pink noise falls about 3 dB per octave, like
// the long-term average of most music, so it's the usual stand-in for music.
function createPinkFilter() {
	let b0 = 0;
	let b1 = 0;
	let b2 = 0;
	let b3 = 0;
	let b4 = 0;
	let b5 = 0;
	let b6 = 0;

	return (white) => {
		b0 = 0.99886 * b0 + white * 0.0555179;
		b1 = 0.99332 * b1 + white * 0.0750759;
		b2 = 0.969 * b2 + white * 0.153852;
		b3 = 0.8665 * b3 + white * 0.3104856;
		b4 = 0.55 * b4 + white * 0.5329522;
		b5 = -0.7616 * b5 - white * 0.016898;
		const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
		b6 = white * 0.115926;
		return pink;
	};
}

// Power gain of an impulse for pink-noise input: the energy of the pinking
// filter's response through the impulse, over the filter's energy alone.
function pinkNoiseGain(samples) {
	// Long enough for the filter's slowest part (pole 0.99886) to die out.
	const settle = 16384;
	const throughImpulse = createPinkFilter();
	const alone = createPinkFilter();
	let filtered = 0;
	let reference = 0;

	for (let index = 0; index < samples.length + settle; index++) {
		filtered += throughImpulse(samples[index] ?? 0) ** 2;
	}
	for (let index = 0; index < settle; index++) {
		reference += alone(index === 0 ? 1 : 0) ** 2;
	}
	return filtered / reference;
}

export function createReverb(context) {
	const input = context.createGain();
	const output = context.createGain();
	const dry = context.createGain();
	const wet = context.createGain();
	const convolver = context.createConvolver();

	let amount = 0;
	// Set before the buffer: the browser reads it when the buffer is assigned.
	convolver.normalize = false;
	convolver.buffer = createImpulse(context);
	dry.gain.value = 1;
	wet.gain.value = 0;
	input.connect(dry);
	dry.connect(output);
	input.connect(convolver);
	convolver.connect(wet);
	wet.connect(output);

	function smooth(parameter, value) {
		parameter.cancelScheduledValues(context.currentTime);
		parameter.setTargetAtTime(value, context.currentTime, 0.015);
	}

	return {
		input,
		output,

		getAmount() {
			return amount;
		},

		setAmount(value) {
			if (!Number.isFinite(value)) {
				throw new Error("Reverb amount must be a finite number.");
			}
			amount = Math.min(100, Math.max(0, value));
			// Equal-power blend: dry² + wet² = 1 keeps the overall loudness steady,
			// because the reverb is uncorrelated with the dry sound. At 100% both
			// are at 0.71, so the reverb is as loud as the dry sound.
			const angle = (amount / 100) * (Math.PI / 4);
			smooth(dry.gain, Math.cos(angle));
			smooth(wet.gain, Math.sin(angle));
		},

		disconnect() {
			for (const node of [input, output, dry, wet, convolver]) {
				node.disconnect();
			}
		},
	};
}
