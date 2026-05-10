import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Routes, Route } from "react-router-dom";

import "./index.css";
import App from "./App";

function Callback() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");

  if (code) {
    fetch("http://127.0.0.1:3001/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ code })
    })
      .then((res) => res.json())
      .then((data) => {
        localStorage.setItem(
          "spotify_access_token",
          data.access_token
        );

        localStorage.setItem(
          "spotify_refresh_token",
          data.refresh_token
        );

        localStorage.setItem(
          "spotify_token_expiration",
          Date.now() + data.expires_in * 1000
        );

        window.location.href = "/";
      });
  }

  return (
    <div
      style={{
        height: "100vh",
        background:
          "radial-gradient(circle at top, #3b0764 0%, #14001f 45%, #020617 100%)"
      }}
    />
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/callback" element={<Callback />} />
      </Routes>
    </BrowserRouter>
  </React.StrictMode>
);