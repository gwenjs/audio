import type { AudioContextLike } from "../../src/index.js";

// The DOM `AudioContext` must stay assignable to the structural subset the plugin uses.
export function assignable(context: AudioContext): AudioContextLike {
  return context;
}
