# @gwenjs/audio

Audio plugin for GWEN: buses, playback and 2D/3D spatialisation on Web Audio.

```sh
gwen add @gwenjs/audio
```

```ts
import { useSound } from "@gwenjs/audio";

// In an actor: the sound pans from the actor and stops when it is despawned.
const sound = useSound(shot, { bus: "sfx", maxDistance: 20 });
sound.play();
```

Docs, API and error codes: <https://gwenjs.github.io/audio/>.

## Peers

| Package | Range |
|---|---|
| `@gwenjs/core` | `^1.0.0-alpha.0` |
| `@gwenjs/kit` | `^1.0.0-alpha.0` |
| `@gwenjs/schema` | `^0.1.1` |

`@gwenjs/assets` is optional: without it, pass an `AudioBuffer` to `useSound`.

## Surface

`createAudioPlugin`, `useSound`, `AudioErrorCodes`, `GwenAudioError`; types `AudioErrorCode`,
`AudioContextLike`, `AudioOptions`, `AudioParamLike`, `AudioProvides`, `AudioService`,
`AudioState`, `BufferSourceLike`, `GainNodeLike`, `ListenerLike`, `PannerLike`, `SoundHandle`,
`SoundOptions`, `SoundPosition`, `SoundSource`, `StereoPannerLike`. The `./module` entry exports
`default`.

Headless runs report `state "unavailable"`.
