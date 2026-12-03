import { onCleanup, useEngine } from "@gwenjs/core";
import { definePlugin, optionalService } from "@gwenjs/kit/plugin";
import "./augment.js";
import { validateAudioOptions } from "./options.js";
import { bindRuntime, createRuntime } from "./runtime.js";
import { createAudioService } from "./service.js";
import { readPose } from "./spatial.js";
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
    requires: { optional: ["assets", "cameraManager", "screenService", "viewportManager"] },
    setup(engine) {
      const host = useEngine("createAudioPlugin");
      const cameras = optionalService(host, "cameraManager");
      const screens = optionalService(host, "screenService");
      const viewport = options.listenerViewport ?? DEFAULTS.listenerViewport ?? "main";
      const runtime = createRuntime(options, (into) =>
        readPose(into, cameras.current, screens.current, viewport),
      );
      const service = createAudioService(host, runtime);
      bindRuntime(service, runtime);
      engine.provide("audio", service);
      const render = (): void => runtime.render();
      engine.hooks.hook("engine:render", render);
      onCleanup(() => runtime.dispose());
    },
  }),
);
