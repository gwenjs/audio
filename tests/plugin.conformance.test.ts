import { describePluginConformance } from "@gwenjs/plugin-conformance/vitest";

describePluginConformance({
  packageName: "@gwenjs/audio",
  factories: [{ export: "createAudioPlugin" }],
});
