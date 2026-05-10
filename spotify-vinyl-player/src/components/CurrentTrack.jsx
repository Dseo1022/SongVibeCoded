import { useEffect, useState } from "react";

export default function CurrentTrack({ onTrackChange }) {
  const [track, setTrack] = useState(null);

  useEffect(() => {
    const fetchCurrentTrack = async () => {
      try {
        let token = localStorage.getItem(
          "spotify_access_token"
        );

        if (!token) {
          console.log("No token found");
          return;
        }

        const response = await fetch(
          "https://api.spotify.com/v1/me/player/currently-playing",
          {
            headers: {
              Authorization: `Bearer ${token}`
            }
          }
        );

        console.log("Spotify status:", response.status);

        // nothing playing
        if (response.status === 204) {
          setTrack(null);
          return;
        }

        // expired token
        if (response.status === 401) {
          console.log("Token expired");

          const refreshToken = localStorage.getItem(
            "spotify_refresh_token"
          );

          const refreshResponse = await fetch(
            "http://127.0.0.1:3001/refresh",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json"
              },
              body: JSON.stringify({
                refresh_token: refreshToken
              })
            }
          );

          const refreshData =
            await refreshResponse.json();

          token = refreshData.access_token;

          localStorage.setItem(
            "spotify_access_token",
            token
          );

          localStorage.setItem(
            "spotify_token_expiration",
            Date.now() +
              refreshData.expires_in * 1000
          );

          return fetchCurrentTrack();
        }

        const data = await response.json();

        console.log("Spotify data:", data);

        if (!data.item) {
          setTrack(null);
          return;
        }

        setTrack(data.item);

        if (onTrackChange) {
          onTrackChange(data.item);
        }
      } catch (err) {
        console.log("Track fetch error:", err);
      }
    };

    fetchCurrentTrack();

    const interval = setInterval(
      fetchCurrentTrack,
      1000
    );

    return () => clearInterval(interval);
  }, [onTrackChange]);

  if (!track) {
    return (
      <div
        style={{
          color: "white",
          marginTop: "30px",
          fontSize: "1.2rem"
        }}
      >
        No song playing
      </div>
    );
  }

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "20px",
        marginTop: "30px",
        padding: "16px 24px",
        borderRadius: "20px",
        background: "rgba(255,255,255,0.05)",
        backdropFilter: "blur(12px)",
        border: "1px solid rgba(255,255,255,0.08)"
      }}
    >
      <img
        src={track.album.images[0].url}
        alt="album art"
        style={{
          width: 70,
          height: 70,
          borderRadius: "12px"
        }}
      />

      <div>
        <div
          style={{
            color: "white",
            fontSize: "1.2rem",
            fontWeight: "bold"
          }}
        >
          {track.name}
        </div>

        <div
          style={{
            color: "#c084fc",
            marginTop: "4px"
          }}
        >
          {track.artists
            .map((artist) => artist.name)
            .join(", ")}
        </div>
      </div>
    </div>
  );
}