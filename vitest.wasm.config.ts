import { engineEntryAliases } from "@gwenjs/vite";
import { defineConfig } from "vitest/config";

const shared = { environment: "node" as const, globals: false };

/** `*.spatial-off.wasm.test.ts` runs with the module flag `audioSpatial` off. */
export default defineConfig({
  resolve: { alias: engineEntryAliases() },
  define: { __GWEN_DEV__: "true" },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "wasm",
          ...shared,
          include: ["tests/**/*.wasm.test.ts"],
          exclude: ["tests/**/*.spatial-off.wasm.test.ts"],
        },
      },
      {
        extends: true,
        define: { __GWEN_AUDIO_SPATIAL__: "false" },
        test: {
          name: "wasm-spatial-off",
          ...shared,
          include: ["tests/**/*.spatial-off.wasm.test.ts"],
        },
      },
    ],
  },
});
