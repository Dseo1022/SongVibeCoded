import { memo, useCallback, useEffect, useState } from "react";
import { Library, LogOut, Volume2, VolumeX } from "lucide-react";

import VinylPlayer from "./components/VinylPlayer";
import CurrentTrack from "./components/CurrentTrack";
import PlaybackControls from "./components/PlaybackControls";
import ProgressBar from "./components/ProgressBar";
import VolumeKnob from "./components/VolumeKnob";
import Crate from "./components/Crate";

import { loginUrl } from "./spotify/auth";
import { albumArt, hasToken, logout } from "./spotify/api";
import usePlayback from "./spotify/usePlayback";
import useLiked from "./spotify/useLiked";
import useAlbumColor from "./spotify/useAlbumColor";
import { isMuted, setMuted } from "./audio/vinylSounds";
import { accent, accentDark, accentLight } from "./theme";

// realistic stars, generated once when the page loads
const stars = [...Array(180)].map((_, i) => ({
  id: i,
  size: Math.random() * 3.2 + 0.4,
  top: Math.random() * 100,
  left: Math.random() * 100,
  opacity: Math.random() * 0.8 + 0.1,
  duration: Math.random() * 6 + 2,
  variant: Math.floor(Math.random() * 3)
}));

// memo so the 180 stars don't re-render on every playback update
const Starfield = memo(function Starfield() {
  return stars.map((star) => (
    <div
      key={star.id}
      style={{
        position: "absolute",
        width: star.size,
        height: star.size,
        borderRadius: "50%",
        top: `${star.top}%`,
        left: `${star.left}%`,
        opacity: star.opacity,

        background:
          star.variant === 0
            ? "#ffffff"
            : star.variant === 1
            ? "#cbd5e1"
            : accentLight(0.4),

        boxShadow:
          star.size > 2
            ? `0 0 ${star.size * 5}px rgba(255,255,255,0.35)`
            : "none",

        filter:
          star.size > 2 ? "blur(0.4px)" : "none",

        animation: `twinkle ${star.duration}s ease-in-out infinite alternate`
      }}
    />
  ));
});

