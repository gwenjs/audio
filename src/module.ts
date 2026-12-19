import { defineGwenModule } from "@gwenjs/kit/module";
import type { AudioOptions } from "./types.js";

export default defineGwenModule<Omit<AudioOptions, "context">>({
  meta: { name: "@gwenjs/audio", configKey: "audio" },
  // A declaration, not a bare name: a bare name would turn the feature on in every build.
  features: [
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
