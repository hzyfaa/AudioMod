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
  const objectURLRef = useRef<string | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const graphRef = useRef<AudioGraph | null>(null);
  const playbackRef = useRef<PlaybackRequest>({ request: 0, pending: false });
  // A chosen file that is still being checked, before it replaces the song.
  const probeRef = useRef<{ url: string; cancel: () => void } | null>(null);
  const unreadableRef = useRef(false);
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
        player.pause();
        if (objectURLRef.current) URL.revokeObjectURL(objectURLRef.current);
        objectURLRef.current = url;
        unreadableRef.current = false;
        setUnreadable(false);
        setAudioFile(url);
        setFileName(file.name.replace(/\.[^/.]+$/, ""));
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
  }, []);

  const togglePlayback = useCallback(async () => {
    const player = playerRef.current;
    if (!player || !objectURLRef.current || unreadableRef.current) return;

    if (!player.paused || playbackRef.current.pending) {
      cancelPlayRequest(playbackRef.current);
      player.pause();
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
        // iOS takes the output away when headphones come out, or for a call.
        // Pause with it, so the button says Play and the next tap wakes it.
        created.onstatechange = () => {
          if (created.state === "running" || playbackRef.current.pending)
            return;
          if (!player.paused) player.pause();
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
      const waking =
        context.state === "running" || context.state === "closed"
          ? null
          : context.resume();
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
  }, []);

  const seek = useCallback((value: number) => {
    const position = playerRef.current?.seek(value) ?? null;
    if (position !== null) setProgress(position);
  }, []);

  const updateSpeed = useCallback((value: number) => {
    if (!Number.isFinite(value)) return;
    const speed = Math.min(2, Math.max(0.5, value));
    settingsRef.current.speed = speed;
    playerRef.current?.setSpeed(speed);
  }, []);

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
    const unsubscribe = player.subscribe({
      time: () => setProgress(player.currentTime),
      duration: () => setDuration(player.duration),
      play: () => setIsPlaying(true),
      pause: () => setIsPlaying(false),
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
  }, []);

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