export default function App() {
  const loggedIn = hasToken();

  const [soundsMuted, setSoundsMuted] = useState(isMuted);

  const [crateOpen, setCrateOpen] = useState(false);
  const closeCrate = useCallback(() => setCrateOpen(false), []);

  const toggleSounds = () => {
    setMuted(!soundsMuted);
    setSoundsMuted(!soundsMuted);
  };

  const {
    track,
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
    next,
    previous
  } = usePlayback();

  // the whole page takes its color from the current album
  const albumColor = useAlbumColor(albumArt(track));

  const { liked, toggleLike } = useLiked(track?.id);

  // space = play/pause, left/right = skip, up/down = volume,
  // S = shuffle, R = repeat, M = mute sounds, L = like, C = crate
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;

      // the crate has its own keys while it's open
      if (crateOpen) return;

      const tag = e.target.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || e.target.isContentEditable) {
        return;
      }

      switch (e.key) {
        case " ":
          // a focused button already handles space itself
          if (tag === "BUTTON") return;
          e.preventDefault();
          if (isPlaying) pause();
          else play();
          break;
        case "ArrowRight":
          next();
          break;
        case "ArrowLeft":
          previous();
          break;
        case "ArrowUp":
        case "ArrowDown":
          if (volume === null) return;
          e.preventDefault();
          setVolume(volume + (e.key === "ArrowUp" ? 5 : -5));
          break;
        case "m":
        case "M":
          setMuted(!soundsMuted);
          setSoundsMuted(!soundsMuted);
          break;
        case "l":
        case "L":
          toggleLike();
          break;
        case "s":
        case "S":
          toggleShuffle();
          break;
        case "r":
        case "R":
          cycleRepeat();
          break;
        case "c":
        case "C":
          if (loggedIn) setCrateOpen(true);
          break;
        default:
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isPlaying,
    soundsMuted,
    volume,
    play,
    pause,
    next,
    previous,
    setVolume,
    toggleLike,
    toggleShuffle,
    cycleRepeat,
    crateOpen,
    loggedIn
  ]);

  return (
    <div
      style={{
        height: "100vh",
        overflow: "hidden",
        position: "relative",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        flexDirection: "column",
        gap: "30px",
        "--accent": `rgb(${albumColor})`,
        transition: "--accent 0.8s ease",
        background: `radial-gradient(circle at top, ${accentDark(0.85)} 0%, ${accentDark(0.97)} 40%, #000000 100%)`
      }}
    >
      {/* subtle cosmic glow */}
      <div
        style={{
          position: "absolute",
          width: 700,
          height: 700,
          borderRadius: "50%",
          background:
            `radial-gradient(circle, ${accent(0.06)}, transparent 70%)`,
          filter: "blur(100px)"
        }}
      />

      <Starfield />

      {/* top-right buttons */}
      <div
        style={{
          position: "absolute",
          top: 24,
          right: 24,
          display: "flex",
          gap: "20px",
          zIndex: 10
        }}
      >
        {/* browse albums and playlists */}
        {loggedIn && (
          <button
            onClick={() => setCrateOpen(true)}
            title="Dig through your records (C)"
            style={cornerButtonStyle}
          >
            <Library size={24} />
          </button>
        )}

        {/* vinyl sound effects on/off */}
        <button
          onClick={toggleSounds}
          title={soundsMuted ? "Turn on vinyl sounds" : "Turn off vinyl sounds"}
          style={{
            ...cornerButtonStyle,
            opacity: soundsMuted ? 0.5 : 1
          }}
        >
          {soundsMuted ? <VolumeX size={24} /> : <Volume2 size={24} />}
        </button>

        {loggedIn && (
          <button
            onClick={logout}
            title="Log out of Spotify"
            style={cornerButtonStyle}
          >
            <LogOut size={24} />
          </button>
        )}
      </div>

      {/* vinyl */}
      {/* turntable: record, arm, and the volume knob in the corner */}
      <div style={{ position: "relative" }}>
        <VinylPlayer
          albumArt={albumArt(track)}
          isPlaying={isPlaying}
          position={position}
          duration={track?.duration_ms ?? 0}
          onPlay={play}
          onPause={pause}
          onSeek={seek}
          onPlayFrom={playFrom}
        />

        <VolumeKnob
          volume={volume}
          onChange={setVolume}
          style={{
            position: "absolute",
            left: 366,
            top: 285
          }}
        />
      </div>

      {/* current track */}
      <CurrentTrack
        track={track}
        liked={liked}
        onToggleLike={toggleLike}
      />

      {/* progress */}
      {track && (
        <ProgressBar
          position={position}
          duration={track.duration_ms}
          onSeek={seek}
        />
      )}

      {/* playback controls */}
      <PlaybackControls
        isPlaying={isPlaying}
        onPlay={play}
        onPause={pause}
        onNext={next}
        onPrevious={previous}
        shuffle={shuffle}
        repeat={repeat}
        onToggleShuffle={toggleShuffle}
        onCycleRepeat={cycleRepeat}
      />

      {loggedIn && (
        <Crate
          open={crateOpen}
          onClose={closeCrate}
          onPick={playContext}
        />
      )}

      {/* why the last command didn't work */}
      {notice && (
        <div
          role="status"
          style={{
            position: "absolute",
            bottom: 28,
            maxWidth: "calc(100% - 32px)",
            padding: "10px 18px",
            borderRadius: "14px",
            color: "white",
            fontFamily: "Space Grotesk",
            fontSize: "0.9rem",
            textAlign: "center",
            background: accent(0.12),
            border: `1px solid ${accent(0.4)}`,
            backdropFilter: "blur(10px)",
            zIndex: 20
          }}
        >
          {notice}
        </div>
      )}

      {/* login */}
      {!loggedIn && (
        <a
          href={loginUrl}
          style={{
            color: "white",
            fontSize: "1.1rem",
            textDecoration: "none",
            padding: "14px 28px",
            border: `2px solid ${accent(0.4)}`,
            borderRadius: "18px",
            background: accent(0.08),
            backdropFilter: "blur(10px)",
            boxShadow: `0 0 20px ${accent(0.18)}`,
            zIndex: 10
          }}
        >
          Login with Spotify
        </a>
      )}
    </div>
  );
}

const cornerButtonStyle = {
  border: "none",
  background: "transparent",
  color: accent(),
  cursor: "pointer",
  padding: 0,
  display: "flex",
  filter: `drop-shadow(0 0 10px ${accent(0.35)})`
};
