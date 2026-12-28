# API

`@gwenjs/audio` plays sounds through buses on one Web Audio context per engine. It pans sounds in 2D and positions them in 3D from the listener camera.

```ts
import { createAudioPlugin, useSound } from "@gwenjs/audio";
```

`./module` exports `default`, the module declaration, and the type `AudioOptions`. Set its options under the `audio` key of `gwen.config.ts`: it installs the plugin and auto-imports `useSound`.

## createAudioPlugin

```ts
createAudioPlugin(options?: AudioOptions): GwenPlugin
```

Provides the `audio` service. It reads four services if they are installed: `assets`, `cameraManager`, `screenService` and `viewportManager`. None is required. An option of the wrong type rejects `engine.use` with `CORE:PLUGIN_OPTIONS_INVALID`. Stopping the engine, or `unuse`, stops every sound and closes the context.

## AudioOptions

| Option | Default | Meaning |
|---|---|---|
| `masterVolume` | `1` | Volume of the `master` bus, from 0 to 1. |
| `buses` | `{}` | Named buses, each `{ volume?, muted?, ignorePause?, followTimeScale? }`. Every bus feeds `master`. `master` is not a valid name here. `ignorePause` defaults to `true` for the buses named exactly `music` and `ui`, else `false`. |
| `followTimeScale` | `false` | Default of `followTimeScale` for every sound. A bus setting and a sound setting win. |
| `pauseOnHidden` | `true` | Suspends the context when the tab is hidden, and resumes it when it is visible. |
| `spatial` | `true` | Default of `spatial` for a sound played in an actor. `false` also leaves the spatial code (panner, listener, `engine:render` listener) out of the build; a `useSound` call that passes `spatial: true` or `position` then fails the build with `VITE:FEATURE_OFF`. |
| `listenerViewport` | `"main"` | The viewport whose camera is the listener. |
| `context` | none | A function that returns the context. A test or host seam: a function cannot come from `gwen.config.ts`. |

## AudioService

`engine.inject("audio")` returns the service.

| Member | Behaviour |
|---|---|
| `state` | An `AudioState`. |
| `setVolume(bus, value)` | Sets the volume of a bus, clamped to 0..1. |
| `setMuted(bus, muted)` | Mutes or unmutes a bus. |
| `getVolume(bus)` | The volume of a bus. |

A bus that is not declared reports `AUDIO:BUS_UNKNOWN` and changes nothing. `getVolume` returns `1`.

## AudioProvides

`{ audio: AudioService }`, merged into `GwenProvides`: `engine.inject("audio")` is typed.

## AudioState

`"locked" | "running" | "suspended" | "unavailable"`. A browser starts the context `"locked"` until the first `pointerdown`, `keydown` or `touchend`. A sound played before that waits, then starts in order. A hidden tab suspends a running context when `pauseOnHidden` is set.

## useSound

```ts
useSound(source: SoundSource, options?: SoundOptions): SoundHandle
```

Valid in an actor, in a system, in a scene factory, and in `onEnter` and `onExit`. If the audio plugin is not installed, it returns a handle that does nothing.

- **Actor:** the sound pans in 2D from the actor transform. It stops when the actor is despawned.
- **System:** the sound is not spatial unless you set `spatial: true` and give `position`. It stops when the system is unused.
- **Scene:** a sound made in the scene factory or in `onEnter` stops when the scene is left. While a `keepAlive` scene sleeps, the sounds of its factory freeze (playback rate 0, gain 0) and resume on the same node at the wake. A sound made in `onEnter` stops when the scene sleeps.

  An actor spawned in `onEnter` belongs to the scene, not to the entry: it sleeps and wakes with a `keepAlive` scene, and so does its sound. `onEnter` runs again at each wake with `fresh: false`. Spawn a music actor only on the first entry, or each wake adds one more loop:

  ```ts
  const music = useActor(Music);
  onEnter((_params, info) => { if (info?.fresh) music.spawn(); });
  ```
- **Anywhere else:** it plays until `stop()` or until the plugin is torn down.

## SoundOptions

