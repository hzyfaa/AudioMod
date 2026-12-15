// Changes playback speed for one tab. background.js injects this function into
// the page's ISOLATED world, so it must stay self-contained.
//
// Speed is a tab setting, like volume and reverb: it applies to every player
// in the tab that can change speed, including players that appear or start
// later. The first time AudioMod changes a player, it saves that player's own
// speed and pitch, and Stop ("restore") puts them back.
//
// Actions: "read", "set" (payload.value), "reset", "restore".
export function controlMedia(sessionId, action, payload = {}) {
	const key = "__audioModMediaControllerV1";
	let registry = globalThis[key];

	const sameRate = (a, b) => Math.abs(a - b) < 0.000001;

	// Live streams and stream-based players can't change speed.
	const canChangeSpeed = (element) =>
		!element.srcObject && element.duration !== Infinity;

	function restoreRecord(element, record) {
		element.playbackRate = record.rate;
		element.preservesPitch = record.pitch;
	}

	// Put every changed player back and stop following new ones.
	function restoreAll() {
		if (!registry) return;

		// Forget the tab speed first, so restoring cannot trigger a reapply.
		registry.rate = null;
		registry.stopWatching();

		const failures = [];

		for (const [element, record] of registry.saved) {
			try {
				restoreRecord(element, record);
				registry.saved.delete(element);
			} catch (error) {
				failures.push(error.message);
			}
		}

		if (failures.length) {
			throw new Error(
				"Some player settings could not be restored: " + failures.join("; "),
			);
		}
	}

	// Every player in the tab: the page, open shadow roots, same-origin frames,
	// and players the site never added to the page. The page-world helper
	// (pageMediaFinder.js) answers "audiomod-request-media" synchronously, one
	// "audiomod-media" event per off-page player.
	function findPlayers() {
		const elements = [];
		const visited = new Set();
		let inaccessibleFrames = 0;

		function scan(root) {
			if (visited.has(root)) return;
			visited.add(root);

			for (const element of root.querySelectorAll("*")) {
				const tag = element.localName;

				if (tag === "audio" || tag === "video") {
					elements.push(element);
				}

				if (element.shadowRoot) {
					scan(element.shadowRoot);
				}

				if (tag === "iframe" || tag === "frame") {
					try {
						const frameDocument = element.contentDocument;

						if (frameDocument) {
							scan(frameDocument);
						} else {
							inaccessibleFrames++;
						}
					} catch {
						inaccessibleFrames++;
					}
				}
			}
		}

		scan(document);

		const collect = (event) => {
			const element = event.relatedTarget;

			if (
				element instanceof HTMLMediaElement &&
				!element.isConnected &&
				!elements.includes(element)
			) {
				elements.push(element);
			}
		};

		document.addEventListener("audiomod-media", collect);
		document.dispatchEvent(new Event("audiomod-request-media"));
		document.removeEventListener("audiomod-media", collect);

		return { elements, inaccessibleFrames };
	}

	// A new session for this tab: the registry holds the tab speed, the saved
	// originals, and the listeners that apply the speed to new players.
	function createRegistry() {
		const created = {
			sessionId,
			rate: null,
			saved: new Map(),
			stops: [],
			stopWatching() {
				for (const stop of created.stops.splice(0)) stop();
			},
		};

		const isCurrent = () => globalThis[key] === created;

		// Apply the tab speed to one player, saving its own settings first.
		created.apply = (element) => {
			if (!isCurrent() || created.rate === null || !canChangeSpeed(element)) {
				return;
			}

			if (!created.saved.has(element)) {
				created.saved.set(element, {
					rate: element.playbackRate,
					pitch: element.preservesPitch,
				});
			}

			followPlayer(element);

			if (element.preservesPitch !== false) {
				element.preservesPitch = false;
			}

			if (!sameRate(element.playbackRate, created.rate)) {
				element.playbackRate = created.rate;
			}
		};

		// Players on the page that start loading or playing later. Media events
		// don't bubble, but a capturing listener on the document still sees them.
		const onPageMedia = (event) => {
			if (event.target instanceof HTMLMediaElement) {
				created.apply(event.target);
			}
		};

		// Off-page players the page-world helper has just spotted.
		const onOffPageMedia = (event) => {
			if (event.relatedTarget instanceof HTMLMediaElement) {
				created.apply(event.relatedTarget);
			}
		};

		for (const type of ["loadstart", "play"]) {
			document.addEventListener(type, onPageMedia, true);
			created.stops.push(() =>
				document.removeEventListener(type, onPageMedia, true),
			);
		}

		document.addEventListener("audiomod-media", onOffPageMedia);
		created.stops.push(() =>
			document.removeEventListener("audiomod-media", onOffPageMedia),
		);

		return created;
	}

	// Keep the tab speed when a player loads its next video or track, and
	// treat a later change in the site's own speed menu as the user's choice.
	//
	// - For 5 seconds after a new video starts loading, any change away from
	//   the tab speed is the site resetting it, so AudioMod puts it back.
	// - Outside that window, a change is the user's choice in the site's menu.
	//   After a short pause AudioMod adopts it as the tab speed (latest choice
	//   wins). A new video starting to load cancels that pause, because some
	//   sites reset the speed just before loading the next video.
	//
	// The listeners look up the live registry, so they do nothing once the
	// session is restored or replaced.
	function followPlayer(element) {
		const watched = (globalThis[key + "Watched"] ??= new WeakSet());

		if (watched.has(element)) return;
		watched.add(element);

		let reapplyUntil = 0;
		let adoptTimer = null;

		const live = () => {
			const current = globalThis[key];
			return current?.rate != null && current.saved.has(element)
				? current
				: null;
		};

		function reapply() {
			const current = live();

			if (current && Date.now() <= reapplyUntil) {
				current.apply(element);
			}
		}

		function adoptLater() {
			clearTimeout(adoptTimer);

			adoptTimer = setTimeout(() => {
				const current = live();

				if (
					current &&
					Date.now() > reapplyUntil &&
					!sameRate(element.playbackRate, current.rate)
				) {
					current.rate = element.playbackRate;
				}
			}, 1000);
		}

		element.addEventListener("loadstart", () => {
			clearTimeout(adoptTimer);
			reapplyUntil = Date.now() + 5000;
			reapply();
		});

		element.addEventListener("ratechange", () => {
			const current = live();

			if (!current || sameRate(element.playbackRate, current.rate)) return;

			if (Date.now() <= reapplyUntil) {
				reapply();
			} else {
				adoptLater();
			}
		});

		for (const type of ["loadedmetadata", "playing"]) {
			element.addEventListener(type, reapply);
		}
	}

	try {
		if (action === "restore") {
			if (registry?.sessionId === sessionId) {
				restoreAll();
				delete globalThis[key];
			}

			return { ok: true };
		}

		if (!sessionId || !["read", "set", "reset"].includes(action)) {
			throw new Error("Invalid media command.");
		}

		if (
			action === "set" &&
			(!Number.isFinite(payload.value) ||
				payload.value < 0.5 ||
				payload.value > 2)
		) {
			throw new Error("Speed must be between 0.5x and 2x.");
		}

		if (registry?.sessionId !== sessionId) {
			restoreAll();
			registry = createRegistry();
			globalThis[key] = registry;
		}

		const { elements, inaccessibleFrames } = findPlayers();

		// A player that left the page gets its original settings back.
		// A player that only loaded a new video is still the same player.
		for (const [element, record] of registry.saved) {
			if (!elements.includes(element)) {
				restoreRecord(element, record);
				registry.saved.delete(element);
			}
		}

		const changeable = elements.filter(canChangeSpeed);

		// Reset puts AudioMod's speed back to 1x. If AudioMod never changed the
		// speed, a speed chosen in the site's own menu is left alone.
		const changesSpeed =
			action === "set" || (action === "reset" && registry.rate !== null);

		if (changesSpeed) {
			const previousRate = registry.rate;
			registry.rate = action === "reset" ? 1 : payload.value;

			try {
				for (const element of changeable) {
					registry.apply(element);

					if (!sameRate(element.playbackRate, registry.rate)) {
						throw new Error("A player did not accept the requested speed.");
					}
				}
			} catch (error) {
				// Go back to the previous tab speed, or to each player's own
				// settings if AudioMod had not changed the speed before.
				registry.rate = previousRate;

				for (const [element, record] of registry.saved) {
					if (previousRate === null) {
						restoreRecord(element, record);
						registry.saved.delete(element);
					} else {
						registry.apply(element);
					}
				}

				throw error;
			}
		} else {
			// Players found since the last command follow the tab speed too.
			for (const element of changeable) {
				registry.apply(element);
			}
		}

		const playing = changeable.find(
			(element) => !element.paused && !element.ended,
		);

		const speed =
			registry.rate ?? (playing ?? changeable[0])?.playbackRate ?? 1;

		let speedMessage = changeable.length
			? "Speed applies to every player on this tab. Slower playback lowers pitch."
			: elements.length
				? "This tab's players can't change speed (for example, live streams)."
				: "No player found yet. The speed applies when one starts.";

		if (inaccessibleFrames) {
			speedMessage += " Some embedded frames could not be inspected.";
		}

		return {
			ok: true,
			playerCount: changeable.length,
			// Players exist but none can change speed (live streams): speed is
			// unavailable. With no player yet it stays available, because the
			// speed applies when one starts.
			speedAvailable: changeable.length > 0 || elements.length === 0,
			speedReason:
				changeable.length === 0 && elements.length > 0 ? "live" : null,
			speed,
			speedMessage,
		};
	} catch (error) {
		return {
			ok: false,
			error: error.message,
		};
	}
}
