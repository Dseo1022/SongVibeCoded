import { memo, useEffect, useRef, useState } from "react";

import { positionAt } from "../spotify/usePlayback";
import { accent, accentLight } from "../theme";

const formatTime = (ms) => {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, "0");

  return `${minutes}:${seconds}`;
};

function ProgressBar({ position, duration, onSeek }) {
  const barRef = useRef(null);

  const [now, setNow] = useState(Date.now);

  // where the user is dragging to, null when not dragging
  const [dragMs, setDragMs] = useState(null);

  // tick while playing so the bar moves between polls
  useEffect(() => {
    if (!position.playing) return;

    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [position.playing]);

  const msFromPointer = (e) => {
    const rect = barRef.current.getBoundingClientRect();
    const fraction = Math.min(
      1,
      Math.max(0, (e.clientX - rect.left) / rect.width)
    );

    return fraction * duration;
  };

  const handlePointerDown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragMs(msFromPointer(e));
  };

  const handlePointerMove = (e) => {
    if (dragMs === null) return;
    setDragMs(msFromPointer(e));
  };

  const handlePointerUp = () => {
    if (dragMs === null) return;

    onSeek(dragMs);
    setNow(Date.now());
    setDragMs(null);
  };

  const shown =
    dragMs ?? Math.min(positionAt(position, now), duration);
  const percent = duration ? (shown / duration) * 100 : 0;

  return (
    <div
      style={{
        width: 340,
        display: "flex",
        alignItems: "center",
        gap: "14px",
        color: accentLight(0.3),
        fontFamily: "Space Grotesk",
        fontSize: "0.8rem",
        letterSpacing: "1px",
        zIndex: 10
      }}
    >
      <span style={timeStyle}>{formatTime(shown)}</span>

      <div
        ref={barRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => setDragMs(null)}
        style={{
          flex: 1,
          height: 18,
          display: "flex",
          alignItems: "center",
          cursor: "pointer",
          touchAction: "none"
        }}
      >
        {/* track */}
        <div
          style={{
            position: "relative",
            width: "100%",
            height: 4,
            borderRadius: 2,
            background: accent(0.18)
          }}
        >
          {/* filled part */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              width: `${percent}%`,
              borderRadius: 2,
              background: accent(),
              boxShadow: `0 0 10px ${accent(0.5)}`
            }}
          />

          {/* handle */}
          <div
            style={{
              position: "absolute",
              left: `${percent}%`,
              top: "50%",
              width: dragMs === null ? 10 : 14,
              height: dragMs === null ? 10 : 14,
              borderRadius: "50%",
              background: accentLight(0.75),
              transform: "translate(-50%, -50%)",
              boxShadow: `0 0 10px ${accent(0.8)}`,
              transition: "width 0.15s, height 0.15s"
            }}
          />
        </div>
      </div>

      <span style={timeStyle}>{formatTime(duration)}</span>
    </div>
  );
}

export default memo(ProgressBar);

const timeStyle = {
  width: 36,
  textAlign: "center",
  fontVariantNumeric: "tabular-nums"
};
