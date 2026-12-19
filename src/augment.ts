import type { AudioOptions, AudioProvides } from "./types.js";

declare module "@gwenjs/schema" {
  interface GwenProvides extends AudioProvides {}
  interface GwenModuleOptions {
    audio?: Omit<AudioOptions, "context">;
  }
  /** `followTimeScale`: the module flag `__GWEN_AUDIO_TIMESCALE__`, declared in `module.ts`. */
  interface GwenFeatureRegistry {
    audioTimeScale: boolean;
  }
}
