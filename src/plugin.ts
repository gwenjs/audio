import { onCleanup, useEngine } from "@gwenjs/core";
import { definePlugin } from "@gwenjs/kit/plugin";
import "./augment.js";
import { validateAudioOptions } from "./options.js";
import { createRuntime } from "./runtime.js";
import { createAudioService } from "./service.js";
import type { AudioOptions } from "./types.js";

const DEFAULTS: AudioOptions = {
  masterVolume: 1,
  buses: {},
  pauseOnHidden: true,
  listenerViewport: "main",
};

/** Audio plugin: one Web Audio context per engine and its volume buses. */
export const createAudioPlugin = definePlugin(
  {
    provides: ["audio"],
    options: {
      defaults: DEFAULTS,
      validate: validateAudioOptions,
    },
  },
  (options) => ({
    name: "@gwenjs/audio",
    requires: { optional: ["assets", "cameraManager", "viewportManager"] },
    setup(engine) {
      const host = useEngine("createAudioPlugin");
      const runtime = createRuntime(options);
      engine.provide("audio", createAudioService(host, runtime));
      onCleanup(() => runtime.dispose());
    },
  }),
);
