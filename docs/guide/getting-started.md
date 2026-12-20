# Getting started

```sh
gwen add @gwenjs/audio
```

The command installs `@gwenjs/audio` and lists it in `modules` of `gwen.config.ts`. The options of the module are the argument of `audio(...)`, imported from `@gwenjs/audio/module`:

```ts
// gwen.config.ts
import { defineConfig } from "@gwenjs/app";
import audio from "@gwenjs/audio/module";

export default defineConfig({
  modules: [audio({ masterVolume: 0.8, buses: { sfx: { volume: 1 }, music: { volume: 0.5 } } })],
});
```

Without a module, install the plugin by hand and declare your buses.

```ts
import { createAudioPlugin } from "@gwenjs/audio";

await engine.use(
  createAudioPlugin({ masterVolume: 0.8, buses: { sfx: { volume: 1 }, music: { volume: 0.5 } } }),
);
```

Call `useSound` in an actor. The sound pans from the actor and stops when the actor is despawned.

```ts
import { defineActor, definePrefab } from "@gwenjs/core/actor";
import { defineAsset } from "@gwenjs/assets";
import { useSound } from "@gwenjs/audio";

const shot = defineAsset("audio", new URL("./shot.ogg", import.meta.url));

export const Turret = defineActor("turret", definePrefab([]), () => {
  const sound = useSound(shot, { bus: "sfx", maxDistance: 20 });
  sound.play();
});
```

A ref must be loaded: call `useAsset(shot)` in the scene factory, so it loads during the scene preload. If you have no `assets` plugin, pass an `AudioBuffer` instead of a ref.

A browser keeps the context `"locked"` until the first click, key press or touch. `play()` before then is not lost: the sound starts after the unlock.

If a bus is not declared, or a ref is not loaded, `play()` plays nothing and reports a warning. See [errors](../api/errors.md). The [API](../api/index.md) lists every option.
