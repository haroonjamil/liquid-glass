import { expect, test } from "vite-plus/test";
import { createTelemetry } from "../src/scene/telemetry";

test("the worker counts only while telemetry is on or a meter listens", () => {
  const telemetry = createTelemetry({ enabled: false });
  const heard: boolean[] = [];
  telemetry.watchWorkerWanted((wanted) => heard.push(wanted));
  expect(telemetry.workerWanted).toBe(false);
  // A meter subscribing turns it on, at once; page reporting stays off.
  const stopMeter = telemetry.subscribeWorker(() => {});
  expect(heard).toEqual([true]);
  expect(telemetry.workerWanted).toBe(true);
  expect(telemetry.enabled).toBe(false);
  // Already wanted: turning reporting on and a second meter change nothing.
  telemetry.setEnabled(true);
  const stopOther = telemetry.subscribeWorker(() => {});
  stopMeter();
  expect(heard).toEqual([true]);
  telemetry.setEnabled(false);
  expect(heard).toEqual([true]);
  // The last reader leaving turns it off.
  stopOther();
  expect(heard).toEqual([true, false]);
  telemetry.setEnabled(true);
  expect(heard).toEqual([true, false, true]);
});

test("telemetry turned on from the start wants the worker's counters", () => {
  expect(createTelemetry({ enabled: true }).workerWanted).toBe(true);
});
