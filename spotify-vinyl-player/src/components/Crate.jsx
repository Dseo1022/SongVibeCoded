import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState
} from "react";
import { ChevronLeft, Play, RotateCcw, Search, X } from "lucide-react";

import useAlbumColor from "../spotify/useAlbumColor";
import useCrate, { usePlaylistSongs } from "../spotify/useCrate";
import VinylDisc from "./VinylDisc";
import { accent, accentDark, accentLight } from "../theme";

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

// the crate's 3D depth, and how far forward the front sleeve sits
const PERSPECTIVE = 1200;
const FRONT_Z = 90;
const CRATE_HEIGHT = SLEEVE + PULL_ROOM + 30;

// where the front sleeve lands on screen once perspective enlarges it,
// so the flat back panel can sit exactly on top of it
const FRONT_SCALE = PERSPECTIVE / (PERSPECTIVE - FRONT_Z);
const FRONT_SIZE = SLEEVE * FRONT_SCALE;
const FRONT_CENTER_Y =
  CRATE_HEIGHT / 2 + (PULL_ROOM + SLEEVE / 2 - CRATE_HEIGHT / 2) * FRONT_SCALE;

// the back's text fades in once the sleeve has mostly turned over
const BACK_FADE_DELAY_MS = 400;

const TAB_LABELS = {
  albums: "Albums",
  playlists: "Playlists",
  queue: "Up Next"
};

// where the crate was left, so it opens there next time
const STORAGE_KEY = "crate";

function loadSaved() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {};
  } catch {
    return {};
  }
}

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

const formatDuration = (ms) => {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

// a callback that never changes identity but always runs the latest code,
// so memoized sleeves don't re-render just because the crate did
function useStableCallback(fn) {
  const ref = useRef(fn);
  useLayoutEffect(() => {
    ref.current = fn;
  });
  return useCallback((...args) => ref.current(...args), []);
}

// front sleeve faces you, the rest lean away on each side like a crate
const sleeveTransform = (offset) => {
  if (offset === 0) return `translateX(0) translateZ(${FRONT_Z}px) rotateY(0deg)`;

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

const backButtonStyle = {
  border: "none",
  background: "transparent",
  color: "white",
  fontFamily: "Space Grotesk",
  cursor: "pointer",
  textAlign: "left"
};

const backCardStyle = {
  borderRadius: 6,
  background: `linear-gradient(160deg, ${accentDark(0.55)}, #0b0b10 75%)`,
  border: `1px solid ${accent(0.35)}`,
  boxShadow: "0 10px 30px rgba(0,0,0,0.7)"
};

// keep scrolling and dragging in a list from flipping the crate
const stop = (e) => e.stopPropagation();

// numbered songs on the back of a sleeve; click one to play from there
function TrackList({ tracks, onPlay }) {
  return (
    <ol
      onWheel={stop}
      onPointerDown={stop}
      style={{
        flex: 1,
        minHeight: 0,
        overflowY: "auto",
        listStyle: "none",
        margin: 0,
        padding: 0
      }}
    >
      {tracks.map((track, i) => (
        <li key={`${track.uri}-${i}`}>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onPlay(track.uri);
            }}
            title={`Play ${track.name}`}
            style={{
              ...backButtonStyle,
              width: "100%",
              display: "flex",
              gap: 6,
              padding: "3px 0",
              fontSize: "0.72rem"
            }}
          >
            <span style={{ color: accentLight(0.4), width: 18, flexShrink: 0 }}>
              {i + 1}
            </span>
            <span
              style={{
                flex: 1,
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis"
              }}
            >
              {track.name}
            </span>
            {track.duration != null && (
              <span style={{ color: "rgba(255,255,255,0.45)" }}>
                {formatDuration(track.duration)}
              </span>
            )}
          </button>
        </li>
      ))}
    </ol>
  );
}

const backNoteStyle = {
  flex: 1,
  color: "rgba(255,255,255,0.5)",
  fontSize: "0.72rem"
};

