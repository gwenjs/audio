import { defineGwenModule } from "@gwenjs/kit/module";
import type { AudioOptions } from "./types.js";

export default defineGwenModule<Omit<AudioOptions, "context">>({
  meta: { name: "@gwenjs/audio", configKey: "audio" },
  // A declaration, not a bare name: a bare name would turn the feature on in every build.
  features: [
    {
      name: "audioSpatial",
      flag: "__GWEN_AUDIO_SPATIAL__",
      uses: [
        // An explicit opt-in. A sound in an actor is spatial by default: `setup` turns the feature on
        // from the module default, since a rule cannot depend on the config.
        {
          call: "useSound",
          from: "@gwenjs/audio",
          argument: 1,
          option: "spatial",
          value: true,
          what: "useSound({ spatial: true })",
        },
        {
          call: "useSound",
          from: "@gwenjs/audio",
          argument: 1,
          option: "position",
          what: "useSound({ position })",
        },
      ],
    },
    {
      name: "audioTimeScale",
      flag: "__GWEN_AUDIO_TIMESCALE__",
      uses: [
        {
          call: "useSound",
          from: "@gwenjs/audio",
          argument: 1,
          option: "followTimeScale",
          what: "useSound({ followTimeScale })",
        },
      ],
    },
  ],
  setup(options, kit) {
    kit.addPlugin({
      src: "@gwenjs/audio",
      export: "createAudioPlugin",
      name: "@gwenjs/audio",
      provides: ["audio"],
      requires: { optional: ["assets", "cameraManager", "screenService", "viewportManager"] },
      options,
    });
    kit.addAutoImports([{ name: "useSound", from: "@gwenjs/audio" }]);
    // `features.audioSpatial: false` keeps it off: an opt-in call then fails with its file and line.
    const features = kit.options["features"];
    const forcedOff =
      typeof features === "object" &&
      features !== null &&
      "audioSpatial" in features &&
      features.audioSpatial === false;
    if (options.spatial !== false && !forcedOff) kit.useFeature("audioSpatial");
    // The key set under `audio` in `gwen.config.ts`, on the plugin or on a bus.
    const buses = Object.values(options.buses ?? {});
    if (
      options.followTimeScale !== undefined ||
      buses.some((bus) => bus.followTimeScale !== undefined)
    ) {
      kit.useFeature("audioTimeScale");
    }
  },
});
