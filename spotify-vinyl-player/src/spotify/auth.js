const clientId = "5f2a3367960d429f9cf31f7fd575fa60";

const redirectUri = "http://127.0.0.1:5173/callback";

const authEndpoint = "https://accounts.spotify.com/authorize";

const scopes = [
  "streaming",
  "user-read-email",
  "user-read-private",
  "user-modify-playback-state",
  "user-read-playback-state",
  "user-library-read",
  "user-library-modify",
  "playlist-read-private",
  "playlist-read-collaborative"
];

export const loginUrl =
  `${authEndpoint}?client_id=${clientId}` +
  `&response_type=code` +
  `&redirect_uri=${encodeURIComponent(redirectUri)}` +
  `&scope=${encodeURIComponent(scopes.join(" "))}`;