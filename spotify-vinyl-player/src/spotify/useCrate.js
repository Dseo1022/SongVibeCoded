import { useEffect, useRef, useState } from "react";

import { spotifyFetch } from "./api";

// 50 per page is Spotify's max; 4 pages = up to 200 records per tab
const PAGE_SIZE = 50;
const MAX_PAGES = 4;

// playlist descriptions come with HTML entities like &#x27;
const decodeHtml = (text) =>
  new DOMParser().parseFromString(text, "text/html").body.textContent;

// a single song as a record; position keeps ids unique when a song repeats
const trackToRecord = (track, position) => {
  const images = track.album?.images ?? track.images;

  return {
    id: `${track.id ?? track.uri}-${position}`,
    uri: track.uri,
    name: track.name,
    subtitle:
      track.artists?.map((artist) => artist.name).join(", ") ??
      track.show?.name ??
      "",
    image: images?.[1]?.url ?? images?.[0]?.url,
    duration: track.duration_ms
  };
};

const TABS = {
  albums: {
    path: "/me/albums",
    toRecord: ({ album }) => ({
      id: album.id,
      uri: album.uri,
      name: album.name,
      subtitle: album.artists.map((artist) => artist.name).join(", "),
      // 300px is plenty for a sleeve
      image: album.images?.[1]?.url ?? album.images?.[0]?.url,
      // what's printed on the back of the sleeve
      back: {
        year: album.release_date?.slice(0, 4),
        label: album.label,
        tracks: (album.tracks?.items ?? []).map((track) => ({
          uri: track.uri,
          name: track.name,
          duration: track.duration_ms
        }))
      }
    })
  },
  playlists: {
    path: "/me/playlists",
    toRecord: (playlist) => ({
      id: playlist.id,
      uri: playlist.uri,
      name: playlist.name,
      subtitle: playlist.owner?.display_name ?? "Playlist",
      image: playlist.images?.[0]?.url,
      back: {
        description: decodeHtml(playlist.description ?? ""),
        total: playlist.items?.total ?? playlist.tracks?.total
      }
    })
  },
  queue: {
    // the queue changes as songs play, so it's fetched fresh each time
    fresh: true,
    load: async () => {
      const res = await spotifyFetch("/me/player/queue");
      if (!res?.ok) {
        const err = new Error(`Queue fetch failed: ${res?.status}`);
        err.status = res?.status;
        throw err;
      }

      // nothing playing
      if (res.status === 204) return [];

      const data = await res.json();
      return (data.queue ?? [])
        .filter((track) => track?.uri)
        .map(trackToRecord);
    }
  }
};

// a playlist's songs, each one its own record
const playlistSource = (playlist) => ({
  path: `/playlists/${playlist.id}/items`,
  // older name for the same endpoint
  fallbackPath: `/playlists/${playlist.id}/tracks`,
  toRecord: (entry, position) => {
    const track = entry.item ?? entry.track;

    // local files and removed songs can't be played from here
    if (!track?.uri || entry.is_local) return null;

    return trackToRecord(track, position);
  }
});

async function fetchRecords({ path, fallbackPath, toRecord, load }) {
  if (load) return load();

  const records = [];
  let next = `${path}?limit=${PAGE_SIZE}`;

  for (let page = 0; page < MAX_PAGES && next; page++) {
    let res = await spotifyFetch(next);

    if (page === 0 && res?.status === 404 && fallbackPath) {
      res = await spotifyFetch(`${fallbackPath}?limit=${PAGE_SIZE}`);
    }

    if (!res?.ok) {
      const err = new Error(`Crate fetch failed: ${res?.status}`);
      err.status = res?.status;
      throw err;
    }

    const data = await res.json();

    // Spotify sometimes sends null entries for removed items
    records.push(
      ...data.items
        .map((item, i) => item && toRecord(item, (data.offset ?? 0) + i))
        .filter(Boolean)
    );

    // `next` is a full URL, spotifyFetch wants the path after /v1
    if (data.next) {
      const url = new URL(data.next);
      next = url.pathname.replace(/^\/v1/, "") + url.search;
    } else {
      next = null;
    }
  }

  return records;
}

// a playlist's songs are shared between the back of its sleeve and the
// opened playlist, so they're only fetched once
const songCache = new Map();

function loadPlaylistSongs(playlist) {
  if (!songCache.has(playlist.id)) {
    songCache.set(
      playlist.id,
      fetchRecords(playlistSource(playlist)).catch((err) => {
        // let a failed load be tried again
        songCache.delete(playlist.id);
        throw err;
      })
    );
  }
  return songCache.get(playlist.id);
}

// a playlist's songs, loaded only once `active` (its sleeve is turned over)
export function usePlaylistSongs(playlist, active) {
  const [result, setResult] = useState({ id: null });

  useEffect(() => {
    if (!active || !playlist || result.id === playlist.id) return;

    let cancelled = false;

    loadPlaylistSongs(playlist)
      .then((songs) => {
        if (!cancelled) setResult({ id: playlist.id, songs });
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) {
          setResult({ id: playlist.id, error: true, forbidden: err.status === 403 });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [active, playlist, result.id]);

  if (result.id !== playlist?.id) return { status: "loading", songs: [] };

  return {
    status: result.error ? "error" : "ready",
    forbidden: Boolean(result.forbidden),
    songs: result.songs ?? []
  };
}

// drops tabs that should be fetched fresh every time the crate opens
const withoutFresh = (loaded) =>
  Object.fromEntries(
    Object.entries(loaded).filter(([key]) => !TABS[key]?.fresh)
  );

// loads a tab (or an opened playlist) the first time it's shown, then keeps it
export default function useCrate(open, tab, playlist) {
  const [loaded, setLoaded] = useState({});
  const loading = useRef({});

  // forget fresh tabs when the crate opens, so they load again
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setLoaded(withoutFresh);
  }

  const key = playlist ? `playlist:${playlist.id}` : tab;

  useEffect(() => {
    if (!open || loaded[key] || loading.current[key]) return;

    loading.current[key] = true;

    (playlist ? loadPlaylistSongs(playlist) : fetchRecords(TABS[tab]))
      .then((records) => setLoaded((prev) => ({ ...prev, [key]: { records } })))
      .catch((err) => {
        console.error(err);
        setLoaded((prev) => ({
          ...prev,
          [key]: { error: true, forbidden: err.status === 403 }
        }));
      })
      .finally(() => {
        loading.current[key] = false;
      });
  }, [open, tab, playlist, key, loaded]);

  // lets an error be retried by opening the crate again
  const retry = () =>
    setLoaded((prev) => ({ ...prev, [key]: undefined }));

  const current = loaded[key];

  return {
    records: current?.records ?? [],
    status: !current ? "loading" : current.error ? "error" : "ready",
    forbidden: Boolean(current?.forbidden),
    retry
  };
}
