# Démarrage

```sh
gwen add @gwenjs/audio
```

La commande installe `@gwenjs/audio` et l'ajoute à `modules` dans `gwen.config.ts`. Les options du module sont l'argument de `audio(...)`, importé de `@gwenjs/audio/module` :

```ts
// gwen.config.ts
import { defineConfig } from "@gwenjs/app";
import audio from "@gwenjs/audio/module";

export default defineConfig({
  modules: [audio({ masterVolume: 0.8, buses: { sfx: { volume: 1 }, music: { volume: 0.5 } } })],
});
```

Sans module, installez le plugin à la main et déclarez vos bus.

```ts
import { createAudioPlugin } from "@gwenjs/audio";

await engine.use(
  createAudioPlugin({ masterVolume: 0.8, buses: { sfx: { volume: 1 }, music: { volume: 0.5 } } }),
);
```

Appelez `useSound` dans un acteur. Le son panote depuis l'acteur et s'arrête quand l'acteur est despawné.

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

Une ref doit être chargée : appelez `useAsset(shot)` dans la factory de la scène, pour qu'elle se charge pendant le préchargement. Sans plugin `assets`, passez un `AudioBuffer` à la place d'une ref.

Un navigateur garde le contexte en `"locked"` jusqu'au premier clic, appui de touche ou toucher. Un `play()` avant n'est pas perdu : le son démarre après le déverrouillage.

Si un bus n'est pas déclaré, ou si une ref n'est pas chargée, `play()` ne joue rien et signale un avertissement. Voir les [erreurs](../api/errors.md). L'[API](../api/index.md) liste toutes les options.
