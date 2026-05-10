import { useMemo, useState } from "react";

import VinylPlayer from "./components/VinylPlayer";
import CurrentTrack from "./components/CurrentTrack";
import PlaybackControls from "./components/PlaybackControls";

import { loginUrl } from "./spotify/auth";

export default function App() {
  const token = localStorage.getItem(
    "spotify_access_token"
  );

  const [currentTrack, setCurrentTrack] =
    useState(null);

  const [isPlaying, setIsPlaying] =
    useState(false);

  // generate stars once
  const stars = useMemo(() => {
    return [...Array(140)].map((_, i) => ({
      id: i,
      size: Math.random() * 3 + 1,
      top: Math.random() * 100,
      left: Math.random() * 100,
      opacity: Math.random(),
      duration: Math.random() * 4 + 2
    }));
  }, []);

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
        background:
          "radial-gradient(circle at top, #3b0764 0%, #14001f 45%, #020617 100%)"
      }}
    >
      {/* glowing center aura */}
      <div
        style={{
          position: "absolute",
          width: 500,
          height: 500,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(168,85,247,0.15), transparent 70%)",
          filter: "blur(60px)"
        }}
      />

      {/* blinking stars */}
      {stars.map((star) => (
        <div
          key={star.id}
          style={{
            position: "absolute",
            width: star.size,
            height: star.size,
            background: "white",
            borderRadius: "50%",
            top: `${star.top}%`,
            left: `${star.left}%`,
            opacity: star.opacity,
            animation: `twinkle ${star.duration}s ease-in-out infinite alternate`
          }}
        />
      ))}

      {/* vinyl */}
      <VinylPlayer
        albumArt={
          currentTrack?.album?.images?.[0]?.url
        }
        isPlaying={isPlaying}
      />

      {/* song info */}
      <CurrentTrack
        onTrackChange={setCurrentTrack}
      />

      {/* controls */}
      <PlaybackControls
        isPlaying={isPlaying}
        setIsPlaying={setIsPlaying}
      />

      {/* login */}
      {!token && (
        <a
          href={loginUrl}
          style={{
            color: "white",
            fontSize: "1.1rem",
            textDecoration: "none",
            padding: "14px 28px",
            border:
              "2px solid rgba(168,85,247,0.5)",
            borderRadius: "18px",
            background:
              "rgba(168,85,247,0.08)",
            backdropFilter: "blur(10px)",
            boxShadow:
              "0 0 20px rgba(168,85,247,0.25)",
            zIndex: 10
          }}
        >
          Login with Spotify
        </a>
      )}

      <style>
        {`
          @keyframes twinkle {
            0% {
              opacity: 0.15;
              transform: scale(0.8);
            }

            50% {
              opacity: 1;
              transform: scale(1.4);
            }

            100% {
              opacity: 0.2;
              transform: scale(0.9);
            }
          }
        `}
      </style>
    </div>
  );
}