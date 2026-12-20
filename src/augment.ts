import type { AudioProvides } from "./types.js";

declare module "@gwenjs/schema" {
  interface GwenProvides extends AudioProvides {}
  /**
   * `followTimeScale`: the module flag `__GWEN_AUDIO_TIMESCALE__`. `audioSpatial`: panning and the
   * listener, `__GWEN_AUDIO_SPATIAL__`. Both declared in `module.ts`.
   */
  interface GwenFeatureRegistry {
    audioTimeScale: boolean;
    audioSpatial: boolean;
  }
}
