import { useGlassScene } from "@moerat/liquid-glass/react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { measureMotion, type Reading } from "./measure-motion";

export function FrameMeter({ host, demo }: { host: HTMLElement; demo: string }) {
  const scene = useGlassScene();
  const [results, setResults] = useState<Reading[]>([]);
  useEffect(() => {
    if (!scene) return;
    return measureMotion(scene, demo, (next) => {
      setResults((rows) => [next, ...rows.filter((row) => row.label !== next.label)].slice(0, 6));
    });
  }, [scene, demo]);
  // Keep the output outside the glass capture. Only update after the sample.
  return createPortal(
    <section className="fps-report" aria-label="Animation performance">
      <table>
        <thead>
          <tr>
            <th>300 ms</th>
            <th>Page/s</th>
            <th>Glass/s</th>
            <th>First</th>
            <th>Max gap</th>
          </tr>
        </thead>
        <tbody>
          {!results.length && (
            <tr>
              <td colSpan={5}>
                {scene?.error
                  ? "Glass renderer unavailable"
                  : scene
                    ? "Tap a control or reopen a panel to measure it."
                    : "Waiting for glass…"}
              </td>
            </tr>
          )}
          {results.map((row) => (
            <tr key={row.label}>
              <th scope="row">
                {row.label}
                {row.layer && <small>WAAPI</small>}
              </th>
              <td>{row.page}</td>
              <td>{row.glass}</td>
              <td>{row.first === null ? "—" : row.first + " ms"}</td>
              <td>{row.gap === null ? "—" : row.gap + " ms"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Page counts browser callbacks. Glass counts this control’s redraws in the first 300 ms,
        scaled to one second. First is the wait for glass. Max gap is the longest pause between
        redraws.
      </p>
      <p>
        WAAPI means the browser can move the layer between redraws. Neither count measures display
        FPS.
      </p>
    </section>,
    host,
  );
}
