import { defineConfig } from "vitepress";

export default defineConfig({
  title: "@gwenjs/audio",
  description: "Audio plugin for GWEN",
  base: "/audio/",
  locales: {
    root: { label: "English", lang: "en" },
    fr: { label: "Francais", lang: "fr", link: "/fr/" },
  },
});
