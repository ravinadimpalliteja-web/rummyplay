import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import ChatPreview from "./ChatPreview";
import "./styles.css";

const isChatPreview = window.location.pathname.replace(/\/$/, "") === "/chat-preview";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>{isChatPreview ? <ChatPreview /> : <App />}</React.StrictMode>
);
