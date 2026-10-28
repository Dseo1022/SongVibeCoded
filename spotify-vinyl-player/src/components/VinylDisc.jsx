import { memo, useId } from "react";

import { accent, accentDark, accentLight } from "../theme";

// the disc is drawn at this size; smaller copies are scaled down from it
export const DISC_SIZE = 340;

// grooves never change, so build them once
const grooves = [...Array(14)].map((_, i) => (
  <div
    key={i}
    style={{
      position: "absolute",
      inset: 18 + i * 9,
      borderRadius: "50%",
      border:
        i % 2 === 0
          ? "1px solid rgba(255,255,255,0.08)"
          : "1px solid rgba(0,0,0,0.2)"
    }}
  />
));

// the record itself: grooves, shine and album-art label.
// pass `size` to draw a scaled-down copy (the crate), or a ref and
// handlers to make it interactive (the turntable)
function VinylDisc({ albumArt, size = DISC_SIZE, ref, style, ...props }) {
  // each disc needs its own path id for the label's circular text
  const pathId = useId();

  const disc = (
    <div
      ref={ref}
      {...props}
      style={{
        width: DISC_SIZE,
        height: DISC_SIZE,
        boxSizing: "border-box",
        borderRadius: "50%",
        position: "relative",
        background:
          "radial-gradient(circle, #444 15%, #111 50%, #000 100%)",
        border: "8px solid #111",
        overflow: "hidden",
        boxShadow: `0 0 55px ${accent(0.45)},
           inset 0 0 30px rgba(255,255,255,0.05)`,
        ...(size !== DISC_SIZE && {
          transform: `scale(${size / DISC_SIZE})`,
          transformOrigin: "top left"
        }),
        ...style
      }}
    >
      {/* vinyl shine */}
      <div
        style={{
          position: "absolute",
          width: "140%",
          height: "140%",
          top: "-20%",
          left: "-20%",
          borderRadius: "50%",
          background:
            "conic-gradient(from 180deg, transparent 0deg, rgba(255,255,255,0.12) 40deg, transparent 80deg, transparent 180deg, rgba(255,255,255,0.05) 220deg, transparent 260deg)",
          mixBlendMode: "screen",
          pointerEvents: "none"
        }}
      />

      {grooves}

      {/* center label */}
      <div
        style={{
          position: "absolute",
          width: 110,
          height: 110,
          borderRadius: "50%",
          backgroundImage: albumArt
            ? `url(${albumArt})`
            : `linear-gradient(135deg, ${accentLight(0.3)}, ${accentDark(0.3)})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          boxShadow: `0 0 25px ${accent(0.35)}`
        }}
      >
        {/* dark overlay */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            background: "rgba(0,0,0,0.35)"
          }}
        />

        {/* circular text */}
        <svg
          width="110"
          height="110"
          viewBox="0 0 110 110"
          style={{
            position: "absolute",
            zIndex: 5
          }}
        >
          <defs>
            <path
              id={pathId}
              d="
                M 55, 55
                m -38, 0
                a 38,38 0 1,1 76,0
                a 38,38 0 1,1 -76,0
              "
            />
          </defs>

          <text
            fill="white"
            fontSize="8"
            letterSpacing="3"
            fontWeight="700"
            style={{ fontFamily: "Orbitron" }}
          >
            <textPath href={`#${pathId}`} startOffset="0%">
              VIBES • VIBES • VIBES • VIBES
            </textPath>
          </text>
        </svg>

        {/* center hole */}
        <div
          style={{
            width: 16,
            height: 16,
            borderRadius: "50%",
            background: "#111",
            zIndex: 10
          }}
        />
      </div>
    </div>
  );

  if (size === DISC_SIZE) return disc;

  // scaling doesn't shrink the layout box, so wrap it in one the right size
  return (
    <div style={{ width: size, height: size, borderRadius: "50%" }}>
      {disc}
    </div>
  );
}

export default memo(VinylDisc);
