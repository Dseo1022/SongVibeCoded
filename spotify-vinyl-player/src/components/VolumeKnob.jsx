import { memo, useRef, useState } from "react";

import { accent, accentLight } from "../theme";

const SIZE = 52;

// the knob turns from -135deg (0%) to +135deg (100%), like a real dial
const SWEEP_DEGREES = 270;

// level ring around the knob
const RING_RADIUS = 31;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
const RING_SWEEP = (SWEEP_DEGREES / 360) * RING_LENGTH;

// how much one wheel notch changes the volume
const WHEEL_STEP = 2;

const getAngle = (x, y, rect) =>
  Math.atan2(
    y - (rect.top + rect.height / 2),
    x - (rect.left + rect.width / 2)
  ) *
  (180 / Math.PI);

// volume is null when the device doesn't allow volume control
function VolumeKnob({ volume, onChange, style }) {
  const knobRef = useRef(null);
  const drag = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const disabled = volume === null;
  const value = volume ?? 0;
  const rotation = (value / 100) * SWEEP_DEGREES - SWEEP_DEGREES / 2;

  const handlePointerDown = (e) => {
    if (disabled) return;

    e.currentTarget.setPointerCapture(e.pointerId);

    drag.current = {
      angle: getAngle(
        e.clientX,
        e.clientY,
        knobRef.current.getBoundingClientRect()
      ),
      value
    };

    setIsDragging(true);
  };

  // turn it in a circle, like the record
  const handlePointerMove = (e) => {
    if (!drag.current) return;

    const angle = getAngle(
      e.clientX,
      e.clientY,
      knobRef.current.getBoundingClientRect()
    );

    let delta = angle - drag.current.angle;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;

    drag.current.angle = angle;
    drag.current.value = Math.min(
      100,
      Math.max(0, drag.current.value + (delta / SWEEP_DEGREES) * 100)
    );

    onChange(drag.current.value);
  };

  const handlePointerUp = () => {
    drag.current = null;
    setIsDragging(false);
  };

  const handleWheel = (e) => {
    if (disabled) return;
    onChange(value + (e.deltaY < 0 ? WHEEL_STEP : -WHEEL_STEP));
  };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: "6px",
        opacity: disabled ? 0.35 : 1,
        zIndex: 4,
        ...style
      }}
    >
      <div
        ref={knobRef}
        role="slider"
        aria-label="Volume"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        aria-disabled={disabled}
        title={
          disabled
            ? "This device doesn't support volume control"
            : `Volume ${value}%`
        }
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        style={{
          position: "relative",
          width: SIZE,
          height: SIZE,
          cursor: disabled
            ? "not-allowed"
            : isDragging
            ? "grabbing"
            : "grab",
          touchAction: "none",
          userSelect: "none"
        }}
      >
        {/* level ring, starts bottom-left and runs clockwise */}
        <svg
          width={SIZE + 16}
          height={SIZE + 16}
          viewBox="0 0 68 68"
          style={{
            position: "absolute",
            top: -8,
            left: -8,
            transform: "rotate(135deg)",
            pointerEvents: "none"
          }}
        >
          <circle
            cx="34"
            cy="34"
            r={RING_RADIUS}
            fill="none"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={`${RING_SWEEP} ${RING_LENGTH}`}
          />
          <circle
            cx="34"
            cy="34"
            r={RING_RADIUS}
            fill="none"
            stroke={accent()}
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray={`${(value / 100) * RING_SWEEP} ${RING_LENGTH}`}
            style={{
              filter: `drop-shadow(0 0 4px ${accent(0.6)})`
            }}
          />
        </svg>

        {/* knob body with ridged edge */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            background:
              "repeating-conic-gradient(#2a2a32 0deg 6deg, #18181e 6deg 12deg)",
            boxShadow:
              "0 4px 10px rgba(0,0,0,0.6), inset 0 1px 1px rgba(255,255,255,0.12)",
            transform: `rotate(${rotation}deg)`
          }}
        >
          {/* cap */}
          <div
            style={{
              position: "absolute",
              inset: 6,
              borderRadius: "50%",
              background:
                "radial-gradient(circle at 35% 30%, #3e3e48, #141418 75%)"
            }}
          />

          {/* pointer line */}
          <div
            style={{
              position: "absolute",
              top: 9,
              left: "50%",
              width: 3,
              height: 12,
              borderRadius: 2,
              transform: "translateX(-50%)",
              background: accentLight(0.2),
              boxShadow: `0 0 6px ${accent(0.8)}`
            }}
          />
        </div>
      </div>

      <div
        style={{
          color: accentLight(0.3),
          fontFamily: "Space Grotesk",
          fontSize: "0.7rem",
          letterSpacing: "2px",
          fontVariantNumeric: "tabular-nums"
        }}
      >
        {isDragging ? value : "VOL"}
      </div>
    </div>
  );
}

export default memo(VolumeKnob);
