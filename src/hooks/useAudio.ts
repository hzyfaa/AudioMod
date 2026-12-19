import { useRef, useState, useEffect, useCallback } from "react";
import {
  createAudioGraph,
  DEFAULT_VOLUME,
  EQ_FREQUENCIES,
  type AudioGraph,
} from "@/audio/audioGraph";
import { getAudioFileError } from "@/utils/audioFile";
import { probeAudio } from "@/utils/probeAudio";
import { createPlayer } from "@/audio/createPlayer";
import { isIos } from "@/audio/iosPlayer";
import {
  createMediaSession,
  type MediaSessionControls,
} from "@/audio/mediaSession";
import type { Player } from "@/audio/player";

// A file the browser can't decode: trying again won't help.
const UNREADABLE_MESSAGE = "Can't read this file. Choose another";

type PlaybackRequest = { request: number; pending: boolean };

// Tells iOS this page is a music player. Without it, Safari stops Web Audio
// (which the effects run on) when the phone is locked or Safari is left. It
// also plays with the silent switch on. Other browsers don't have this.
function setMusicAudioSession() {
  const { audioSession } = navigator as Navigator & {
    audioSession?: { type: string };
  };
  if (audioSession) audioSession.type = "playback";
}

// Make any play request still in progress stale, so it can't start playback.
function cancelPlayRequest(playback: PlaybackRequest) {
  playback.request++;
  playback.pending = false;
}

