import type { AudioOptions, AudioProvides } from "./types.js";

declare module "@gwenjs/schema" {
  interface GwenProvides extends AudioProvides {}
  interface GwenModuleOptions {
    audio?: Omit<AudioOptions, "context">;
  }
  /**
   * `followTimeScale`: the module flag `__GWEN_AUDIO_TIMESCALE__`. `audioSpatial`: panning and the
   * listener, `__GWEN_AUDIO_SPATIAL__`. Both declared in `module.ts`.
   */
  interface GwenFeatureRegistry {
    audioTimeScale: boolean;
    audioSpatial: boolean;
  }
}
