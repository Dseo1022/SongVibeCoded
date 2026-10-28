import { useEffect, useState } from "react";

import { exchangeCode } from "./spotify/api";

const code = new URLSearchParams(
  window.location.search
).get("code");

// Spotify login codes only work once, so make sure StrictMode's
// double-run doesn't send it twice
let loginRequest = null;

export default function Callback() {
  const [error, setError] = useState(
    code ? null : "Spotify didn't send a login code."
  );

  useEffect(() => {
    if (!code) return;

    loginRequest ??= exchangeCode(code);

    loginRequest
      .then(() => {
        window.location.replace("/");
      })
      .catch(() => {
        setError("Couldn't log in to Spotify. Is the server running?");
      });
  }, []);

  return (
    <div
      style={{
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        gap: "20px",
        justifyContent: "center",
        alignItems: "center",
        color: "white",
        fontFamily: "Space Grotesk",
        background:
          "radial-gradient(circle at top, #3b0764 0%, #14001f 45%, #020617 100%)"
      }}
    >
      {error ? (
        <>
          <div>{error}</div>
          <a href="/" style={{ color: "#c084fc" }}>
            Back
          </a>
        </>
      ) : (
        "Logging in..."
      )}
    </div>
  );
}
