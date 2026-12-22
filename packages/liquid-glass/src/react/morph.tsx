import { Children, useRef } from "react";
import { GlassGroup, morphPose, morphScale, type GlassGroupProps } from "./group";
import { glideStyle, useGlassScene, useIsomorphicLayoutEffect, useMergedRef } from "./hooks";
import type { Ahead } from "../scene/ios/forecast";
import { useGlassTransition } from "./transition";

export interface GlassMorphProps extends GlassGroupProps {
  /** Split the first piece into a group, or gather the group back into the first piece. */
  expanded: boolean;
  /** Distance between the expanded pieces in pixels. Default: 16. */
  gap?: number;
  /** Axis along which pieces spread out. Default: "horizontal". */
  orientation?: "horizontal" | "vertical";
}

/** The size of the pieces that split off, `progress` of the way out. */
function pieceScale(progress: number): number {
  const folded = 1 - Math.min(1, Math.max(0, progress));
  return 1 - folded * folded;
}

/** Lay out glass children in a stable footprint. The first is also the collapsed control. */
export function GlassMorph({
  expanded,
  gap = 16,
  orientation = "horizontal",
  spacing = 12,
  style,
  children,
  ref,
  ...props
}: GlassMorphProps) {
  const host = useRef<HTMLDivElement>(null);
  const merged = useMergedRef(host, ref);
  const scene = useGlassScene();
  const offsets = useRef<{ piece: HTMLElement; x: number; y: number }[]>([]);
  const draw = (progress: number, ahead?: Ahead<number>) => {
    const root = host.current;
    if (!root) return;
    morphScale.set(root, pieceScale(progress));
    for (const [i, { piece, x, y }] of offsets.current.entries()) {
      const poseAt = (p: number) => ({
        x: x * (1 - p),
        y: y * (1 - p),
        scale: i === 0 ? 1 : pieceScale(p),
      });
      const styleAt = (p: number) => {
        const pose = poseAt(p);
        const fade = Math.max(0, Math.min(1, (p - 0.25) * 2));
        return {
          transform: `translate(${pose.x}px,${pose.y}px) scale(${pose.scale})`,
          opacity: i === 0 ? "1" : String(fade * fade * (3 - 2 * fade)),
        };
      };
      if (scene?.controllers) morphPose.set(piece, poseAt(progress));
      else morphPose.delete(piece);
      glideStyle(scene, piece, styleAt(progress), ahead?.plan(styleAt));
    }
  };
  const spring = useGlassTransition(expanded, expanded, draw, {
    openResponse: 0.46,
    openDamping: 0.91,
    closeResponse: 0.42,
  });
  useIsomorphicLayoutEffect(() => {
    const root = host.current;
    if (!root) return;
    const pieces = root.querySelectorAll<HTMLElement>(":scope > [data-lg-piece]");
    const layout = () => {
      // Measure the resting layout together; transforms never change these offsets.
      const x = root.clientWidth / 2,
        y = root.clientHeight / 2;
      offsets.current = Array.from(pieces, (piece) => ({
        piece,
        x: x - piece.offsetLeft - piece.offsetWidth / 2,
        y: y - piece.offsetTop - piece.offsetHeight / 2,
      }));
      draw(spring.current.value);
      scene?.requestFrame();
    };
    layout();
    if (typeof ResizeObserver === "undefined") return;
    const resize = new ResizeObserver(layout);
    resize.observe(root);
    for (const item of pieces) resize.observe(item);
    return () => resize.disconnect();
  }, [children, gap, orientation, scene, spring]);
  return (
    <GlassGroup
      {...props}
      ref={merged}
      spacing={spacing}
      data-lg-morph=""
      data-expanded={expanded}
      style={{ gap, flexDirection: orientation === "horizontal" ? "row" : "column", ...style }}
    >
      {Children.toArray(children).map((child, i) => (
        <div
          key={typeof child === "object" && "key" in child ? child.key : i}
          data-lg-piece=""
          inert={!expanded && i > 0}
        >
          {child}
        </div>
      ))}
    </GlassGroup>
  );
}
