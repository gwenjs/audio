import { defineGwenModule } from "@gwenjs/kit/module";
import type { AudioOptions } from "./types.js";

export type { AudioOptions } from "./types.js";

export default defineGwenModule<Omit<AudioOptions, "context">>({
  meta: { name: "@gwenjs/audio", configKey: "audio" },
  features(options) {
    // An explicit opt-in: a call that asks for a spatial sound.
    const optIns = [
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
    ] as const;
    // Under the default `spatial`, a sound in an actor is spatial with no option written: binding
    // `useSound` turns the feature on. `spatial: false` fixes it off, and an opt-in call fails the build.
    const spatial =
      options.spatial === false
        ? { off: true as const, uses: optIns }
        : { uses: [{ import: "useSound", from: "@gwenjs/audio", what: "useSound" }, ...optIns] };
    return [
      { name: "audioSpatial", flag: "__GWEN_AUDIO_SPATIAL__", ...spatial },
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
    ];
  },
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
    // The key set in `audio({ ... })` of `gwen.config.ts`, on the plugin or on a bus.
    const buses = Object.values(options.buses ?? {});
    if (
      options.followTimeScale !== undefined ||
      buses.some((bus) => bus.followTimeScale !== undefined)
    ) {
      kit.useFeature("audioTimeScale");
    }
  },
});
