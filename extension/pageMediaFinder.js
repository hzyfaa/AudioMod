// Runs in the page's own JavaScript world ("MAIN"), injected by background.js.
//
// Some sites, such as SoundCloud, play through an <audio> element they never
// add to the page, so searching the page cannot find it. This helper watches
// the page's own use of media elements (play() and reads of currentTime or
// paused, which player UIs do many times a second) to notice such off-page
// players. It announces each new one with an "audiomod-media" event, and when
// AudioMod's controller (which runs in the extension's separate world) asks
// with an "audiomod-request-media" event, it answers right away with one
// "audiomod-media" event per off-page player. The element travels as the
// event's relatedTarget, which both worlds can read.
//
// Must stay self-contained: chrome.scripting.executeScript injects only this
// function's body.
export function watchDetachedMedia(waitMs = 0) {
	const key = Symbol.for("audioModDetachedMediaV1");
	let state = globalThis[key];
	let justInstalled = false;

	if (!state) {
		justInstalled = true;
		state = { refs: [], seen: new WeakSet(), waiters: [] };
		Object.defineProperty(globalThis, key, { value: state });

		const note = (element) => {
			if (!element || element.isConnected || state.seen.has(element)) return;

			state.seen.add(element);
			state.refs.push(new WeakRef(element));

			for (const resolve of state.waiters.splice(0)) resolve();

			// Tell a running AudioMod session at once, so a newly spotted player
			// gets the tab's speed without waiting for the next popup.
			announce(element);
		};

		const announce = (element) => {
			document.dispatchEvent(
				new MouseEvent("audiomod-media", { relatedTarget: element }),
			);
		};

		const proto = HTMLMediaElement.prototype;
		const play = proto.play;

		proto.play = function (...args) {
			note(this);
			return play.apply(this, args);
		};

		for (const name of ["currentTime", "paused"]) {
			const descriptor = Object.getOwnPropertyDescriptor(proto, name);

			Object.defineProperty(proto, name, {
				...descriptor,
				get() {
					note(this);
					return descriptor.get.call(this);
				},
			});
		}

		document.addEventListener("audiomod-request-media", () => {
			state.refs = state.refs.filter((ref) => ref.deref());

			for (const ref of state.refs) {
				const element = ref.deref();

				if (element && !element.isConnected) {
					announce(element);
				}
			}
		});
	}

	const count = () =>
		state.refs.filter((ref) => {
			const element = ref.deref();
			return element && !element.isConnected;
		}).length;

	// Right after installing, give a playing site a moment to touch its player,
	// so the popup's first read can already list it.
	if (!justInstalled || waitMs <= 0 || count() > 0) {
		return count();
	}

	return new Promise((resolve) => {
		const done = () => resolve(count());
		state.waiters.push(done);
		setTimeout(done, waitMs);
	});
}
