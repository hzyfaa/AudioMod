export function emptyMediaState(
	message = "Start AudioMod to find audio and video players.",
) {
	return {
		players: [],
		selectedPlayerId: null,
		speed: 1,
		speedAvailable: false,
		speedMessage: message,
	};
}
