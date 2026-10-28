const SERVER_URL = "http://127.0.0.1:3001";
const API_URL = "https://api.spotify.com/v1";

const ACCESS_KEY = "spotify_access_token";
const REFRESH_KEY = "spotify_refresh_token";
const EXPIRATION_KEY = "spotify_token_expiration";

// shared across every caller so we never refresh twice at once
let refreshing = null;

// set when Spotify rate limits us; requests are skipped until then
let blockedUntil = 0;

export const hasToken = () =>
  Boolean(localStorage.getItem(ACCESS_KEY));

export function saveTokens({
  access_token,
  refresh_token,
  expires_in
}) {
  localStorage.setItem(ACCESS_KEY, access_token);

  // Spotify only sometimes sends a new refresh token
  if (refresh_token) {
    localStorage.setItem(REFRESH_KEY, refresh_token);
  }

  localStorage.setItem(
    EXPIRATION_KEY,
    Date.now() + expires_in * 1000
  );
}

export function logout() {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(EXPIRATION_KEY);
  window.location.href = "/";
}

export async function exchangeCode(code) {
  const res = await fetch(`${SERVER_URL}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code })
  });

  if (!res.ok) throw new Error("Login failed");

  saveTokens(await res.json());
}

function refreshToken() {
  refreshing ??= fetch(`${SERVER_URL}/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      refresh_token: localStorage.getItem(REFRESH_KEY)
    })
  })
    .then((res) => {
      if (!res.ok) throw new Error("Refresh failed");
      return res.json();
    })
    .then(saveTokens)
    .catch((err) => {
      logout();
      throw err;
    })
    .finally(() => {
      refreshing = null;
    });

  return refreshing;
}

async function getToken() {
  const expiration = Number(
    localStorage.getItem(EXPIRATION_KEY)
  );

  // refresh a minute early instead of waiting for a 401
  if (expiration && Date.now() > expiration - 60_000) {
    await refreshToken();
  }

  return localStorage.getItem(ACCESS_KEY);
}

// returns the Response, or null if the request was skipped
export async function spotifyFetch(
  path,
  { method = "GET", body, retry = true } = {}
) {
  if (Date.now() < blockedUntil) return null;

  const token = await getToken();
  if (!token) return null;

  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body && { "Content-Type": "application/json" })
    },
    body: body && JSON.stringify(body)
  });

  if (res.status === 401 && retry) {
    await refreshToken();
    return spotifyFetch(path, { method, body, retry: false });
  }

  if (res.status === 429) {
    const seconds =
      Number(res.headers.get("Retry-After")) || 10;

    blockedUntil = Date.now() + seconds * 1000;
    return null;
  }

  return res;
}

// Spotify sorts images largest first: 640, 300, 64
export const albumArt = (track) => {
  const images = track?.album?.images;
  return images?.[1]?.url ?? images?.[0]?.url;
};