export function useAudio() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const playerRef = useRef<Player | null>(null);
  const mediaSessionRef = useRef<MediaSessionControls | null>(null);
  const objectURLRef = useRef<string | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const graphRef = useRef<AudioGraph | null>(null);
  const playbackRef = useRef<PlaybackRequest>({ request: 0, pending: false });
  // A chosen file that is still being checked, before it replaces the song.
  const probeRef = useRef<{ url: string; cancel: () => void } | null>(null);
  const unreadableRef = useRef(false);
  // The song should start again when its suspended context comes back.
  const resumeWithContextRef = useRef(false);
  const suspendingRef = useRef(false);
  const settingsRef = useRef({
    speed: 1,
    reverb: 0,
    volume: DEFAULT_VOLUME,
    eq: EQ_FREQUENCIES.map(() => 0),
  });
  const [audioFile, setAudioFile] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unreadable, setUnreadable] = useState(false);
  const [liveSpeed, setLiveSpeed] = useState(true);

  const reportPlayback = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    mediaSessionRef.current?.update({
      playing: !player.paused,
      position: player.currentTime,
      duration: player.duration,
      speed: settingsRef.current.speed,
    });
  }, []);

  // iOS shows the page as playing for as long as its context runs, so a pause
  // on the page suspends it, like a pause on the lock screen does. Play on the
  // lock screen then resumes it, which starts the song.
  const suspendOutput = useCallback(() => {
    const context = contextRef.current;
    if (!context || context.state !== "running" || !isIos(navigator)) return;
    resumeWithContextRef.current = true;
    suspendingRef.current = true;
    void context.suspend().catch(() => {
      // Only the lock screen's Play/Pause icon is wrong.
    });
  }, []);

  const uploadAudio = useCallback((file: File) => {
    // The newest choice wins, even over one that is still being checked.
    if (probeRef.current) {
      probeRef.current.cancel();
      URL.revokeObjectURL(probeRef.current.url);
      probeRef.current = null;
    }

    const validationError = getAudioFileError(file);
    if (validationError) {
      setError(validationError);
      return;
    }

    // The loaded song is left alone until the browser says it can read the
    // new file.
    const url = URL.createObjectURL(file);
    const probe = { url, cancel: () => {} };
    probeRef.current = probe;
    let cancelPrepare = () => {};
    const cancelProbe = probeAudio(url, (readable, length) => {
      const player = playerRef.current;
      if (probeRef.current !== probe || !player) return;
      if (!readable) {
        probeRef.current = null;
        URL.revokeObjectURL(url);
        setError(UNREADABLE_MESSAGE);
        return;
      }
      // Still the pending choice until it is ready, so a newer one can
      // cancel it here too.
      cancelPrepare = player.prepare(url, file, length, (song) => {
        if (probeRef.current !== probe) return;
        probeRef.current = null;
        cancelPlayRequest(playbackRef.current);
        resumeWithContextRef.current = false;
        player.pause();
        suspendOutput();
        if (objectURLRef.current) URL.revokeObjectURL(objectURLRef.current);
        objectURLRef.current = url;
        unreadableRef.current = false;
        setUnreadable(false);
        setAudioFile(url);
        const name = file.name.replace(/\.[^/.]+$/, "");
        setFileName(name);
        mediaSessionRef.current?.setSong(name);
        setProgress(0);
        setDuration(0);
        setIsPlaying(false);
        setError(null);
        // After the resets: a decoded song reports its length at once.
        player.load(song);
        setLiveSpeed(player.liveSpeed);
      });
    });
    probe.cancel = () => {
      cancelProbe();
      cancelPrepare();
    };
  }, [suspendOutput]);

  const togglePlayback = useCallback(async () => {
    const player = playerRef.current;
    if (!player || !objectURLRef.current || unreadableRef.current) return;
    resumeWithContextRef.current = false;

    if (!player.paused || playbackRef.current.pending) {
      cancelPlayRequest(playbackRef.current);
      player.pause();
      suspendOutput();
      return;
    }

    const request = ++playbackRef.current.request;
    playbackRef.current.pending = true;
    setError(null);
    try {
      // Initialize/resume in a user gesture, not an upload effect.
      setMusicAudioSession();
      let context = contextRef.current;
      if (!context) {
        const created = new AudioContext();
        // iOS takes the output away when headphones come out or for a call
        // ("interrupted"), and for Pause on the lock screen ("suspended").
        // Pause with it, so the button says Play. Play on the lock screen
        // doesn't call the page either, it only resumes the context, so a
        // song that was suspended starts again with it.
        created.onstatechange = () => {
          if (playbackRef.current.pending) return;
          if (created.state !== "running") suspendingRef.current = false;
          if (created.state === "running") {
            // Still on its way down: this is not a Play from outside.
            if (suspendingRef.current) return;
            if (!resumeWithContextRef.current) return;
            resumeWithContextRef.current = false;
            player.play().catch(() => {
              // Still paused, and the button says so.
            });
          } else if (!player.paused) {
            player.pause();
            resumeWithContextRef.current = created.state === "suspended";
          } else if (created.state !== "suspended") {
            resumeWithContextRef.current = false;
          }
        };
        context = contextRef.current = created;
      }
      if (!graphRef.current) {
        const graph = createAudioGraph(context, player.connect(context));
        graphRef.current = graph;
        const settings = settingsRef.current;
        graph.setReverb(settings.reverb);
        graph.setVolume(settings.volume);
        settings.eq.forEach((gain, index) => graph.setEQ(index, gain));
      }
      // Any state but running needs waking: iOS also has "interrupted". Both
      // calls are made now, inside the tap, which is when iOS allows them. A
      // newer upload, stop, or unmount pauses the player itself.
      // A suspend that hasn't finished still reads as running.
      const awake = context.state === "running" && !suspendingRef.current;
      suspendingRef.current = false;
      const waking =
        awake || context.state === "closed" ? null : context.resume();
      await Promise.all([waking, player.play()]);
    } catch (reason) {
      if (request === playbackRef.current.request) {
        // The player may have started even though the output didn't.
        player.pause();
        setIsPlaying(false);
        if (reason instanceof DOMException && reason.name === "NotSupportedError") {
          unreadableRef.current = true;
          setUnreadable(true);
          setError(UNREADABLE_MESSAGE);
        } else {
          setError("Couldn't play this file. Try again");
        }
      }
    } finally {
      if (request === playbackRef.current.request)
        playbackRef.current.pending = false;
    }
  }, [suspendOutput]);

  const seek = useCallback((value: number) => {
    const position = playerRef.current?.seek(value) ?? null;
    if (position !== null) setProgress(position);
    reportPlayback();
  }, [reportPlayback]);

  const updateSpeed = useCallback((value: number) => {
    if (!Number.isFinite(value)) return;
    const speed = Math.min(2, Math.max(0.5, value));
    settingsRef.current.speed = speed;
    playerRef.current?.setSpeed(speed);
    reportPlayback();
  }, [reportPlayback]);

  const updateReverb = useCallback((value: number) => {
    if (!Number.isFinite(value)) return;
    settingsRef.current.reverb = value;
    graphRef.current?.setReverb(value);
  }, []);

  const updateVolume = useCallback((value: number) => {
    if (!Number.isFinite(value)) return;
    settingsRef.current.volume = value;
    graphRef.current?.setVolume(value);
  }, []);

  const updateEQ = useCallback((index: number, gain: number) => {
    if (
      !Number.isInteger(index) ||
      index < 0 ||
      index >= settingsRef.current.eq.length ||
      !Number.isFinite(gain)
    )
      return;
    settingsRef.current.eq[index] = gain;
    graphRef.current?.setEQ(index, gain);
  }, []);

  useEffect(() => {
    // keeps mounted, before first upload
    const audio = audioRef.current;
    if (!audio) return;
    const player = createPlayer(audio);
    player.setSpeed(settingsRef.current.speed);
    playerRef.current = player;
    const playback = playbackRef.current;
    // The lock screen and media keys press the same Play button as the page.
    const active = () => !player.paused || playback.pending;
    const mediaSession = createMediaSession({
      play: () => {
        if (!active()) void togglePlayback();
      },
      pause: () => {
        if (active()) void togglePlayback();
      },
    });
    mediaSessionRef.current = mediaSession;
    let lastTime = 0;
    const unsubscribe = player.subscribe({
      time: () => {
        const time = player.currentTime;
        setProgress(time);
        // The song repeated: the system would otherwise count past the end.
        if (time < lastTime) reportPlayback();
        lastTime = time;
      },
      duration: () => {
        setDuration(player.duration);
        reportPlayback();
      },
      play: () => {
        setIsPlaying(true);
        reportPlayback();
      },
      pause: () => {
        setIsPlaying(false);
        reportPlayback();
      },
      error: () => {
        cancelPlayRequest(playback);
        unreadableRef.current = true;
        setUnreadable(true);
        setIsPlaying(false);
        setDuration(0);
        setProgress(0);
        setError(UNREADABLE_MESSAGE);
      },
    });

    return () => {
      cancelPlayRequest(playback);
      unsubscribe();
      mediaSession.dispose();
      mediaSessionRef.current = null;
      player.dispose();
      playerRef.current = null;
      if (probeRef.current) {
        probeRef.current.cancel();
        URL.revokeObjectURL(probeRef.current.url);
        probeRef.current = null;
      }
      if (objectURLRef.current) URL.revokeObjectURL(objectURLRef.current);
      objectURLRef.current = null;
      graphRef.current?.disconnect();
      graphRef.current = null;
      void contextRef.current?.close().catch(() => {
        // closed by browser
      });
      contextRef.current = null;
    };
  }, [togglePlayback, reportPlayback]);

  return {
    audioRef,
    audioFile,
    fileName,
    progress,
    duration,
    isPlaying,
    error,
    unreadable,
    liveSpeed,
    uploadAudio,
    togglePlayback,
    seek,
    updateSpeed,
    updateReverb,
    updateVolume,
    updateEQ,
  };
}
