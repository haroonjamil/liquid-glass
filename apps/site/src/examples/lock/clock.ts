/**
 * The lock screen's clock, drawn as strokes of one weight. Stretching it moves the ends of its
 * straight parts apart and leaves the curves and the weight alone, as the iOS clock does; a font
 * scaled to the same height would smear its horizontals.
 */

/** The centre lines of a digit `w` wide and `h` tall. `trim` shortens its open ends, for an inline. */
function digit(value: string, w: number, h: number, weight: number, trim: number): string {
  const cap = weight / 2 - trim;
  const r = w / 2;
  const mid = h * 0.475;
  /** Where an open curl ends, below the top or above the bottom. */
  const curl = Math.min(h * 0.27, r + 34) - trim;
  const n = (...values: number[]) => values.map((v) => Math.round(v * 100) / 100).join(" ");
  const arc = (x: number, y: number, sweep: 0 | 1, ry = r) =>
    `A${n(r, ry)} 0 0 ${sweep} ${n(x, y)}`;
  // A short clock has no room for two round bowls, so they flatten.
  const bowl = Math.min(r, mid / 2);
  const foot = Math.min(r, (h - mid) / 2);
  switch (value) {
    case "1":
      return `M${n(w * 0.47, -cap)}V${n(h + cap)}M${n(trim, 21 - trim)}L${n(w * 0.47 + 6, -20)}`;
    case "2": {
      const bend = h * 0.44;
      const x = w * 0.72;
      const y = bend + (h - bend) * 0.28;
      return `M${n(0, curl)}V${n(bowl)}${arc(w, bowl, 1, bowl)}V${n(bend - h * 0.1)}Q${n(w, bend)} ${n(x, y)}L${n(0, h)}H${n(w + cap)}`;
    }
    case "3":
      return (
        `M${n(0, curl)}V${n(bowl)}${arc(w, bowl, 1, bowl)}V${n(mid - bowl)}${arc(r, mid, 1, bowl)}H${n(w * 0.32 + trim)}` +
        `M${n(r, mid)}${arc(w, mid + foot, 1, foot)}V${n(h - foot)}${arc(0, h - foot, 1, foot)}V${n(h - curl)}`
      );
    case "4":
      return `M${n(w * 0.74, -cap)}V${n(h + cap)}M${n(w * 0.74 - 4, -14)}L${n(0, h * 0.7)}H${n(w * 1.02 + cap)}`;
    case "5":
      return (
        `M${n(w * 0.92 + cap, 0)}H${n(w * 0.06)}V${n(mid + foot * 0.7)}` +
        `M${n(w * 0.06, mid + foot * 0.62)}Q${n(w * 0.16, mid)} ${n(r, mid)}${arc(w, mid + foot, 1, foot)}V${n(h - foot)}${arc(0, h - foot, 1, foot)}V${n(h - curl)}`
      );
    case "6":
      return `M${n(w, curl)}V${n(bowl)}${arc(0, bowl, 0, bowl)}V${n(h - foot)}${arc(w, h - foot, 0, foot)}V${n(mid + foot)}${arc(0, mid + foot, 0, foot)}`;
    case "7":
      return `M${n(-cap, 0)}H${n(w)}L${n(w * 0.26, h + 20)}`;
    case "8":
      return (
        `M${n(w * 0.03, bowl)}A${n(r * 0.94, bowl)} 0 0 1 ${n(w * 0.97, bowl)}V${n(mid - bowl)}A${n(r * 0.94, bowl)} 0 0 1 ${n(w * 0.03, mid - bowl)}Z` +
        `M${n(0, mid + foot)}${arc(w, mid + foot, 1, foot)}V${n(h - foot)}${arc(0, h - foot, 1, foot)}Z`
      );
    case "9":
      return `M${n(0, h - curl)}V${n(h - foot)}${arc(w, h - foot, 0, foot)}V${n(bowl)}${arc(0, bowl, 0, bowl)}V${n(mid - bowl)}${arc(w, mid - bowl, 0, bowl)}`;
    default:
      return `M${n(0, bowl)}${arc(w, bowl, 1, bowl)}V${n(h - bowl)}${arc(0, h - bowl, 1, bowl)}Z`;
  }
}

export interface ClockFace {
  /** Strokes at the clock's weight, and the same ones trimmed for its inline. */
  readonly outer: string;
  readonly inner: string;
  readonly dots: readonly { readonly x: number; readonly y: number; readonly r: number }[];
  readonly left: number;
  readonly width: number;
}

const RIM = 1.2;
export const CLOCK = { min: 98, max: 300, rim: RIM } as const;

/** Lay `time` out centred on `centre`, its top at `top`. */
export function clockFace(
  time: string,
  centre: number,
  top: number,
  height: number,
  weight: number,
  room: number,
): ClockFace {
  const thin = [...time].filter((c) => c === "1").length;
  const wide = time.length - 1 - thin;
  const gap = 9;
  const dot = weight * 0.57;
  /** Everything between the digits' centre lines and the clock's outer width. */
  const fixed = weight * (time.length - 1) + gap * (time.length - 3) + 2 * dot + 2 * 13;
  const w = Math.min(58, (room - fixed) / (wide + thin * 0.47));
  const total = fixed + w * (wide + thin * 0.47);
  const h = height - weight;
  let x = centre - total / 2;
  let outer = "";
  let inner = "";
  const dots: { x: number; y: number; r: number }[] = [];
  const place = (path: string, dx: number) => shift(path, dx, top + weight / 2);
  [...time].forEach((c, i) => {
    if (c === ":") {
      x += 13 - gap;
      for (const at of [0.29, 0.71]) dots.push({ x: x + dot, y: top + height * at, r: dot });
      x += 2 * dot + 13;
      return;
    }
    outer += place(digit(c, w, h, weight, 0), x + weight / 2);
    inner += place(digit(c, w, h, weight, RIM), x + weight / 2);
    x += (c === "1" ? w * 0.47 : w) + weight + (i === time.length - 1 ? 0 : gap);
  });
  return { outer, inner, dots, left: centre - total / 2, width: total };
}

/** Move an absolute path made of M, L, H, V, Q, A and Z. */
function shift(path: string, dx: number, dy: number): string {
  return path.replace(/([MLHVQAZ])([^MLHVQAZ]*)/g, (_, command: string, rest: string) => {
    const v = rest.trim() ? rest.trim().split(/\s+/).map(Number) : [];
    if (command === "H") return `H${v[0]! + dx}`;
    if (command === "V") return `V${v[0]! + dy}`;
    if (command === "A") return `A${v.slice(0, 5).join(" ")} ${v[5]! + dx} ${v[6]! + dy}`;
    return command + v.map((value, i) => value + (i % 2 ? dy : dx)).join(" ");
  });
}
