import { engineEntryAliases } from "@gwenjs/vite";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: engineEntryAliases() },
  define: { __GWEN_DEV__: "true" },
  test: { environment: "node", globals: false, include: ["tests/**/*.wasm.test.ts"] },
});
