import { useRef, useState, useEffect, useCallback } from "react";
import {
  createAudioGraph,
  DEFAULT_VOLUME,
  EQ_FREQUENCIES,
  type AudioGraph,
} from "@/audio/audioGraph";
import { getAudioFileError } from "@/utils/audioFile";
import { probeAudio } from "@/utils/probeAudio";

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
    probe.cancel = probeAudio(url, (readable) => {
      if (probeRef.current !== probe) return;
      probeRef.current = null;
      if (!readable) {
        URL.revokeObjectURL(url);
        setError(UNREADABLE_MESSAGE);
        return;
      }
      cancelPlayRequest(playbackRef.current);
      audioRef.current?.pause();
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
    });
  }, []);

  const togglePlayback = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio || !objectURLRef.current || unreadableRef.current) return;

    if (!audio.paused || playbackRef.current.pending) {
      cancelPlayRequest(playbackRef.current);
      audio.pause();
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
          if (!audio.paused) audio.pause();
        };
        context = contextRef.current = created;
      }
      if (!graphRef.current) {
        const graph = createAudioGraph(context, audio);
        graphRef.current = graph;
        const settings = settingsRef.current;
        graph.setReverb(settings.reverb);
        graph.setVolume(settings.volume);
        settings.eq.forEach((gain, index) => graph.setEQ(index, gain));
      }
      audio.preservesPitch = false;
      audio.playbackRate = settingsRef.current.speed;
      // Any state but running needs waking: iOS also has "interrupted". Both
      // calls are made now, inside the tap, which is when iOS allows them. A
      // newer upload, stop, or unmount pauses the element itself.
      const waking =
        context.state === "running" || context.state === "closed"
          ? null
          : context.resume();
      await Promise.all([waking, audio.play()]);
    } catch (reason) {
      if (request === playbackRef.current.request) {
        // The element may have started even though the output didn't.
        audio.pause();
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
    const audio = audioRef.current;
    if (
      !audio ||
      !Number.isFinite(value) ||
      !Number.isFinite(audio.duration) ||
      audio.duration <= 0
    )
      return;
    audio.currentTime = Math.min(audio.duration, Math.max(0, value));
    setProgress(audio.currentTime);
  }, []);

  const updateSpeed = useCallback((value: number) => {
    if (!Number.isFinite(value)) return;
    const speed = Math.min(2, Math.max(0.5, value));
    settingsRef.current.speed = speed;
    const audio = audioRef.current;
    if (audio && audio.playbackRate !== speed) audio.playbackRate = speed;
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
    const playback = playbackRef.current;
    const onTimeUpdate = () =>
      setProgress(Number.isFinite(audio.currentTime) ? audio.currentTime : 0);
    const onMetadata = () => {
      setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
      audio.preservesPitch = false;
      audio.playbackRate = settingsRef.current.speed;
    };
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onError = () => {
      cancelPlayRequest(playback);
      unreadableRef.current = true;
      setUnreadable(true);
      setIsPlaying(false);
      setDuration(0);
      setProgress(0);
      setError(UNREADABLE_MESSAGE);
    };
    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("loadedmetadata", onMetadata);
    audio.addEventListener("durationchange", onMetadata);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onPause);
    audio.addEventListener("error", onError);

    return () => {
      cancelPlayRequest(playback);
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("loadedmetadata", onMetadata);
      audio.removeEventListener("durationchange", onMetadata);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onPause);
      audio.removeEventListener("error", onError);
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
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
    uploadAudio,
    togglePlayback,
    seek,
    updateSpeed,
    updateReverb,
    updateVolume,
    updateEQ,
  };
}
