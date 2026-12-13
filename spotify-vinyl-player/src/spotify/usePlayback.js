import {
  useCallback,
  useEffect,
  useRef,
  useState
} from "react";

import { hasToken, spotifyFetch } from "./api";

// how often to check for changes made outside the app (phone, desktop app)
const PLAYING_POLL_MS = 8000;
const IDLE_POLL_MS = 20000;

// give Spotify a moment to switch tracks before asking again
const AFTER_SKIP_MS = 700;

// how long a "can't do that" message stays up
const NOTICE_MS = 5000;

// what to tell the user when Spotify refuses a playback command
const NOTICES = {
  404: "No active device. Open Spotify on your phone or computer, then try again.",
  403: "Spotify Premium is needed to control playback."
};

const VOLUME_NOTICES = {
  403: "This device doesn't let apps change its volume."
};

// send at most one volume change this often while the knob is turning
const VOLUME_SEND_MS = 250;

// ignore settings from polls for a bit after changing them, so controls don't jump back
const VOLUME_HOLD_MS = 3000;
const MODE_HOLD_MS = 3000;

// repeat button cycles through these in order
const REPEAT_MODES = ["off", "context", "track"];

// where the song is right now, counting time since the last update
export const positionAt = (position, now) =>
  position.ms +
  (position.playing ? Math.max(0, now - position.at) : 0);

