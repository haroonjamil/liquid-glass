/** What the sound controls change. Bass and treble are 0 to 1, with 0.5 leaving them alone. */
export interface Sound {
  readonly volume: number;
  readonly bass: number;
  readonly treble: number;
  readonly slowed: boolean;
  readonly reverb: boolean;
}

export interface Deck {
  play(src: string, from: number): void;
  pause(): void;
  tune(sound: Sound): void;
  /** Seconds into the song. */
  time(): number;
  close(): void;
}

const SLOW = 0.84;
/** The most a slider adds or takes away, dB. */
const REACH = 12;

/** A room to play in: noise that dies away over three seconds. */
function room(context: AudioContext) {
  const length = context.sampleRate * 3;
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let side = 0; side < 2; side++) {
    const samples = buffer.getChannelData(side);
    for (let i = 0; i < length; i++)
      samples[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3.4);
  }
  return buffer;
}

/** Plays one song at a time. Made from a press, as browsers only let sound start from one. */
export function createDeck(
  first: Sound,
  on: { readonly end: () => void; readonly stop: () => void },
): Deck {
  const audio = new Audio();
  const context = new AudioContext();
  // On an iPhone, music plays with the ringer off.
  const session = (navigator as { audioSession?: { type: string } }).audioSession;
  if (session) session.type = "playback";

  const low = new BiquadFilterNode(context, { type: "lowshelf", frequency: 150 });
  const high = new BiquadFilterNode(context, { type: "highshelf", frequency: 4200 });
  const echo = new ConvolverNode(context, { buffer: room(context) });
  const wet = new GainNode(context, { gain: 0 });
  const master = new GainNode(context, { gain: 0 });
  // Boosted bass would clip without it.
  const limit = new DynamicsCompressorNode(context, { threshold: -4, ratio: 12, knee: 4 });
  context.createMediaElementSource(audio).connect(low).connect(high).connect(master);
  high.connect(echo).connect(wet).connect(master);
  master.connect(limit).connect(context.destination);

  let wanted = false;
  const stopped = () => {
    if (!wanted || audio.ended) return;
    wanted = false;
    on.stop();
  };
  audio.addEventListener("ended", on.end);
  // A call, headphones pulled out, a file that won't load.
  audio.addEventListener("pause", stopped);
  audio.addEventListener("error", stopped);

  const tune = (sound: Sound) => {
    const now = context.currentTime;
    const ease = (param: AudioParam, value: number) => param.setTargetAtTime(value, now, 0.04);
    ease(low.gain, (sound.bass - 0.5) * 2 * REACH);
    ease(high.gain, (sound.treble - 0.5) * 2 * REACH);
    ease(wet.gain, sound.reverb ? 0.5 : 0);
    // Loudness, not amplitude, is what a volume slider should move evenly.
    ease(master.gain, sound.volume ** 2);
    audio.preservesPitch = false;
    audio.playbackRate = audio.defaultPlaybackRate = sound.slowed ? SLOW : 1;
  };
  tune(first);

  return {
    play(src, from) {
      wanted = false;
      if (!audio.src.endsWith(src)) audio.src = src;
      if (Math.abs(audio.currentTime - from) > 0.3) audio.currentTime = from;
      wanted = true;
      void context.resume();
      audio.play().catch((error: unknown) => {
        // Another song took over before this one started.
        if (!(error instanceof DOMException && error.name === "AbortError")) stopped();
      });
    },
    pause() {
      wanted = false;
      audio.pause();
    },
    tune,
    time: () => audio.currentTime,
    close() {
      wanted = false;
      audio.pause();
      audio.removeAttribute("src");
      void context.close();
    },
  };
}
