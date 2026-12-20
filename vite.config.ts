import { resolve } from "node:path";
import { engineEntryAliases } from "@gwenjs/vite";
import { defineConfig } from "vite";
import dts from "vite-plugin-dts";

const entries = engineEntryAliases();

/**
 * vite-plugin-dts turns an alias into a relative path (`../@gwenjs/core`). The declarations keep
 * the `#gwen/<x>` ids instead, and this rewrites each one to its core module.
 */
function coreSpecifiers(content: string): string {
  return content.replace(/(["'])(#gwen\/[^"']+)\1/g, (whole, quote: string, id: string) => {
    const row = entries.find((entry) => entry.find.test(id));
    return row === undefined ? whole : `${quote}${row.replacement}${quote}`;
  });
}

export default defineConfig({
  plugins: [
    dts({
      include: ["src"],
      outDir: "dist",
      rollupTypes: false,
      entryRoot: "src",
      pathsToAliases: false,
      aliasesExclude: entries.map((entry) => entry.find),
      beforeWriteFile: (filePath, content) => ({ filePath, content: coreSpecifiers(content) }),
    }),
  ],
  resolve: { alias: engineEntryAliases() },
  build: {
    lib: {
      entry: {
        index: resolve(import.meta.dirname, "src/index.ts"),
        module: resolve(import.meta.dirname, "src/module.ts"),
      },
      formats: ["es"],
      fileName: (_format, entryName) => `${entryName}.js`,
    },
    rollupOptions: {
      external: [/^@gwenjs\//],
    },
  },
});
