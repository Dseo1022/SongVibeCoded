import {
  memo,
  useEffect,
  useRef,
  useState
} from "react";

import { positionAt } from "../spotify/usePlayback";
import { accent } from "../theme";
import VinylDisc from "./VinylDisc";
import {
  needleDrop,
  needleLift,
  startScratch,
  updateScratch,
  stopScratch
} from "../audio/vinylSounds";

// same speed as before (0.4deg per frame at 60fps), but steady on any refresh rate
const DEGREES_PER_SECOND = 24;

const getAngle = (x, y, rect) => {
  const centerX = rect.left + rect.width / 2;
  const centerY = rect.top + rect.height / 2;

  return (
    Math.atan2(y - centerY, x - centerX) *
    (180 / Math.PI)
  );
};

// tonearm angle at the start of a song (outer groove)
const ARM_ON_DEGREES = 22;

// and at the end, just outside the label
const ARM_END_DEGREES = 38;

// the arm glide is mostly done by this point, so the drop sound waits for it
const ARM_LAND_MS = 400;

// dropping the needle closer than this to where it already is won't seek
const ARM_SEEK_MIN_DEGREES = 0.5;

// never seek right to the end, or Spotify jumps to the next song
const END_MARGIN_MS = 1500;

// less movement than this counts as a click, not a drag
const ARM_CLICK_PX = 4;

// arm angle that points at (x, y), 0 = straight down from the pivot
const getArmAngle = (x, y, pivot) =>
  Math.atan2(pivot.x - x, y - pivot.y) * (180 / Math.PI);

