import { defineConfig } from "@gwenjs/app";
import { expectTypeOf, test } from "vitest";
import audio from "../../src/module.js";

type Call = Parameters<typeof audio>[0];

test("audio options are the argument of the imported module value", () => {
  defineConfig({
    modules: [audio({ spatial: false, buses: { sfx: { followTimeScale: true } } })],
  });
  expectTypeOf<{ followTimeScale: boolean }>().toExtend<Call>();
  // @ts-expect-error `spatiel` is not an audio option.
  defineConfig({ modules: [audio({ spatiel: false })] });
  // @ts-expect-error `spatial` is a boolean.
  defineConfig({ modules: [audio({ spatial: "no" })] });
});

test("a config has no top-level audio section", () => {
  // @ts-expect-error the options reach the config through `audio({ ... })` only.
  defineConfig({ modules: [audio()], audio: { spatial: false } });
});
