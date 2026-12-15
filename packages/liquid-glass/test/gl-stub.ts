import type { GL } from "../src/render/gl";

export interface Call {
  readonly name: string;
  readonly args: readonly unknown[];
}

export interface RecordingGl {
  readonly gl: GL;
  readonly calls: Call[];
  /** Calls to `name` since the log was last cleared. */
  named(name: string): Call[];
  /** The name a uniform location was looked up by. */
  uniformName(location: unknown): string | undefined;
}

/**
 * A WebGL2 context that draws nothing and records every call, so a test can see which passes,
 * uploads and state changes a renderer part makes. Constants are distinct numbers; created
 * objects are distinct empty objects; uniform locations remember their name.
 */
export function recordingGl(overrides: Record<string, (...args: never[]) => unknown> = {}) {
  const calls: Call[] = [];
  const constants = new Map<string, number>();
  const constant = (name: string): number => {
    let value = constants.get(name);
    if (value === undefined) {
      value = 0x1000 + constants.size;
      constants.set(name, value);
    }
    return value;
  };
  const locations = new Map<unknown, string>();
  const object = () => ({});
  const methods: Record<string, (...args: never[]) => unknown> = {
    getParameter: (name: number) => {
      if (name === constant("MAX_TEXTURE_SIZE")) return 4096;
      if (name === constant("MAX_VIEWPORT_DIMS")) return Int32Array.of(4096, 4096);
      return null;
    },
    isContextLost: () => false,
    getProgramParameter: () => true,
    getShaderParameter: () => true,
    getShaderInfoLog: () => "",
    getProgramInfoLog: () => "",
    getSyncParameter: () => constant("SIGNALED"),
    getExtension: () => null,
    createProgram: object,
    createShader: object,
    createBuffer: object,
    createTexture: object,
    createFramebuffer: object,
    createVertexArray: object,
    fenceSync: object,
    getUniformLocation: (_program: never, name: never) => {
      const location = {};
      locations.set(location, name);
      return location;
    },
    ...overrides,
  };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  const gl = new Proxy(
    {},
    {
      get(_, name) {
        if (typeof name !== "string") return undefined;
        if (/^[A-Z0-9_]+$/.test(name)) return constant(name);
        const method = methods[name];
        return (...args: never[]) => {
          calls.push({ name, args });
          return method?.(...args);
        };
      },
    },
  ) as GL;
  const recording: RecordingGl = {
    gl,
    calls,
    named: (name) => calls.filter((call) => call.name === name),
    uniformName: (location) => locations.get(location),
  };
  return recording;
}
