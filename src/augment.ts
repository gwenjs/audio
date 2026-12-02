import type { AudioOptions, AudioProvides } from "./types.js";

declare module "@gwenjs/schema" {
  interface GwenProvides extends AudioProvides {}
  interface GwenModuleOptions {
    audio?: Omit<AudioOptions, "context">;
  }
}
