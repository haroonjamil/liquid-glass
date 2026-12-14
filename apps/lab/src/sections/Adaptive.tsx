import { GlassFpsMeter, GlassTab, GlassTabBar } from "@glass-sdk/liquid-glass/react";
import { useState } from "react";
import { Photo } from "../lib/content";
import { Section, Stage } from "../lib/ui";

const backdrops = [
  [
    "Ember",
    "M12 2c1 6-7 7-7 13a7 7 0 0 0 14 0c0-3-1-5-3-7 0 2-1 3-2 3 1-4 0-7-2-9ZM9 21c-2-4 2-5 3-8 1 3 5 4 3 8",
  ],
  ["Dusk", "M2 17h20M6 17a6 6 0 0 1 12 0M5 21h14M12 4v3M3.5 8.5l2 2M20.5 8.5l-2 2"],
  [
    "Day",
    "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5",
  ],
  ["Night", "M20.8 14.5A9 9 0 0 1 9.5 3.2a9 9 0 1 0 11.3 11.3ZM17 2v6m-3-3h6"],
] as const;

export function AdaptiveStage() {
  const [backdrop, setBackdrop] = useState("Ember");
  return (
    <Stage className={`adaptive-stage ${backdrop.toLowerCase()}`}>
      {(backdrop === "Night" || backdrop === "Day") && <Photo night={backdrop === "Night"} />}
      <GlassFpsMeter />
      <GlassTabBar aria-label="Backdrop" value={backdrop} onValueChange={setBackdrop}>
        {backdrops.map(([name, path]) => (
          <GlassTab
            key={name}
            value={name}
            label={name}
            icon={
              <svg className="glyph" viewBox="0 0 24 24" aria-hidden="true">
                <path d={path} />
              </svg>
            }
          />
        ))}
      </GlassTabBar>
    </Stage>
  );
}

export function Adaptive() {
  return (
    <Section
      id="adaptive"
      title="Adaptive glass"
      note="Switch backgrounds to compare the tab bar and open the frame counter to see when the glass redraws."
    >
      <AdaptiveStage />
    </Section>
  );
}