export default function usePlayback() {
  const [track, setTrack] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);

  // the album or playlist the song is playing from, if any
  const [contextUri, setContextUri] = useState(null);

  // progress from Spotify plus when we got it, so the bar can tick between polls
  const [position, setPosition] = useState({
    ms: 0,
    at: 0,
    playing: false
  });

  // message shown when a command fails, null when there's nothing to say
  const [notice, setNotice] = useState(null);

  // device volume 0-100, null when unknown or the device doesn't allow it
  const [volume, setVolumeState] = useState(null);
  const volumeChangedAt = useRef(0);
  const volumeSend = useRef({ at: 0, timer: null, value: null });

  // shuffle on/off and repeat "off" | "context" (playlist/album) | "track"
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState("off");
  const modeChangedAt = useRef(0);

  const timer = useRef(null);
  const noticeTimer = useRef(null);
  const pollRef = useRef(() => {});

  useEffect(() => {
    if (!hasToken()) return;

    let cancelled = false;

    const schedule = (delay) => {
      clearTimeout(timer.current);

      // no polling while the tab is hidden
      if (!cancelled && !document.hidden) {
        timer.current = setTimeout(poll, delay);
      }
    };

    const poll = async () => {
      clearTimeout(timer.current);

      let delay = IDLE_POLL_MS;

      try {
        // one call gives both the track and the play state
        const res = await spotifyFetch("/me/player");
        if (cancelled) return;

        if (res?.status === 204) {
          setTrack(null);
          setContextUri(null);
          setIsPlaying(false);
          setPosition({ ms: 0, at: 0, playing: false });
        } else if (res?.ok) {
          const data = await res.json();
          const item = data.item ?? null;

          // keep the same object if the song didn't change, so nothing re-renders
          setTrack((prev) =>
            prev?.id === item?.id ? prev : item
          );
          setContextUri(data.context?.uri ?? null);
          setIsPlaying(data.is_playing);

          if (Date.now() - modeChangedAt.current > MODE_HOLD_MS) {
            setShuffle(Boolean(data.shuffle_state));
            setRepeat(data.repeat_state ?? "off");
          }

          if (Date.now() - volumeChangedAt.current > VOLUME_HOLD_MS) {
            setVolumeState(
              data.device?.supports_volume === false
                ? null
                : data.device?.volume_percent ?? null
            );
          }
          setPosition({
            ms: data.progress_ms ?? 0,
            at: Date.now(),
            playing: data.is_playing
          });

          if (data.is_playing && item) {
            const remaining =
              item.duration_ms - data.progress_ms;

            // check right when the song ends instead of up to 8s late
            delay = Math.min(
              PLAYING_POLL_MS,
              remaining + 500
            );
          }
        }
      } catch (err) {
        console.error("Playback fetch error:", err);
      }

      schedule(delay);
    };

    pollRef.current = poll;

    const onVisibilityChange = () => {
      if (document.hidden) {
        clearTimeout(timer.current);
      } else {
        poll();
      }
    };

    document.addEventListener(
      "visibilitychange",
      onVisibilityChange
    );

    poll();

    return () => {
      cancelled = true;
      clearTimeout(timer.current);
      document.removeEventListener(
        "visibilitychange",
        onVisibilityChange
      );
    };
  }, []);

  useEffect(() => () => clearTimeout(noticeTimer.current), []);

  // sends a playback command; returns false and tells the user if it failed
  const control = useCallback(async (path, method, notices = NOTICES, body) => {
    const res = await spotifyFetch(path, { method, body });
    if (!res || res.ok) return true;

    setNotice(
      notices[res.status] ??
        NOTICES[res.status] ??
        "Spotify couldn't do that. Try again."
    );
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(
      () => setNotice(null),
      NOTICE_MS
    );

    // undo the optimistic update by asking Spotify what's really going on
    pollRef.current();
    return false;
  }, []);

  const play = useCallback(async () => {
    setIsPlaying(true);
    setPosition((p) => ({
      ms: positionAt(p, Date.now()),
      at: Date.now(),
      playing: true
    }));
    await control("/me/player/play", "PUT");
  }, [control]);

  const pause = useCallback(async () => {
    setIsPlaying(false);
    setPosition((p) => ({
      ms: positionAt(p, Date.now()),
      at: Date.now(),
      playing: false
    }));
    await control("/me/player/pause", "PUT");
  }, [control]);

  const seek = useCallback(async (ms) => {
    setPosition((p) => ({ ...p, ms, at: Date.now() }));
    await control(
      `/me/player/seek?position_ms=${Math.round(ms)}`,
      "PUT"
    );
  }, [control]);

  // seek first, then play, so Spotify doesn't start from the old spot
  const playFrom = useCallback(async (ms) => {
    setIsPlaying(true);
    setPosition({ ms, at: Date.now(), playing: true });

    const sought = await control(
      `/me/player/seek?position_ms=${Math.round(ms)}`,
      "PUT"
    );
    if (sought) await control("/me/player/play", "PUT");
  }, [control]);

  useEffect(() => () => clearTimeout(volumeSend.current.timer), []);

  // updates the knob right away, sends to Spotify at most every VOLUME_SEND_MS
  const setVolume = useCallback((value) => {
    const next = Math.round(Math.min(100, Math.max(0, value)));

    setVolumeState(next);
    volumeChangedAt.current = Date.now();

    const send = volumeSend.current;
    send.value = next;
    if (send.timer) return;

    send.timer = setTimeout(() => {
      send.timer = null;
      send.at = Date.now();
      control(
        `/me/player/volume?volume_percent=${send.value}`,
        "PUT",
        VOLUME_NOTICES
      );
    }, Math.max(0, send.at + VOLUME_SEND_MS - Date.now()));
  }, [control]);

  const toggleShuffle = useCallback(() => {
    const next = !shuffle;

    setShuffle(next);
    modeChangedAt.current = Date.now();
    control(`/me/player/shuffle?state=${next}`, "PUT");
  }, [shuffle, control]);

  // off -> repeat playlist/album -> repeat song -> off
  const cycleRepeat = useCallback(() => {
    const next =
      REPEAT_MODES[
        (REPEAT_MODES.indexOf(repeat) + 1) % REPEAT_MODES.length
      ];

    setRepeat(next);
    modeChangedAt.current = Date.now();
    control(`/me/player/repeat?state=${next}`, "PUT");
  }, [repeat, control]);

  // play an album or playlist from the start, or from one of its songs
  const playContext = useCallback(async (uri, trackUri) => {
    setIsPlaying(true);
    setContextUri(uri);
    setPosition({ ms: 0, at: Date.now(), playing: true });

    const ok = await control("/me/player/play", "PUT", NOTICES, {
      context_uri: uri,
      ...(trackUri && { offset: { uri: trackUri } })
    });
    if (!ok) return;

    clearTimeout(timer.current);
    timer.current = setTimeout(
      () => pollRef.current(),
      AFTER_SKIP_MS
    );
  }, [control]);

  const skip = useCallback(async (direction) => {
    // new song starts at 0 until the next poll says otherwise
    setPosition((p) => ({ ...p, ms: 0, at: Date.now() }));

    if (!(await control(`/me/player/${direction}`, "POST"))) {
      return;
    }

    clearTimeout(timer.current);
    timer.current = setTimeout(
      () => pollRef.current(),
      AFTER_SKIP_MS
    );
  }, [control]);

  // Spotify can't jump into the queue, so skip forward one song at a time
  const skipAhead = useCallback(async (count) => {
    setIsPlaying(true);
    setPosition({ ms: 0, at: Date.now(), playing: true });

    for (let i = 0; i < count; i++) {
      if (!(await control("/me/player/next", "POST"))) return;
    }

    clearTimeout(timer.current);
    timer.current = setTimeout(
      () => pollRef.current(),
      AFTER_SKIP_MS
    );
  }, [control]);

  return {
    track,
    contextUri,
    isPlaying,
    position,
    notice,
    volume,
    setVolume,
    shuffle,
    repeat,
    toggleShuffle,
    cycleRepeat,
    play,
    pause,
    seek,
    playFrom,
    playContext,
    skipAhead,
    next: useCallback(() => skip("next"), [skip]),
    previous: useCallback(
      () => skip("previous"),
      [skip]
    )
  };
}
