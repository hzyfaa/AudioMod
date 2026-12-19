import { createElementPlayer } from "@/audio/elementPlayer";
import { createIosPlayer, isIos } from "@/audio/iosPlayer";
import type { Player } from "@/audio/player";

export function createPlayer(audio: HTMLAudioElement): Player {
  // In development, ?player=ios tries the iPhone player in a desktop browser.
  const forced =
    import.meta.env.DEV && window.location.search.includes("player=ios");
  return forced || isIos(navigator)
    ? createIosPlayer(audio)
    : createElementPlayer(audio);
}
