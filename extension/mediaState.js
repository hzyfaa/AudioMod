export function emptyMediaState(
	message = "Start AudioMod to change this tab's playback speed.",
) {
	return {
		playerCount: 0,
		speed: 1,
		speedAvailable: false,
		speedMessage: message,
	};
}
