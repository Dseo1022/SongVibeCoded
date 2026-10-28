import { useEffect, useRef, useState } from "react";

import { spotifyFetch } from "./api";

// 50 per page is Spotify's max; 4 pages = up to 200 records per tab
const PAGE_SIZE = 50;
const MAX_PAGES = 4;

const TABS = {
  albums: {
    path: "/me/albums",
    toRecord: ({ album }) => ({
      id: album.id,
      uri: album.uri,
      name: album.name,
      subtitle: album.artists.map((artist) => artist.name).join(", "),
      // 300px is plenty for a sleeve
      image: album.images?.[1]?.url ?? album.images?.[0]?.url
    })
  },
  playlists: {
    path: "/me/playlists",
    toRecord: (playlist) => ({
      id: playlist.id,
      uri: playlist.uri,
      name: playlist.name,
      subtitle: playlist.owner?.display_name ?? "Playlist",
      image: playlist.images?.[0]?.url
    })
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

    const images = track.album?.images ?? track.images;

    return {
      // the same song can be in a playlist twice
      id: `${track.id ?? track.uri}-${position}`,
      uri: track.uri,
      name: track.name,
      subtitle:
        track.artists?.map((artist) => artist.name).join(", ") ??
        track.show?.name ??
        "",
      image: images?.[1]?.url ?? images?.[0]?.url
    };
  }
});

async function fetchRecords({ path, fallbackPath, toRecord }) {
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

// loads a tab (or an opened playlist) the first time it's shown, then keeps it
export default function useCrate(open, tab, playlist) {
  const [loaded, setLoaded] = useState({});
  const loading = useRef({});

  const key = playlist ? `playlist:${playlist.id}` : tab;

  useEffect(() => {
    if (!open || loaded[key] || loading.current[key]) return;

    loading.current[key] = true;

    fetchRecords(playlist ? playlistSource(playlist) : TABS[tab])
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
