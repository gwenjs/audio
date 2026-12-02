import { useEngine } from "@gwenjs/core";
import type { SoundHandle, SoundOptions, SoundSource } from "./types.js";

/** Inert: P-87-2 replaces the rest of the body. It already refuses to run outside an engine. */
export function useSound(_source: SoundSource, _options?: SoundOptions): SoundHandle {
  useEngine("useSound");
  return { play() {}, stop() {}, setVolume() {}, playing: false };
}
