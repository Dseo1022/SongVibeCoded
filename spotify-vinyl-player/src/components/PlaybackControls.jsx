import { useEffect } from "react";

export default function PlaybackControls({
  isPlaying,
  setIsPlaying
}) {
  const token = localStorage.getItem(
    "spotify_access_token"
  );

  // fetch playback state
  useEffect(() => {
    const fetchPlaybackState = async () => {
      if (!token) return;

      try {
        const response = await fetch(
          "https://api.spotify.com/v1/me/player",
          {
            headers: {
              Authorization: `Bearer ${token}`
            }
          }
        );

        if (!response.ok) return;

        const data = await response.json();

        setIsPlaying(data.is_playing);
      } catch (err) {
        console.log(err);
      }
    };

    fetchPlaybackState();

    const interval = setInterval(
      fetchPlaybackState,
      1000
    );

    return () => clearInterval(interval);
  }, [token, setIsPlaying]);

  const controlPlayback = async (
    endpoint,
    method = "POST"
  ) => {
    if (!token) return;

    try {
      await fetch(
        `https://api.spotify.com/v1/me/player/${endpoint}`,
        {
          method,
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      // optimistic UI update
      if (endpoint === "pause") {
        setIsPlaying(false);
      }

      if (endpoint === "play") {
        setIsPlaying(true);
      }
    } catch (err) {
      console.log(err);
    }
  };

  return (
    <div
      style={{
        display: "flex",
        gap: "30px",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 10
      }}
    >
      {/* previous */}
      <button
        onClick={() =>
          controlPlayback("previous")
        }
        style={buttonStyle}
      >
        ⏮
      </button>

      {/* play/pause */}
      <button
        onClick={() =>
          controlPlayback(
            isPlaying ? "pause" : "play",
            "PUT"
          )
        }
        style={{
          ...buttonStyle,
          fontSize: "2.5rem"
        }}
      >
        {isPlaying ? "⏸" : "▶"}
      </button>

      {/* next */}
      <button
        onClick={() => controlPlayback("next")}
        style={buttonStyle}
      >
        ⏭
      </button>
    </div>
  );
}

const buttonStyle = {
  border: "none",
  background: "transparent",
  color: "white",
  fontSize: "2rem",
  cursor: "pointer",
  transition: "0.2s ease",
  padding: "0"
};