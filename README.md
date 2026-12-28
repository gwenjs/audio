# @gwenjs/audio

Audio plugin for GWEN: buses, playback and 2D/3D spatialisation on Web Audio.

```sh
gwen add @gwenjs/audio
```

```ts
// gwen.config.ts
import { defineConfig } from "@gwenjs/app";
import audio from "@gwenjs/audio/module";

export default defineConfig({
  modules: [audio({ masterVolume: 0.8, buses: { sfx: { volume: 1 }, music: { volume: 0.5 } } })],
});
```

```ts
import { defineActor, definePrefab } from "@gwenjs/core/actor";
import { defineAsset } from "@gwenjs/assets";
import { useSound } from "@gwenjs/audio";

const shot = defineAsset("audio", new URL("./shot.ogg", import.meta.url));

// In an actor: the sound pans from the actor and stops when it is despawned.
export const Turret = defineActor("turret", definePrefab([]), () => {
  useSound(shot, { bus: "sfx", maxDistance: 20 }).play();
});
```

Docs, API and error codes: <https://gwenjs.github.io/audio/>.

## Peers

| Package | Range |
|---|---|
| `@gwenjs/core` | `^1.0.0-alpha.0` |
| `@gwenjs/kit` | `^1.0.0-alpha.0` |
| `@gwenjs/schema` | `^1.0.0-alpha.0` |

`@gwenjs/assets` is optional: without it, pass an `AudioBuffer` to `useSound`.

## Surface

`createAudioPlugin`, `useSound`, `AudioErrorCodes`, `GwenAudioError`; types `AudioErrorCode`,
`AudioContextLike`, `AudioOptions`, `AudioParamLike`, `AudioProvides`, `AudioService`,
`AudioState`, `BufferSourceLike`, `GainNodeLike`, `ListenerLike`, `PannerLike`, `SoundHandle`,
`SoundOptions`, `SoundPosition`, `SoundSource`, `StereoPannerLike`. The `./module` entry exports
`default` and the type `AudioOptions`.

Headless runs report `state "unavailable"`.
