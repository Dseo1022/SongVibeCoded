import { useCallback, useEffect, useState } from "react";

import { spotifyFetch } from "./api";

// whether the track is in Liked Songs, plus a toggle for it
export default function useLiked(trackId) {
  // which track `liked` belongs to, so an old answer never shows on a new song
  const [state, setState] = useState({ id: null, liked: false });

  useEffect(() => {
    if (!trackId) return;

    let cancelled = false;
    const uri = encodeURIComponent(`spotify:track:${trackId}`);

    spotifyFetch(`/me/library/contains?uris=${uri}`)
      .then((res) => (res?.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data)) {
          setState({ id: trackId, liked: data[0] === true });
        }
      })
      .catch((err) => console.error("Liked check error:", err));

    return () => {
      cancelled = true;
    };
  }, [trackId]);

  const liked = state.id === trackId && state.liked;

  const toggleLike = useCallback(async () => {
    if (!trackId) return;

    const next = !liked;
    setState({ id: trackId, liked: next });

    const uri = encodeURIComponent(`spotify:track:${trackId}`);
    const res = await spotifyFetch(`/me/library?uris=${uri}`, {
      method: next ? "PUT" : "DELETE"
    });

    // put the heart back if Spotify said no
    if (res && !res.ok) {
      setState({ id: trackId, liked: !next });
    }
  }, [trackId, liked]);

  return { liked, toggleLike };
}
