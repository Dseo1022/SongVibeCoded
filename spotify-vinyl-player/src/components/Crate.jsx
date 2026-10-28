import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState
} from "react";
import { ChevronLeft, Play, X } from "lucide-react";

import useAlbumColor from "../spotify/useAlbumColor";
import useCrate from "../spotify/useCrate";
import VinylDisc from "./VinylDisc";
import { accent, accentLight } from "../theme";

const SLEEVE = 220;

// gap between a sleeve's edge and the record tucked inside it
const RECORD_INSET = 10;

// sleeves further than this from the front aren't drawn
const VISIBLE_RANGE = 7;

// drag this far, or scroll this much, to flip one record
const DRAG_STEP_PX = 60;
const WHEEL_STEP = 40;

// how long the record slides out of its sleeve before it plays
const PULL_MS = 650;

// room above the sleeves so the pulled-out record isn't cut off
const PULL_ROOM = 150;

const TAB_LABELS = {
  albums: "Albums",
  playlists: "Playlists"
};

const pillStyle = (active) => ({
  padding: "8px 20px",
  borderRadius: "999px",
  border: `1px solid ${accent(active ? 0.8 : 0.3)}`,
  background: active ? accent(0.2) : "transparent",
  color: active ? "white" : accentLight(0.3),
  fontFamily: "Space Grotesk",
  fontSize: "0.9rem",
  letterSpacing: "1px",
  cursor: "pointer",
  whiteSpace: "nowrap",
  flexShrink: 0
});

// front sleeve faces you, the rest lean away on each side like a crate
const sleeveTransform = (offset) => {
  if (offset === 0) return "translateX(0) translateZ(90px) rotateY(0deg)";

  const side = Math.sign(offset);
  const x = side * (150 + (Math.abs(offset) - 1) * 52);

  return `translateX(${x}px) translateZ(0) rotateY(${-side * 62}deg)`;
};

// darkens the records that aren't in front; fading opacity is much cheaper
// than animating a filter on every flip
const Shade = ({ offset, round }) => (
  <div
    style={{
      position: "absolute",
      inset: 0,
      borderRadius: round ? "50%" : 6,
      background: "black",
      opacity: offset === 0 ? 0 : 0.4,
      transition: "opacity 0.4s",
      pointerEvents: "none",
      zIndex: 2
    }}
  />
);

// bare = just the record, no sleeve (used for a playlist's songs)
const Sleeve = memo(function Sleeve({ record, index, offset, pulling, bare, onClick }) {
  // each record glows in its own cover's color; until that's worked out it
  // uses the page's color, then fades over
  const color = useAlbumColor(record.image, null);

  return (
    <div
      onClick={() => onClick(record, index)}
      style={{
        ...(color && { "--accent": `rgb(${color})` }),
        position: "absolute",
        left: "50%",
        top: 0,
        width: SLEEVE,
        height: SLEEVE,
        marginLeft: -SLEEVE / 2,
        transform: sleeveTransform(offset),
        transition: "transform 0.4s cubic-bezier(0.25, 0.8, 0.3, 1), opacity 0.4s, --accent 0.6s ease",
        willChange: "transform",
        zIndex: 100 - Math.abs(offset),
        opacity: Math.abs(offset) > VISIBLE_RANGE - 1 ? 0 : 1,
        cursor: "pointer"
      }}
    >
      {/* the record inside, slides up out of the sleeve when picked */}
      <div
        style={{
          position: "absolute",
          inset: bare ? 0 : RECORD_INSET,
          borderRadius: "50%",
          transform: pulling ? "translateY(-62%)" : "translateY(0)",
          transition: `transform ${PULL_MS}ms cubic-bezier(0.3, 0.7, 0.3, 1)`,
          willChange: "transform"
        }}
      >
        <VinylDisc
          albumArt={record.image}
          size={bare ? SLEEVE : SLEEVE - RECORD_INSET * 2}
        />
        {bare && <Shade offset={offset} round />}
      </div>

      {!bare && (
        <>
          {/* front sleeve's glow, faded in rather than animating box-shadow */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: 6,
              boxShadow: `0 20px 50px rgba(0,0,0,0.5), 0 0 40px ${accent(0.35)}`,
              opacity: offset === 0 ? 1 : 0,
              transition: "opacity 0.4s"
            }}
          />

          {/* sleeve */}
          <div
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: 6,
              backgroundImage: record.image
                ? `url(${record.image})`
                : `linear-gradient(135deg, ${accentLight(0.3)}, ${accent()})`,
              backgroundSize: "cover",
              backgroundPosition: "center",
              boxShadow: "0 10px 30px rgba(0,0,0,0.7)"
            }}
          />
          <Shade offset={offset} />
        </>
      )}
    </div>
  );
});

