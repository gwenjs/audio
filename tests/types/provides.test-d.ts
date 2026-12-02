import type { GwenPluginProvidedKeys } from "@gwenjs/kit/plugin";
import type { GwenProvides } from "@gwenjs/schema";
import { expectTypeOf, test } from "vitest";
import type { createAudioPlugin } from "../../src/plugin.js";
import type { AudioProvides, AudioService } from "../../src/types.js";

test("audio is the only provided key, declared once by AudioProvides", () => {
  expectTypeOf<keyof AudioProvides>().toEqualTypeOf<
    GwenPluginProvidedKeys<typeof createAudioPlugin>
  >();
  expectTypeOf<GwenPluginProvidedKeys<typeof createAudioPlugin>>().toEqualTypeOf<"audio">();
  expectTypeOf<GwenProvides["audio"]>().toEqualTypeOf<AudioService>();
});
