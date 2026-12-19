import { engineEntryAliases } from "@gwenjs/vite";
import { defineConfig } from "vitest/config";

const shared = {
  environment: "node" as const,
  globals: false,
  include: ["tests/**/*.test.ts"],
  exclude: ["tests/**/*.wasm.test.ts", "tests/**/*.flag-off.test.ts"],
};

/** `*.flag-off.test.ts` runs with the build feature `audioTimeScale` off. */
const flagOff = {
  environment: "node" as const,
  globals: false,
  include: ["tests/**/*.flag-off.test.ts"],
};

export default defineConfig({
  resolve: { alias: engineEntryAliases() },
  test: {
    projects: [
      {
        extends: true,
        define: { __GWEN_DEV__: "true" },
        test: {
          name: "dev",
          ...shared,
          typecheck: {
            enabled: true,
            include: ["tests/types/**/*.test-d.ts"],
            tsconfig: "tsconfig.test.json",
          },
        },
      },
      { extends: true, define: { __GWEN_DEV__: "false" }, test: { name: "prod", ...shared } },
      {
        extends: true,
        define: { __GWEN_DEV__: "true", __GWEN_AUDIO_TIMESCALE__: "false" },
        test: { name: "dev-flag-off", ...flagOff },
      },
      {
        extends: true,
        define: { __GWEN_DEV__: "false", __GWEN_AUDIO_TIMESCALE__: "false" },
        test: { name: "prod-flag-off", ...flagOff },
      },
    ],
  },
});