| Option | Default | Meaning |
|---|---|---|
| `bus` | `"master"` | The bus to play on. |
| `volume` | `1` | From 0 to 1. |
| `loop` | `false` | A looping sound that already plays or waits ignores `play()`. |
| `spatial` | the plugin `spatial` in an actor (`true`), else `false` | Pan or position the sound. Needs the build feature `audioSpatial`: on when the game binds `useSound` under the module default `spatial: true`; off when it never binds it. `audio({ spatial: false })` in `modules` leaves it out; a call that passes `spatial: true` or `position` then fails the build with `VITE:FEATURE_OFF`, its file and line. `features: { audioSpatial: false }` fails the same way for any `useSound` binding, unless `audio({ spatial: false })` is set too. Off, `spatial` and `position` are ignored. |
| `position` | the actor transform | A function that returns `{ x, y, z }` in world units. |
| `maxDistance` | none | In 2D, the gain falls linearly from 1 at the listener to 0 at this distance. In 3D it is the `PannerNode` limit. |
| `ignorePause` | the bus setting; `true` in a modal overlay scene | `false`: the sound freezes on `engine:pause` (pause menu, hidden tab, `holdSimulation`) and resumes on the same node at `engine:resume`. `true`: it keeps playing. |
| `followTimeScale` | the bus setting, else the plugin setting, else `false`; `false` in a modal overlay scene | `true`: the playback rate follows `engine.time.timeScale` (`max(0, timeScale)`), updated at `engine:timescale` only. A frozen sound stays at 0. Needs the build feature `audioTimeScale`: a `useSound` call that sets the option, or the key under `audio` in `gwen.config.ts`, turns it on. Off, the option throws `AUDIO:FEATURE_DISABLED` in dev. |

With a 2D (orthographic) camera, the pan goes from -1 to 1 across half the viewport width. It stays 0 without a `screenService`. With a 3D (perspective) camera, a panner positions the sound. With no active camera the listener is at the origin. The listener is read at each `engine:render`.

## SoundPosition

`{ x: number; y: number; z: number }`, in world units. What the `position` option returns.

## SoundHandle

| Member | Behaviour |
|---|---|
| `play()` | Starts a new source. It does nothing, and never throws, when headless. |
| `stop()` | Stops every source of this handle. |
| `setVolume(volume)` | Sets the volume of this handle, clamped to 0..1. |
| `playing` | `true` while a source plays. |

An unknown `bus` or an `AssetRef` that is not loaded reports a warning and plays nothing. See [errors](./errors.md).

## SoundSource

`AssetRef<"audio"> | AudioBuffer`. A ref is read through the `assets` service when `play()` runs, so register it with `useAsset(ref)` in the scene factory first. A buffer needs no service.

## Headless

With no `AudioContext` (Node, tests), `state` is `"unavailable"`. Buses keep their volume, `play()` starts nothing and nothing is thrown. To run a scene that uses audio refs headless, give the assets plugin a stub loader: see the [headless audio recipe](https://gwenjs.github.io/assets/api/#headless-audio).

Browsers whose `AudioListener` has no `AudioParam` fields (older Safari) are not supported.

## AudioErrorCodes

`{ BUS_UNKNOWN: "AUDIO:BUS_UNKNOWN", ASSET_NOT_LOADED: "AUDIO:ASSET_NOT_LOADED" }`. Both are reported on `engine.errors` at level `warning`. Neither is thrown.

## AudioErrorCode

The union of the values of `AudioErrorCodes`.

## GwenAudioError

The error behind a warning. It extends `GwenError`, so it has `code`, `composable`, `cause` and `docsUrl`. The `docsUrl` points to [errors](./errors.md).

## Web Audio types

The plugin reads and writes only these structural subsets of the Web Audio classes. A fake that implements `AudioContextLike` can replace the context, through the `context` option.

### AudioContextLike

`state`, `currentTime`, `destination`, `listener`, `resume`, `suspend`, `close`, and the four factories `createGain`, `createBufferSource`, `createStereoPanner`, `createPanner`.

### AudioParamLike

`{ value: number }`.

### BufferSourceLike

`buffer`, `loop`, `onended`, `connect`, `disconnect`, `start`, `stop`.

### GainNodeLike

`gain`, `connect`, `disconnect`.

### ListenerLike

The nine `AudioParam` fields of `AudioListener`: position, forward and up, each in X, Y and Z.

### PannerLike

`distanceModel`, `refDistance`, `maxDistance`, `rolloffFactor`, `positionX`, `positionY`, `positionZ`, `connect`, `disconnect`.

### StereoPannerLike

`pan`, `connect`, `disconnect`.
