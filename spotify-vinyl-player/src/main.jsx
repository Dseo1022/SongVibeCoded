import React from "react";
import ReactDOM from "react-dom/client";

import "./index.css";
import App from "./App";
import Callback from "./Callback";

// only two pages, so no router needed
const isCallback =
  window.location.pathname === "/callback";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {isCallback ? <Callback /> : <App />}
  </React.StrictMode>
);
