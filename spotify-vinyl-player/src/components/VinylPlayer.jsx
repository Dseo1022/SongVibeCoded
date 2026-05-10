import { useRef, useState, useEffect } from "react";

export default function VinylPlayer({
  albumArt,
  isPlaying
}) {
  const vinylRef = useRef(null);

  const [rotation, setRotation] = useState(0);
  const [isDragging, setIsDragging] =
    useState(false);

  const lastAngle = useRef(0);
  const animationFrame = useRef(null);

  const getAngle = (x, y, rect) => {
    const centerX =
      rect.left + rect.width / 2;

    const centerY =
      rect.top + rect.height / 2;

    return (
      Math.atan2(
        y - centerY,
        x - centerX
      ) *
      (180 / Math.PI)
    );
  };

  useEffect(() => {
    const spin = () => {
      if (!isDragging && isPlaying) {
        setRotation((prev) => prev + 0.4);
      }

      animationFrame.current =
        requestAnimationFrame(spin);
    };

    animationFrame.current =
      requestAnimationFrame(spin);

    return () =>
      cancelAnimationFrame(
        animationFrame.current
      );
  }, [isDragging, isPlaying]);

  const handlePointerDown = (e) => {
    setIsDragging(true);

    const rect =
      vinylRef.current.getBoundingClientRect();

    lastAngle.current = getAngle(
      e.clientX,
      e.clientY,
      rect
    );
  };

  const handlePointerMove = (e) => {
    if (!isDragging) return;

    const rect =
      vinylRef.current.getBoundingClientRect();

    const currentAngle = getAngle(
      e.clientX,
      e.clientY,
      rect
    );

    let delta =
      currentAngle - lastAngle.current;

    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;

    setRotation((prev) => prev + delta);

    lastAngle.current = currentAngle;
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  return (
    <div
      style={{
        width: 340,
        height: 340,
        display: "flex",
        justifyContent: "center",
        alignItems: "center"
      }}
    >
      <div
        ref={vinylRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        style={{
          width: "100%",
          height: "100%",
          borderRadius: "50%",
          position: "relative",
          cursor: isDragging
            ? "grabbing"
            : "grab",
          userSelect: "none",
          touchAction: "none",
          transform: `rotate(${rotation}deg)`,
          background:
            "radial-gradient(circle, #6d28d9 15%, #3b0764 50%, #14001f 100%)",
          border: "8px solid #7c3aed",
          willChange: "transform",
          overflow: "hidden",
          boxShadow:
            "0 0 40px rgba(124,58,237,0.35), inset 0 0 30px rgba(255,255,255,0.05)"
        }}
      >
        {/* grooves */}
        {[...Array(14)].map((_, i) => (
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
        ))}

        {/* center label */}
        <div
          style={{
            position: "absolute",
            width: 110,
            height: 110,
            borderRadius: "50%",
            backgroundImage: albumArt
              ? `url(${albumArt})`
              : "linear-gradient(135deg, #c084fc, #7e22ce)",
            backgroundSize: "cover",
            backgroundPosition: "center",
            top: "50%",
            left: "50%",
            transform:
              "translate(-50%, -50%)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            boxShadow:
              "0 0 25px rgba(192,132,252,0.5)"
          }}
        >
          {/* dark overlay */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: "50%",
              background:
                "rgba(0,0,0,0.35)"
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
                id="circlePath"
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
              style={{
                fontFamily: "Orbitron"
              }}
            >
              <textPath
                href="#circlePath"
                startOffset="0%"
              >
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
    </div>
  );
}