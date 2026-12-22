/**
 * Keeps an iOS display at 120 Hz while something moves.
 *
 * ProMotion only runs the display at 120 Hz when the system thinks something is moving. A 1 px
 * mark, 1% of the current colour, runs a CSS animation that has the display refresh at 120 Hz from
 * the second frame after a rest, for as long as it plays.
 *
 * A hidden smooth scroll does not belong here. It is known to raise the rate too, but WebKit gives
 * every smooth scroll 0.3 s, so it has to be sent off again and again. On an iPhone 15 Pro
 * (iOS 27) each time moved the page's paints to the other half of its 60 Hz and held up what the
 * worker presents: a quarter to half of all frames of glass reached the screen a refresh too
 * early or too late. With the mark alone the display ran at the same rate and none did.
 */

import { boostClass, boostMarkClass } from "../styles";

export interface Boost {
  start(): void;
  rest(): void;
  remove(): void;
}

export function createBoost(parent: HTMLElement = document.body): Boost {
  const host = document.createElement("div");
  host.className = boostClass;
  host.setAttribute("aria-hidden", "true");
  host.setAttribute("data-lg-ignore", "");
  parent.append(host);
  const mark = document.createElement("span");
  mark.className = boostMarkClass;

  return {
    start() {
      if (!mark.isConnected) host.append(mark);
    },
    rest() {
      mark.remove();
    },
    remove() {
      host.remove();
    },
  };
}
