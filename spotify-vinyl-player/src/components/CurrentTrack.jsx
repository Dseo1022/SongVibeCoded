import { memo } from "react";
import { Heart } from "lucide-react";

import { albumArt } from "../spotify/api";
import { accent, accentLight } from "../theme";

function CurrentTrack({ track, liked, onToggleLike }) {
  if (!track) {
    return (
      <div
        style={{
          color: "white",
          marginTop: "30px",
          fontSize: "1.2rem",
          fontFamily: "Space Grotesk"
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
        borderRadius: "20px"
      }}
    >
      <img
        src={albumArt(track)}
        alt="album art"
        width={70}
        height={70}
        style={{ borderRadius: "12px" }}
      />

      <div>
        <div
          style={{
            color: "white",
            fontSize: "1.2rem",
            fontWeight: "600",
            fontFamily: "Space Grotesk",
            letterSpacing: "1px"
          }}
        >
          {track.name}
        </div>

        <div
          style={{
            color: accentLight(0.3),
            marginTop: "4px",
            fontFamily: "Space Grotesk",
            fontWeight: "300",
            letterSpacing: "1px",
            fontSize: "0.9rem"
          }}
        >
          {track.artists
            .map((artist) => artist.name)
            .join(", ")}
        </div>
      </div>

      {/* save to Liked Songs */}
      <button
        onClick={onToggleLike}
        title={liked ? "Remove from Liked Songs" : "Save to Liked Songs"}
        style={{
          border: "none",
          background: "transparent",
          color: accent(),
          cursor: "pointer",
          padding: 0,
          marginLeft: "6px",
          display: "flex",
          transition: "transform 0.15s ease",
          filter: liked
            ? `drop-shadow(0 0 8px ${accent(0.6)})`
            : "none"
        }}
      >
        <Heart
          size={24}
          fill={liked ? "currentColor" : "none"}
        />
      </button>
    </div>
  );
}

export default memo(CurrentTrack);
