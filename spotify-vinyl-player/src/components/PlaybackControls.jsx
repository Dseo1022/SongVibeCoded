import { memo } from "react";

import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Shuffle,
  Repeat,
  Repeat1
} from "lucide-react";

import { accent } from "../theme";

const REPEAT_TITLES = {
  off: "Repeat",
  context: "Repeat playlist/album",
  track: "Repeat song"
};

function PlaybackControls({
  isPlaying,
  onPlay,
  onPause,
  onNext,
  onPrevious,
  shuffle,
  repeat,
  onToggleShuffle,
  onCycleRepeat
}) {
  return (
    <div
      style={{
        display: "flex",
        gap: "42px",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 10
      }}
    >
      {/* shuffle */}
      <button
        onClick={onToggleShuffle}
        title={shuffle ? "Shuffle on" : "Shuffle off"}
        style={modeButtonStyle(shuffle)}
      >
        <Shuffle size={20} />
        <ModeDot on={shuffle} />
      </button>

      {/* previous */}
      <button onClick={onPrevious} style={buttonStyle}>
        <SkipBack size={26} />
      </button>

      {/* play/pause */}
      <button
        onClick={isPlaying ? onPause : onPlay}
        style={{
          ...buttonStyle,
          transform: "scale(1.15)"
        }}
      >
        {isPlaying ? (
          <Pause size={32} />
        ) : (
          <Play
            size={32}
            style={{ marginLeft: "4px" }}
          />
        )}
      </button>

      {/* next */}
      <button onClick={onNext} style={buttonStyle}>
        <SkipForward size={26} />
      </button>

      {/* repeat: off -> playlist/album -> song */}
      <button
        onClick={onCycleRepeat}
        title={REPEAT_TITLES[repeat]}
        style={modeButtonStyle(repeat !== "off")}
      >
        {repeat === "track" ? (
          <Repeat1 size={20} />
        ) : (
          <Repeat size={20} />
        )}
        <ModeDot on={repeat !== "off"} />
      </button>
    </div>
  );
}

export default memo(PlaybackControls);

const buttonStyle = {
  border: "none",
  background: "transparent",
  color: accent(),
  cursor: "pointer",
  transition: "all 0.25s ease",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  padding: 0,
  filter:
    `drop-shadow(0 0 10px ${accent(0.35)})`
};

// small glowing dot under shuffle/repeat when they're on
function ModeDot({ on }) {
  return (
    <span
      style={{
        position: "absolute",
        bottom: -10,
        left: "50%",
        width: 4,
        height: 4,
        borderRadius: "50%",
        transform: "translateX(-50%)",
        background: accent(),
        boxShadow: `0 0 6px ${accent()}`,
        opacity: on ? 1 : 0,
        transition: "opacity 0.25s ease"
      }}
    />
  );
}

const modeButtonStyle = (on) => ({
  ...buttonStyle,
  position: "relative",
  opacity: on ? 1 : 0.4,
  filter: on ? buttonStyle.filter : "none"
});
