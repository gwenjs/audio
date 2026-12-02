import { definePlugin } from "@gwenjs/kit/plugin";
import "./augment.js";
import type { AudioOptions, AudioService } from "./types.js";

const DEFAULTS: AudioOptions = {
  masterVolume: 1,
  buses: {},
  pauseOnHidden: true,
  listenerViewport: "main",
};

function createInertService(): AudioService {
  return { state: "unavailable", setVolume() {}, setMuted() {}, getVolume: () => 1 };
}

/** Audio plugin. Inert: P-87-1 replaces the service. */
export const createAudioPlugin = definePlugin(
  {
    provides: ["audio"],
    options: {
      defaults: DEFAULTS,
      validate: () => [],
    },
  },
  () => ({
    name: "@gwenjs/audio",
    requires: { optional: ["assets", "cameraManager", "viewportManager"] },
    setup(engine) {
      engine.provide("audio", createInertService());
    },
  }),
);
