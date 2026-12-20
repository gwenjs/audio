import type { AssetRef } from "@gwenjs/schema";

/** Context state seen by games. `unavailable` means no Web Audio (headless). */
export type AudioState = "locked" | "running" | "suspended" | "unavailable";

/** Position of a sound source in world units. */
export interface SoundPosition {
  x: number;
  y: number;
  z: number;
}

/** Structural subset of `AudioParam` the plugin writes. */
export interface AudioParamLike {
  value: number;
}

/** Structural subset of `GainNode` the plugin uses. */
export interface GainNodeLike {
  readonly gain: AudioParamLike;
  connect(destination: unknown): unknown;
  disconnect(): void;
}

/** Structural subset of `AudioBufferSourceNode` the plugin uses. */
export interface BufferSourceLike {
  buffer: AudioBuffer | null;
  loop: boolean;
  onended: ((event: Event) => void) | null;
  /** 0 freezes the playhead, 1 is normal speed. */
  readonly playbackRate: AudioParamLike;
  connect(destination: unknown): unknown;
  disconnect(): void;
  start(when?: number): void;
  stop(when?: number): void;
}

/** Structural subset of `StereoPannerNode` the plugin uses (2D pan). */
export interface StereoPannerLike {
  readonly pan: AudioParamLike;
  connect(destination: unknown): unknown;
  disconnect(): void;
}

/** Structural subset of `PannerNode` the plugin uses (3D). */
export interface PannerLike {
  distanceModel: "linear" | "inverse" | "exponential";
  refDistance: number;
  maxDistance: number;
  rolloffFactor: number;
  readonly positionX: AudioParamLike;
  readonly positionY: AudioParamLike;
  readonly positionZ: AudioParamLike;
  connect(destination: unknown): unknown;
  disconnect(): void;
}

/**
 * Structural subset of `AudioListener` the plugin writes. Browsers without the `AudioParam`
 * form (older Safari) are not supported: the plugin does not fall back to `setPosition`.
 */
export interface ListenerLike {
  readonly positionX: AudioParamLike;
  readonly positionY: AudioParamLike;
  readonly positionZ: AudioParamLike;
  readonly forwardX: AudioParamLike;
  readonly forwardY: AudioParamLike;
  readonly forwardZ: AudioParamLike;
  readonly upX: AudioParamLike;
  readonly upY: AudioParamLike;
  readonly upZ: AudioParamLike;
}

/** Structural subset of `AudioContext` the plugin uses. A fake implements it in tests. */
export interface AudioContextLike {
  readonly state: "running" | "suspended" | "closed" | "interrupted";
  readonly currentTime: number;
  readonly destination: unknown;
  readonly listener: ListenerLike;
  resume(): Promise<void>;
  suspend(): Promise<void>;
  close(): Promise<void>;
  createGain(): GainNodeLike;
  createBufferSource(): BufferSourceLike;
  createStereoPanner(): StereoPannerLike;
  createPanner(): PannerLike;
}

/** Options of {@link createAudioPlugin}. */
export interface AudioOptions {
  masterVolume?: number;
  /**
   * `ignorePause`: the sounds of the bus play while the simulation is held (pause menu, hidden
   * tab). Default `true` for the buses named exactly `music` and `ui`, else `false`.
   * `followTimeScale`: the default of the option of the same name for the sounds of the bus.
   */
  buses?: Record<
    string,
    { volume?: number; muted?: boolean; ignorePause?: boolean; followTimeScale?: boolean }
  >;
  /** Default of `followTimeScale` for every sound. A bus and a sound override it. Default `false`. */
  followTimeScale?: boolean;
  pauseOnHidden?: boolean;
  /**
   * Default of `spatial` for a sound played in an actor. Default `true`. `audio({ spatial: false })` in
   * `gwen.config.ts`: the build leaves the spatial code out (module flag `audioSpatial`), and a call that
   * passes `spatial: true` or `position` fails the build with `VITE:FEATURE_OFF`.
   */
  spatial?: boolean;
  listenerViewport?: string;
  /** Test and host seam. A function: not configurable from `gwen.config.ts`. */
  context?: () => AudioContextLike;
}

/** Service provided under the key `audio`. */
export interface AudioService {
  readonly state: AudioState;
  setVolume(bus: string, value: number): void;
  setMuted(bus: string, muted: boolean): void;
  getVolume(bus: string): number;
}

/** Declaration merged into `GwenProvides` by `augment.ts`. */
export interface AudioProvides {
  audio: AudioService;
}

/** Options of {@link useSound}. */
export interface SoundOptions {
  bus?: string;
  volume?: number;
  loop?: boolean;
  spatial?: boolean;
  position?: () => SoundPosition;
  maxDistance?: number;
  /**
   * `true`: plays while the simulation is held (`engine:pause`). `false`: freezes and resumes at the
   * same position. Default: the bus setting, or `true` when the owner runs on the real clock (a
   * modal overlay scene and what it owns).
   */
  ignorePause?: boolean;
  /**
   * `true`: the playback rate follows `engine.time.timeScale` (slow motion). Default: the bus setting,
   * else the plugin setting, else `false`; `false` when the owner runs on the real clock. Needs the
   * build feature `audioTimeScale`, which a use turns on.
   */
  followTimeScale?: boolean;
}

/** Handle returned by {@link useSound}. */
export interface SoundHandle {
  play(): void;
  stop(): void;
  setVolume(volume: number): void;
  readonly playing: boolean;
}

/** A sound source: a ref served by the `assets` service, or a decoded buffer. */
export type SoundSource = AssetRef<"audio"> | AudioBuffer;
