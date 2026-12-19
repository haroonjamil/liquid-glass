import type { Values } from "./registry";

export function glassTint({ color, strength }: Values) {
  return color ? color + (strength === "strong" ? "b3" : "40") : undefined;
}
