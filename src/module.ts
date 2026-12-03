import { defineGwenModule } from "@gwenjs/kit/module";
import type { AudioOptions } from "./types.js";

export default defineGwenModule<Omit<AudioOptions, "context">>({
  meta: { name: "@gwenjs/audio", configKey: "audio" },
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
  },
});
