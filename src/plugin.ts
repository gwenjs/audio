import { onCleanup, useEngine } from "#gwen/core";
import { definePlugin, optionalService } from "@gwenjs/kit/plugin";
import "./augment.js";
import { validateAudioOptions } from "./options.js";
import { createPolicy } from "./policy.js";
import { bindRuntime, createRuntime } from "./runtime.js";
import { createAudioService } from "./service.js";
import { readPose } from "./spatial.js";
import type { ListenerPose } from "./spatial.js";
import { createTimeScale } from "./time-scale.js";
import type { AudioOptions } from "./types.js";

/** Build feature `simulationHold`: no define means on. */
const SIM_HOLD = typeof __GWEN_SIM_HOLD__ !== "undefined" ? __GWEN_SIM_HOLD__ : true;
/** Module flag of `audioTimeScale`, declared in `module.ts`: no define means on. */
declare const __GWEN_AUDIO_TIMESCALE__: boolean | undefined;
const TIMESCALE = typeof __GWEN_AUDIO_TIMESCALE__ !== "undefined" ? __GWEN_AUDIO_TIMESCALE__ : true;
/** Module flag of `audioSpatial`, declared in `module.ts`: no define means on. */
declare const __GWEN_AUDIO_SPATIAL__: boolean | undefined;
const SPATIAL = typeof __GWEN_AUDIO_SPATIAL__ !== "undefined" ? __GWEN_AUDIO_SPATIAL__ : true;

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
      // Spatial off: the listener pose is never read.
      let read = (into: ListenerPose): ListenerPose => into;
      if (SPATIAL) {
        const cameras = optionalService(host, "cameraManager");
        const screens = optionalService(host, "screenService");
        const viewport = options.listenerViewport ?? DEFAULTS.listenerViewport ?? "main";
        read = (into) => readPose(into, cameras.current, screens.current, viewport);
      }
      const runtime = createRuntime(options, read);
      if (SIM_HOLD) runtime.policy = createPolicy(options, engine);
      if (TIMESCALE) runtime.timeScale = createTimeScale(options, engine);
      const service = createAudioService(host, runtime);
      bindRuntime(service, runtime);
      engine.provide("audio", service);
      if (SPATIAL) engine.hooks.hook("engine:render", () => runtime.render());
      onCleanup(() => runtime.dispose());
    },
  }),
);
