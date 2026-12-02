import type { GwenEngine } from "@gwenjs/core";
import { AudioErrorCodes, GwenAudioError } from "./errors.js";
import type { AudioRuntime } from "./runtime.js";
import type { AudioService } from "./types.js";

/** The `audio` service over a runtime. An unknown bus warns on `engine.errors` and never throws. */
export function createAudioService(engine: GwenEngine, runtime: AudioRuntime): AudioService {
  const known = (bus: string, composable: string): boolean => {
    if (runtime.buses.has(bus)) return true;
    const error = new GwenAudioError(AudioErrorCodes.BUS_UNKNOWN, `Bus "${bus}" is not declared.`, {
      composable,
    });
    engine.errors.emit({
      level: "warning",
      code: error.code,
      message: error.message,
      source: "@gwenjs/audio",
      error,
    });
    return false;
  };
  return {
    get state() {
      return runtime.state;
    },
    setVolume(bus, value) {
      if (known(bus, "AudioService.setVolume")) runtime.buses.setVolume(bus, value);
    },
    setMuted(bus, muted) {
      if (known(bus, "AudioService.setMuted")) runtime.buses.setMuted(bus, muted);
    },
    getVolume: (bus) => (known(bus, "AudioService.getVolume") ? runtime.buses.volume(bus) : 1),
  };
}