// the back of a sleeve: tracklist for albums; description and songs for
// playlists (the songs load once the sleeve is turned over)
function SleeveBack({ record, active, onPlayTrack, onOpen }) {
  const { back } = record;
  const isPlaylist = !back?.tracks;

  const playlistSongs = usePlaylistSongs(isPlaylist ? record : null, active);

  const play = (trackUri) => onPlayTrack(record.uri, trackUri);

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        ...backCardStyle,
        padding: "14px 14px 10px",
        display: "flex",
        flexDirection: "column",
        gap: 6,
        color: "white",
        fontSize: "0.72rem",
        overflow: "hidden"
      }}
    >
      <div style={{ fontWeight: 600, fontSize: "0.82rem", lineHeight: 1.2 }}>
        {record.name}
      </div>

      {!isPlaylist ? (
        <>
          <div style={{ color: accentLight(0.35) }}>
            {[back.year, back.label].filter(Boolean).join(" · ")}
          </div>
          <TrackList tracks={back.tracks} onPlay={play} />
        </>
      ) : (
        <>
          <div style={{ color: accentLight(0.35) }}>
            {record.subtitle}
            {back?.total != null && ` · ${back.total} songs`}
          </div>

          {back?.description && (
            <div
              onWheel={stop}
              onPointerDown={stop}
              style={{
                flexShrink: 0,
                maxHeight: "4.2em",
                overflowY: "auto",
                lineHeight: 1.4,
                color: "rgba(255,255,255,0.75)"
              }}
            >
              {back.description}
            </div>
          )}

          <div
            style={{
              height: 1,
              flexShrink: 0,
              background: accent(0.25),
              margin: "2px 0"
            }}
          />

          {playlistSongs.status === "ready" && playlistSongs.songs.length > 0 && (
            <TrackList tracks={playlistSongs.songs} onPlay={play} />
          )}
          {playlistSongs.status === "ready" && playlistSongs.songs.length === 0 && (
            <div style={backNoteStyle}>No playable songs.</div>
          )}
          {playlistSongs.status === "loading" && (
            <div style={backNoteStyle}>Loading songs…</div>
          )}
          {playlistSongs.status === "error" && (
            <div style={backNoteStyle}>
              {playlistSongs.forbidden
                ? "Spotify won't share this playlist's songs with this app."
                : "Couldn't load the songs."}
            </div>
          )}

          <button
            onClick={(e) => {
              e.stopPropagation();
              onOpen(record);
            }}
            style={{
              ...pillStyle(true),
              padding: "5px 14px",
              fontSize: "0.75rem",
              alignSelf: "center"
            }}
          >
            Open playlist
          </button>
        </>
      )}
    </div>
  );
}

// bare = just the record, no sleeve (used for single songs)
const Sleeve = memo(function Sleeve({
  record,
  index,
  offset,
  pulling,
  bare,
  flipped,
  onClick
}) {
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
        // will-change freezes how sharply a layer is drawn, so the front sleeve
        // (pulled closer, so slightly enlarged) would blur; it doesn't get it
        willChange: offset === 0 ? "auto" : "transform",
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
        // turns over to show the back of the sleeve
        <div
          style={{
            position: "absolute",
            inset: 0,
            transformStyle: "preserve-3d",
            transform: `perspective(1000px) rotateY(${flipped ? 180 : 0}deg)`,
            transition: "transform 0.6s cubic-bezier(0.3, 0.7, 0.3, 1)"
          }}
        >
          <div
            style={{
              position: "absolute",
              inset: 0,
              backfaceVisibility: "hidden"
            }}
          >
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
          </div>

          {/* plain back for the turn itself; the words go on a flat panel
              over it, since text drawn in 3D comes out blurry */}
          {offset === 0 && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                backfaceVisibility: "hidden",
                transform: "rotateY(180deg)",
                ...backCardStyle
              }}
            />
          )}
        </div>
      )}
    </div>
  );
});

