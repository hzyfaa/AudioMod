export function controlMedia(sessionId, action, payload = {}) {
	const key = "__audioModMediaControllerV1";
	let registry = globalThis[key];

	function restoreRecord(record) {
		record.element.playbackRate = record.rate;
		record.element.preservesPitch = record.pitch;
	}

	function restoreAll() {
		if (!registry) return;

		const failures = [];

		for (const [element, record] of registry.saved) {
			try {
				restoreRecord(record);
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

	try {
		if (action === "restore") {
			if (registry?.sessionId === sessionId) {
				restoreAll();
				delete globalThis[key];
			}

			return { ok: true };
		}

		if (!sessionId || !["read", "select", "set", "reset"].includes(action)) {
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

			registry = {
				sessionId,
				ids: new WeakMap(),
				idPrefix:
					globalThis.crypto?.randomUUID?.() ??
					`${Date.now()}-${Math.random().toString(36).slice(2)}`,
				nextId: 1,
				selectedId: null,
				saved: new Map(),
			};

			globalThis[key] = registry;
		}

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

		function sourceKey(element) {
			return (
				element.ownerDocument.URL +
				"|" +
				(element.currentSrc || element.getAttribute("src") || "")
			);
		}

		for (const [element, record] of registry.saved) {
			if (!elements.includes(element) || record.source !== sourceKey(element)) {
				restoreRecord(record);
				registry.saved.delete(element);
			}
		}

		const candidates = elements.map((element, index) => {
			const identity = registry.ids.get(element);
			const source = sourceKey(element);

			if (!identity || identity.source !== source) {
				registry.ids.set(element, {
					id: `${registry.idPrefix}-${registry.nextId++}`,
					source,
				});
			}

			const supported =
				!element.srcObject &&
				Number.isFinite(element.duration) &&
				element.duration > 0;

			const playing = !element.paused && !element.ended;
			const audible = playing && !element.muted && element.volume > 0;

			const name =
				element.getAttribute("aria-label") || element.getAttribute("title");

			const kind = element.localName === "video" ? "Video" : "Audio";

			const label =
				`${kind} ${index + 1}` +
				(name ? `: ${name.slice(0, 80)}` : "") +
				` — ${supported ? (playing ? "playing" : "paused") : "unavailable"}`;

			return {
				element,
				id: registry.ids.get(element).id,
				label,
				supported,
				audible,
			};
		});

		if (action === "select") {
			const choice = candidates.find(
				(item) => item.id === payload.id && item.supported,
			);

			if (!choice) {
				throw new Error("That player is no longer available. Refresh players.");
			}

			if (registry.selectedId !== choice.id) {
				restoreAll();
			}

			registry.selectedId = choice.id;
		}

		let selected = candidates.find(
			(item) => item.id === registry.selectedId && item.supported,
		);

		if (!selected) {
			registry.selectedId = null;

			const usable = candidates.filter((item) => item.supported);
			const playing = usable.filter((item) => item.audible);

			selected =
				playing.length === 1
					? playing[0]
					: usable.length === 1
						? usable[0]
						: null;

			registry.selectedId = selected?.id ?? null;
		}

		if (action === "set" || (action === "reset" && selected)) {
			if (!selected) {
				throw new Error("Choose an available player before changing speed.");
			}

			if (action === "set" && payload.playerId !== selected.id) {
				throw new Error(
					"The selected player changed. Refresh players and try again.",
				);
			}

			const element = selected.element;
			const previousRate = element.playbackRate;
			const previousPitch = element.preservesPitch;
			const alreadySaved = registry.saved.has(element);

			if (!alreadySaved) {
				registry.saved.set(element, {
					element,
					rate: previousRate,
					pitch: previousPitch,
					source: sourceKey(element),
				});
			}

			const requestedRate = action === "reset" ? 1 : payload.value;

			try {
				if (element.preservesPitch !== false) {
					element.preservesPitch = false;
				}

				if (Math.abs(element.playbackRate - requestedRate) > 0.000001) {
					element.playbackRate = requestedRate;
				}

				if (Math.abs(element.playbackRate - requestedRate) > 0.001) {
					throw new Error("This player did not accept the requested speed.");
				}
			} catch (error) {
				element.playbackRate = previousRate;
				element.preservesPitch = previousPitch;

				if (!alreadySaved) {
					registry.saved.delete(element);
				}

				throw error;
			}
		}

		for (const [element, record] of registry.saved) {
			if (element !== selected?.element) {
				restoreRecord(record);
				registry.saved.delete(element);
			}
		}

		let speedMessage = selected
			? "Speed affects the selected player. Slower playback lowers pitch."
			: candidates.some((item) => item.supported)
				? "Choose which player to control."
				: "No compatible player found. Start media playback, then refresh players.";

		if (inaccessibleFrames) {
			speedMessage += " Some embedded frames could not be inspected.";
		}

		return {
			ok: true,
			players: candidates.map(({ id, label, supported }) => ({
				id,
				label,
				supported,
			})),
			selectedPlayerId: registry.selectedId,
			speedAvailable: Boolean(selected),
			speed: selected?.element.playbackRate ?? 1,
			speedMessage,
		};
	} catch (error) {
		return {
			ok: false,
			error: error.message,
		};
	}
}