function Crate({ open, onClose, onPick }) {
  const [tab, setTab] = useState("albums");
  const [selected, setSelected] = useState(0);
  const [pulling, setPulling] = useState(null);

  // the playlist whose songs are showing, and where we were in the playlists
  const [playlist, setPlaylist] = useState(null);
  const playlistIndex = useRef(0);

  const { records, status, forbidden, retry } = useCrate(open, tab, playlist);

  const drag = useRef(null);
  // true when the last press was a drag, so it doesn't also count as a click
  const dragged = useRef(false);
  const wheel = useRef(0);
  const pullTimer = useRef(null);

  const index = Math.min(selected, Math.max(0, records.length - 1));
  const current = records[index];

  const flip = (step) =>
    setSelected((i) =>
      Math.min(records.length - 1, Math.max(0, Math.min(i, records.length - 1) + step))
    );

  const openPlaylist = (record) => {
    playlistIndex.current = index;
    setPlaylist(record);
    setSelected(0);
  };

  const closePlaylist = () => {
    setPlaylist(null);
    setSelected(playlistIndex.current);
  };

  // playlists open to show their songs; anything else slides out, plays,
  // and the crate closes
  const pick = (record) => {
    if (pulling) return;

    if (tab === "playlists" && !playlist) {
      openPlaylist(record);
      return;
    }

    setPulling(record.id);
    pullTimer.current = setTimeout(() => {
      setPulling(null);
      if (playlist) onPick(playlist.uri, record.uri);
      else onPick(record.uri);
      onClose();
    }, PULL_MS);
  };

  useEffect(() => () => clearTimeout(pullTimer.current), []);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e) => {
      switch (e.key) {
        case "ArrowRight":
          flip(1);
          break;
        case "ArrowLeft":
          flip(-1);
          break;
        case "Enter":
          if (current) pick(current);
          break;
        case "Backspace":
          if (!playlist) return;
          closePlaylist();
          break;
        case "Escape":
        case "c":
        case "C":
          onClose();
          break;
        default:
          return;
      }
      e.preventDefault();
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const switchTab = (next) => {
    setTab(next);
    setPlaylist(null);
    setSelected(0);
  };

  const playWholePlaylist = () => {
    onPick(playlist.uri);
    onClose();
  };

  const handlePointerDown = (e) => {
    drag.current = { x: e.clientX };
    dragged.current = false;
  };

  const handlePointerMove = (e) => {
    if (!drag.current) return;

    const dx = e.clientX - drag.current.x;
    if (Math.abs(dx) < DRAG_STEP_PX) return;

    // only capture once it's a real drag, capturing earlier would swallow sleeve clicks
    if (!dragged.current) {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragged.current = true;
    }

    // drag left = move forward through the crate
    flip(dx < 0 ? 1 : -1);
    drag.current = { x: e.clientX };
  };

  const handlePointerUp = () => {
    drag.current = null;
  };

  const handleWheel = (e) => {
    wheel.current += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;

    if (Math.abs(wheel.current) >= WHEEL_STEP) {
      flip(wheel.current > 0 ? 1 : -1);
      wheel.current = 0;
    }
  };

  // click a side sleeve to bring it forward, click the front one to play it
  const handleSleeveClick = (record, i) => {
    if (dragged.current) return;

    if (i === index) pick(record);
    else setSelected(i);
  };

  // stable wrapper so memoized sleeves don't all re-render on every render
  const sleeveClick = useRef(handleSleeveClick);
  useLayoutEffect(() => {
    sleeveClick.current = handleSleeveClick;
  });
  const onSleeveClick = useCallback(
    (record, i) => sleeveClick.current(record, i),
    []
  );

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "28px",
        // a solid backdrop instead of backdrop-filter blur, which had to
        // re-blur the spinning record and stars behind it every frame
        background: "rgba(4,0,10,0.92)",
        opacity: open ? 1 : 0,
        // hidden once faded out so the closed crate costs nothing to draw
        visibility: open ? "visible" : "hidden",
        pointerEvents: open ? "auto" : "none",
        transition: `opacity 0.3s ease, visibility 0s linear ${open ? "0s" : "0.3s"}`,
        fontFamily: "Space Grotesk",
        color: "white"
      }}
    >
      <button
        onClick={onClose}
        title="Close crate (Esc)"
        style={{
          position: "absolute",
          top: 24,
          right: 24,
          border: "none",
          background: "transparent",
          color: accent(),
          cursor: "pointer",
          display: "flex",
          padding: 0
        }}
      >
        <X size={28} />
      </button>

      {/* tabs, or the open playlist's header */}
      {playlist ? (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "14px",
            maxWidth: "100%",
            padding: "0 16px",
            boxSizing: "border-box"
          }}
        >
          <button
            onClick={closePlaylist}
            title="Back to playlists (Backspace)"
            style={pillStyle(false)}
          >
            <ChevronLeft size={16} style={{ verticalAlign: "-3px" }} /> Playlists
          </button>
          <div
            style={{
              fontSize: "1rem",
              fontWeight: 600,
              letterSpacing: "1px",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
              minWidth: 0
            }}
          >
            {playlist.name}
          </div>
          <button
            onClick={playWholePlaylist}
            title="Play the whole playlist"
            style={pillStyle(true)}
          >
            <Play size={14} style={{ verticalAlign: "-2px" }} /> Play all
          </button>
        </div>
      ) : (
      <div style={{ display: "flex", gap: "10px" }}>
        {Object.entries(TAB_LABELS).map(([key, label]) => (
          <button
            key={key}
            onClick={() => switchTab(key)}
            style={pillStyle(tab === key)}
          >
            {label}
          </button>
        ))}
      </div>
      )}

      {/* the crate */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        style={{
          position: "relative",
          width: "100%",
          height: SLEEVE + PULL_ROOM + 30,
          paddingTop: PULL_ROOM,
          perspective: "1200px",
          touchAction: "none",
          userSelect: "none",
          overflow: "hidden"
        }}
      >
        <div
          style={{
            position: "relative",
            height: SLEEVE,
            transformStyle: "preserve-3d"
          }}
        >
          {status === "ready" &&
            records.map((record, i) =>
              Math.abs(i - index) > VISIBLE_RANGE ? null : (
                <Sleeve
                  key={record.id}
                  record={record}
                  offset={i - index}
                  pulling={pulling === record.id}
                  bare={Boolean(playlist)}
                  index={i}
                  onClick={onSleeveClick}
                />
              )
            )}
        </div>

        {status !== "ready" || records.length === 0 ? (
          <div
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: "12px",
              color: accentLight(0.3),
              textAlign: "center",
              padding: "0 16px"
            }}
          >
            {status === "loading" && "Digging through your crate…"}
            {status === "ready" &&
              (playlist
                ? "No playable songs in this playlist."
                : tab === "albums"
                  ? "No saved albums yet."
                  : "No playlists yet.")}
            {status === "error" && (
              <>
                <span>
                  {playlist
                    ? forbidden
                      ? "Spotify won't share the songs in this playlist with this app. You can still play the whole thing."
                      : "Couldn't load this playlist's songs."
                    : `Couldn't load your ${TAB_LABELS[tab].toLowerCase()}. If you haven't since this was added, log out and back in.`}
                </span>
                <button
                  onClick={retry}
                  style={{
                    padding: "6px 16px",
                    borderRadius: "999px",
                    border: `1px solid ${accent(0.5)}`,
                    background: "transparent",
                    color: "white",
                    cursor: "pointer",
                    fontFamily: "Space Grotesk"
                  }}
                >
                  Try again
                </button>
              </>
            )}
          </div>
        ) : null}
      </div>

      {/* front record's name */}
      <div style={{ textAlign: "center", minHeight: 52, padding: "0 16px" }}>
        {status === "ready" && current && (
          <>
            <div
              style={{
                fontSize: "1.2rem",
                fontWeight: 600,
                letterSpacing: "1px"
              }}
            >
              {current.name}
            </div>
            <div
              style={{
                marginTop: 4,
                color: accentLight(0.3),
                fontSize: "0.9rem",
                letterSpacing: "1px"
              }}
            >
              {current.subtitle} · {index + 1} / {records.length}
            </div>
          </>
        )}
      </div>

      <div
        style={{
          color: "rgba(255,255,255,0.35)",
          fontSize: "0.75rem",
          letterSpacing: "1px",
          textAlign: "center",
          padding: "0 16px"
        }}
      >
        ← → or drag to flip ·{" "}
        {tab === "playlists" && !playlist
          ? "click or Enter to open"
          : "click or Enter to play"}
        {playlist && " · Backspace to go back"} · Esc to close
      </div>
    </div>
  );
}

export default memo(Crate);
