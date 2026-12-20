import "@fontsource-variable/inter";
import "@fontsource-variable/geist-mono";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { preloadGlassEngine } from "@moerat/liquid-glass/react";
import { parseRoute } from "./site";
import { startTheme } from "./theme";
import "./styles.css";

if (parseRoute(location.pathname).view.kind === "liquid-glass") preloadGlassEngine();
startTheme();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
