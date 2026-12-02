import { onCleanup, useEngine } from "@gwenjs/core";
import { definePlugin } from "@gwenjs/kit/plugin";
import "./augment.js";
import { validateAudioOptions } from "./options.js";
import { bindRuntime, createRuntime } from "./runtime.js";
import { createAudioService } from "./service.js";
import type { AudioOptions } from "./types.js";

const DEFAULTS: AudioOptions = {
  masterVolume: 1,
  buses: {},
  pauseOnHidden: true,
  listenerViewport: "main",
};

/** Audio plugin: buses, autoplay unlock and tab visibility over one Web Audio context per engine. */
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
      const service = createAudioService(host, runtime);
      bindRuntime(service, runtime);
      engine.provide("audio", service);
      onCleanup(() => runtime.dispose());
    },
  }),
);
