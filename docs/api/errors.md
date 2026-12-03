# Errors

The two `AUDIO:` codes are `GwenAudioError`s. Other errors come from the core, such as `CORE:PLUGIN_OPTIONS_INVALID` and `GwenContextError`. Both `AUDIO:` codes are reported on `engine.errors` at level `warning`: the call that caused one returns normally and nothing is thrown.

## Codes

### AUDIO:BUS_UNKNOWN {#audio-bus-unknown}

A bus name was not declared. It comes from `play()` with a `bus` option, or from `setVolume`, `setMuted` or `getVolume` of the `audio` service. The sound does not play, or the call changes nothing.

Declare the bus in `createAudioPlugin({ buses })`. `master` always exists.

### AUDIO:ASSET_NOT_LOADED {#audio-asset-not-loaded}

`play()` was given an `AssetRef` and the `assets` service is not installed, or does not hold the asset. The sound does not play.

Register the ref with `useAsset(ref)` in the scene factory, so the scene preload loads it, or pass an `AudioBuffer`.