function Crate({ open, onClose, onPick, onSkipAhead, nowPlaying }) {
  const [saved] = useState(loadSaved);

  const [tab, setTab] = useState(
    TAB_LABELS[saved.tab] ? saved.tab : "albums"
  );
  const [selected, setSelected] = useState(saved.selected ?? 0);
  const [pulling, setPulling] = useState(null);
  const [query, setQuery] = useState("");
  // id of the sleeve that's turned over, if any
  const [flipped, setFlipped] = useState(null);

  // the playlist whose songs are showing, and where we were in the playlists
  const [playlist, setPlaylist] = useState(
    saved.tab === "playlists" ? saved.playlist ?? null : null
  );
  const [playlistIndex, setPlaylistIndex] = useState(
    saved.playlistIndex ?? 0
  );

  // the playing album, or the playing song in its playlist, to bring to the
  // front once it's loaded; where the crate was, in case it isn't found
  const [focus, setFocus] = useState(null);

  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);

    const kind = nowPlaying?.contextUri.split(":")[1];
    if (open && (kind === "album" || kind === "playlist")) {
      setFocus({ ...nowPlaying, fallback: { tab, playlist, selected } });
      setTab(kind === "album" ? "albums" : "playlists");
      if (playlist?.uri !== nowPlaying.contextUri) setPlaylist(null);
      setFlipped(null);
    }
  }

  const { records, status, forbidden, retry } = useCrate(open, tab, playlist);

  if (focus && status !== "loading") {
    if (playlist) {
      // inside the playing playlist: find the song
      const i = records.findIndex((record) =>
        focus.trackUris.includes(record.uri)
      );
      setSelected(Math.max(0, i));
      setFocus(null);
    } else {
      const i = records.findIndex((record) => record.uri === focus.contextUri);

      if (i === -1) {
        // not in the saved albums or playlists, so go back to where we were
        setTab(focus.fallback.tab);
        setPlaylist(focus.fallback.playlist);
        setSelected(focus.fallback.selected);
        setFocus(null);
      } else if (tab === "playlists") {
        // open it, then find the song once its songs are in
        setPlaylist(records[i]);
        setPlaylistIndex(i);
      } else {
        setSelected(i);
        setFocus(null);
      }
    }
  }

  const drag = useRef(null);
  // true when the last press was a drag, so it doesn't also count as a click
  const dragged = useRef(false);
  const wheel = useRef(0);
  const pullTimer = useRef(null);
  const searchRef = useRef(null);

  // single songs are bare records, everything else has a sleeve
  const bare = Boolean(playlist) || tab === "queue";

  const search = query.trim().toLowerCase();
  const shown = search
    ? records.filter(
        (record) =>
          record.name.toLowerCase().includes(search) ||
          record.subtitle.toLowerCase().includes(search)
      )
    : records;

  const index = Math.min(selected, Math.max(0, shown.length - 1));
  const current = shown[index];
  const isFlipped = !bare && current !== undefined && flipped === current.id;

  // the flat back panel lives outside the sleeve, so it needs the color too
  const frontColor = useAlbumColor(current?.image, null);

  // where the front record sits in the full, unsearched list
  const savedIndex = current ? records.indexOf(current) : 0;

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          tab,
          playlist,
          // the queue changes, so it always starts at the next song
          selected: tab === "queue" ? 0 : savedIndex,
          playlistIndex
        })
      );
    } catch {
      // storage can be unavailable; the crate just won't be remembered
    }
  }, [tab, playlist, savedIndex, playlistIndex]);

  const flip = (step) =>
    setSelected((i) =>
      Math.min(shown.length - 1, Math.max(0, Math.min(i, shown.length - 1) + step))
    );

  const close = () => {
    searchRef.current?.blur();
    setQuery("");
    setFlipped(null);
    onClose();
  };

  const openPlaylist = (record) => {
    setPlaylistIndex(records.indexOf(record));
    setPlaylist(record);
    setSelected(0);
    setQuery("");
    setFlipped(null);
  };

  const closePlaylist = () => {
    setPlaylist(null);
    setSelected(playlistIndex);
    setQuery("");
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
      else if (tab === "queue") onSkipAhead(records.indexOf(record) + 1);
      else onPick(record.uri);
      close();
    }, PULL_MS);
  };

  const toggleFlip = () => {
    if (!current || bare) return;
    setFlipped(isFlipped ? null : current.id);
  };

  useEffect(() => () => clearTimeout(pullTimer.current), []);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e) => {
      const typing = e.target === searchRef.current;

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
        case "Escape":
          // one step back at a time: search, then the flipped sleeve, then close
          if (typing) {
            setQuery("");
            searchRef.current.blur();
          } else if (isFlipped) {
            setFlipped(null);
          } else {
            close();
          }
          break;
        default:
          // the rest are letters the search box needs
          if (typing) return;

          switch (e.key) {
            case "Backspace":
              if (!playlist) return;
              closePlaylist();
              break;
            case "/":
              searchRef.current.focus();
              break;
            case "f":
            case "F":
              toggleFlip();
              break;
            case "c":
            case "C":
              close();
              break;
            default:
              return;
          }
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
    setQuery("");
    setFlipped(null);
  };

  const playWholePlaylist = () => {
    onPick(playlist.uri);
    close();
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
  // (or to turn it back over if it's showing its back)
  const onSleeveClick = useStableCallback((record, i) => {
    if (dragged.current) return;

    if (i !== index) setSelected(i);
    else if (flipped === record.id) setFlipped(null);
    else pick(record);
  });

  // a song picked from the back of an album sleeve
  const playTrack = (albumUri, trackUri) => {
    onPick(albumUri, trackUri);
    close();
  };

  const emptyMessage = search
    ? `Nothing matches "${query.trim()}".`
    : playlist
      ? "No playable songs in this playlist."
      : {
          albums: "No saved albums yet.",
          playlists: "No playlists yet.",
          queue: "Nothing up next. Play something first."
        }[tab];

  const hints = [
    "← → or drag to flip",
    tab === "playlists" && !playlist ? "click or Enter to open" : "click or Enter to play",
    !bare && "F to turn over",
    "/ to search",
    playlist && "Backspace to go back",
    "Esc to close"
  ].filter(Boolean);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "22px",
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
        onClick={close}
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
        <div
          style={{
            display: "flex",
            gap: "10px",
            flexWrap: "wrap",
            justifyContent: "center",
            padding: "0 16px"
          }}
        >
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

      {/* search */}
      <label
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          width: "min(280px, calc(100% - 32px))",
          padding: "7px 14px",
          borderRadius: "999px",
          border: `1px solid ${accent(query ? 0.6 : 0.25)}`,
          background: "rgba(255,255,255,0.04)",
          color: accentLight(0.3),
          cursor: "text"
        }}
      >
        <Search size={15} style={{ flexShrink: 0 }} />
        <input
          ref={searchRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setSelected(0);
            setFlipped(null);
          }}
          placeholder={`Search ${playlist ? "this playlist" : TAB_LABELS[tab].toLowerCase()}  ( / )`}
          style={{
            flex: 1,
            minWidth: 0,
            border: "none",
            outline: "none",
            background: "transparent",
            color: "white",
            fontFamily: "Space Grotesk",
            fontSize: "0.9rem"
          }}
        />
      </label>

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
          height: CRATE_HEIGHT,
          paddingTop: PULL_ROOM,
          perspective: `${PERSPECTIVE}px`,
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
            shown.map((record, i) =>
              Math.abs(i - index) > VISIBLE_RANGE ? null : (
                <Sleeve
                  key={record.id}
                  record={record}
                  index={i}
                  offset={i - index}
                  pulling={pulling === record.id}
                  bare={bare}
                  flipped={isFlipped && i === index}
                  onClick={onSleeveClick}
                />
              )
            )}
        </div>

        {/* back of the front sleeve: a flat panel laid over the turned
            sleeve, so its text stays sharp */}
        {status === "ready" && current && !bare && (
          <div
            onClick={() => setFlipped(null)}
            style={{
              ...(frontColor && { "--accent": `rgb(${frontColor})` }),
              position: "absolute",
              left: "50%",
              top: FRONT_CENTER_Y,
              width: FRONT_SIZE,
              height: FRONT_SIZE,
              transform: "translate(-50%, -50%)",
              zIndex: 200,
              cursor: "pointer",
              opacity: isFlipped ? 1 : 0,
              pointerEvents: isFlipped ? "auto" : "none",
              transition: `opacity 0.2s ease ${isFlipped ? BACK_FADE_DELAY_MS : 0}ms`
            }}
          >
            <SleeveBack
              record={current}
              active={isFlipped}
              onPlayTrack={playTrack}
              onOpen={openPlaylist}
            />
          </div>
        )}

        {status !== "ready" || shown.length === 0 ? (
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
            {status === "ready" && emptyMessage}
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
      <div
        style={{
          textAlign: "center",
          minHeight: 84,
          padding: "0 16px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 4
        }}
      >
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
                color: accentLight(0.3),
                fontSize: "0.9rem",
                letterSpacing: "1px"
              }}
            >
              {current.subtitle} · {index + 1} / {shown.length}
            </div>
            {!bare && (
              <button
                onClick={toggleFlip}
                title="Turn the sleeve over (F)"
                style={{
                  ...pillStyle(isFlipped),
                  marginTop: 6,
                  padding: "4px 14px",
                  fontSize: "0.78rem"
                }}
              >
                <RotateCcw size={12} style={{ verticalAlign: "-1px" }} />{" "}
                {isFlipped ? "Front" : "Flip"}
              </button>
            )}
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
        {hints.join(" · ")}
      </div>
    </div>
  );
}

export default memo(Crate);