function VinylPlayer({
  albumArt,
  isPlaying,
  position,
  duration,
  onPlay,
  onPause,
  onSeek,
  onPlayFrom
}) {
  const vinylRef = useRef(null);

  // rotation lives in a ref and is written straight to the DOM,
  // so spinning doesn't re-render the component every frame
  const rotation = useRef(0);
  const lastAngle = useRef(0);
  const lastMoveTime = useRef(0);
  const wasPlaying = useRef(false);

  const [isDragging, setIsDragging] = useState(false);

  // tonearm drag: angle follows the pointer, null when not dragging
  const armBaseRef = useRef(null);
  const armDrag = useRef(null);
  const [armAngle, setArmAngle] = useState(null);

  // set when the needle was placed by hand, so the drop sound doesn't wait for a glide
  const armPlacedByHand = useRef(false);

  // tick while playing so the needle creeps inward between polls
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    if (!position.playing) return;

    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [position.playing]);

  const songFraction = duration
    ? Math.min(1, positionAt(position, now) / duration)
    : 0;

  // where the needle sits on the record for the current point in the song
  const playAngle =
    ARM_ON_DEGREES +
    (ARM_END_DEGREES - ARM_ON_DEGREES) * songFraction;


  const applyRotation = () => {
    vinylRef.current.style.transform = `rotate(${rotation.current}deg)`;
  };

  // spinning animation, only runs while playing
  useEffect(() => {
    if (!isPlaying || isDragging) return;

    let frame;
    let last = performance.now();

    const spin = (now) => {
      rotation.current +=
        ((now - last) / 1000) * DEGREES_PER_SECOND;
      last = now;
      applyRotation();
      frame = requestAnimationFrame(spin);
    };

    frame = requestAnimationFrame(spin);

    return () => cancelAnimationFrame(frame);
  }, [isPlaying, isDragging]);

  // the arm stays down while scratching, like a real needle
  const armOn = isPlaying || isDragging;

  // needle sounds whenever the arm goes onto or off the record
  const armWasOn = useRef(armOn);

  useEffect(() => {
    if (armOn === armWasOn.current) return;
    armWasOn.current = armOn;

    if (armOn) {
      needleDrop(armPlacedByHand.current ? 0 : ARM_LAND_MS);
    } else {
      needleLift();
    }

    armPlacedByHand.current = false;
  }, [armOn]);

  // grab = pause
  const handlePointerDown = (e) => {
    // keep receiving moves even if the pointer leaves the record
    e.currentTarget.setPointerCapture(e.pointerId);

    setIsDragging(true);

    lastAngle.current = getAngle(
      e.clientX,
      e.clientY,
      vinylRef.current.getBoundingClientRect()
    );

    lastMoveTime.current = performance.now();
    startScratch();

    wasPlaying.current = isPlaying;
    if (isPlaying) onPause();
  };

  // rotate vinyl manually
  const handlePointerMove = (e) => {
    if (!isDragging) return;

    const currentAngle = getAngle(
      e.clientX,
      e.clientY,
      vinylRef.current.getBoundingClientRect()
    );

    let delta = currentAngle - lastAngle.current;

    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;

    rotation.current += delta;
    lastAngle.current = currentAngle;
    applyRotation();

    const now = performance.now();
    const seconds = Math.max(0.001, (now - lastMoveTime.current) / 1000);
    lastMoveTime.current = now;
    updateScratch(delta / seconds);
  };

  // release = resume, but only if it was playing before the grab
  const handlePointerUp = () => {
    if (!isDragging) return;

    setIsDragging(false);
    stopScratch();
    if (wasPlaying.current) onPlay();
  };

  const armPivot = () => {
    const rect = armBaseRef.current.getBoundingClientRect();
    return {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2
    };
  };

  const handleArmPointerDown = (e) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);

    const startAngle = isPlaying ? playAngle : 0;

    armDrag.current = {
      startX: e.clientX,
      startY: e.clientY,
      startAngle,
      pointerAngle: getArmAngle(e.clientX, e.clientY, armPivot()),
      moved: false
    };

    setArmAngle(startAngle);
  };

  const handleArmPointerMove = (e) => {
    const drag = armDrag.current;
    if (!drag) return;

    if (
      Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) >
      ARM_CLICK_PX
    ) {
      drag.moved = true;
    }

    // move by how far the pointer turned, so the arm doesn't jump to it
    const delta =
      getArmAngle(e.clientX, e.clientY, armPivot()) -
      drag.pointerAngle;

    setArmAngle(
      Math.min(
        ARM_END_DEGREES,
        Math.max(0, drag.startAngle + delta)
      )
    );
  };

  // dropped past halfway to the record = play from where the needle landed,
  // otherwise pause; the transition glides it the rest of the way
  const handleArmPointerUp = () => {
    const drag = armDrag.current;
    if (!drag) return;

    armDrag.current = null;
    setArmAngle(null);

    // a click just toggles
    if (!drag.moved) {
      if (isPlaying) onPause();
      else onPlay();
      return;
    }

    if (armAngle <= ARM_ON_DEGREES / 2) {
      if (isPlaying) onPause();
      return;
    }

    // the lead-in before the first groove counts as the start of the song
    const fraction = Math.max(
      0,
      (armAngle - ARM_ON_DEGREES) /
        (ARM_END_DEGREES - ARM_ON_DEGREES)
    );
    const ms = Math.min(
      fraction * duration,
      Math.max(0, duration - END_MARGIN_MS)
    );

    const relocated =
      duration &&
      Math.abs(armAngle - playAngle) > ARM_SEEK_MIN_DEGREES;

    if (isPlaying) {
      if (relocated) {
        needleDrop();
        onSeek(ms);
      }
    } else {
      armPlacedByHand.current = true;
      if (relocated) onPlayFrom(ms);
      else onPlay();
    }
  };

  const armRotation = armAngle ?? (armOn ? playAngle : 0);

  return (
    <div
      style={{
        width: 340,
        height: 340,
        position: "relative",
        display: "flex",
        justifyContent: "center",
        alignItems: "center"
      }}
    >
      <VinylDisc
        ref={vinylRef}
        albumArt={albumArt}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{
          cursor: isDragging ? "grabbing" : "grab",
          userSelect: "none",
          touchAction: "none",
          willChange: "transform"
        }}
      />

      {/* tonearm base */}
      <div
        ref={armBaseRef}
        style={{
          position: "absolute",
          left: 342,
          top: 2,
          width: 56,
          height: 56,
          borderRadius: "50%",
          background:
            "radial-gradient(circle at 35% 35%, #3a3a44, #121216 70%)",
          border: "1px solid rgba(255,255,255,0.08)",
          boxShadow: `0 0 18px ${accent(0.25)}`,
          pointerEvents: "none"
        }}
      />

      {/* tonearm, stays down while scratching like a real needle */}
      <svg
        width="100"
        height="290"
        viewBox="0 0 100 290"
        style={{
          position: "absolute",
          left: 320,
          top: -10,
          transformOrigin: "50px 40px",
          transform: `rotate(${armRotation}deg)`,
          // follow the pointer exactly while dragging, glide otherwise
          transition:
            armAngle === null
              ? "transform 0.9s cubic-bezier(0.3, 0.7, 0.3, 1)"
              : "none",
          // only the arm itself is grabbable, not the whole box
          pointerEvents: "none",
          touchAction: "none",
          zIndex: 3,
          filter: "drop-shadow(0 6px 6px rgba(0,0,0,0.6))"
        }}
      >
        {/* counterweight */}
        <rect
          x="36"
          y="0"
          width="28"
          height="22"
          rx="4"
          fill="#2a2a30"
          stroke="rgba(255,255,255,0.15)"
        />
        <line
          x1="50"
          y1="22"
          x2="50"
          y2="40"
          stroke="#9a9aa4"
          strokeWidth="4"
        />

        {/* arm */}
        <polyline
          points="50,40 50,238 40,262"
          fill="none"
          stroke="#cfcfd8"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* pivot */}
        <circle
          cx="50"
          cy="40"
          r="10"
          fill="#3a3a44"
          stroke="rgba(255,255,255,0.2)"
        />

        {/* headshell */}
        <rect
          x="30"
          y="256"
          width="20"
          height="26"
          rx="3"
          fill="#1c1c22"
          stroke={accent(0.7)}
          transform="rotate(25 40 269)"
        />

        {/* invisible wide hit area so the thin arm is easy to grab */}
        <polyline
          points="50,0 50,238 40,280"
          fill="none"
          stroke="transparent"
          strokeWidth="22"
          strokeLinecap="round"
          onPointerDown={handleArmPointerDown}
          onPointerMove={handleArmPointerMove}
          onPointerUp={handleArmPointerUp}
          onPointerCancel={() => {
            armDrag.current = null;
            setArmAngle(null);
          }}
          style={{
            pointerEvents: "stroke",
            cursor: armAngle === null ? "grab" : "grabbing"
          }}
        />
      </svg>
    </div>
  );
}

export default memo(VinylPlayer);
