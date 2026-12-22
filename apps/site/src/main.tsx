import "@fontsource-variable/inter";
import "@fontsource-variable/geist-mono";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { preloadGlassEngine } from "@moerat/liquid-glass/react";
import { keepAnimationsFast } from "./rate";
import { inLibrary, parseRoute } from "./site";
import { startTheme } from "./theme";
import "./styles.css";

if (inLibrary(parseRoute(location.pathname).view)) preloadGlassEngine();
startTheme();
keepAnimationsFast();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
