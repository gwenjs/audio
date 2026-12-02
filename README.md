# @gwenjs/audio

Audio plugin for GWEN: buses, playback and 2D/3D spatialisation on Web Audio.

```sh
gwen add @gwenjs/audio
```

## Peers

| Package | Range |
|---|---|
| `@gwenjs/core` | `^1.0.0-alpha.0` |
| `@gwenjs/kit` | `^1.0.0-alpha.0` |
| `@gwenjs/schema` | `^0.1.1` |

## Surface

`createAudioPlugin`, `useSound`, `AudioErrorCodes`, `GwenAudioError`; types `AudioErrorCode`,
`AudioContextLike`, `AudioOptions`, `AudioProvides`, `AudioService`, `AudioState`, `SoundHandle`,
`SoundOptions`, `SoundPosition`, `SoundSource`. The `./module` entry exports `default`.

The bodies are inert until the behaviour PRs land. Headless runs report `state "unavailable"`.
