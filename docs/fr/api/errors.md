# Erreurs

Les deux codes `AUDIO:` sont des `GwenAudioError`. Les autres erreurs viennent du cœur, comme `CORE:PLUGIN_OPTIONS_INVALID` et `GwenContextError`. Les deux codes `AUDIO:` sont signalés sur `engine.errors` au niveau `warning` : l'appel fautif rend la main normalement et rien n'est levé. `AUDIO:FEATURE_DISABLED` est levé, en dev seulement.

## Codes

### AUDIO:BUS_UNKNOWN {#audio-bus-unknown}

Un nom de bus n'a pas été déclaré. Il vient de `play()` avec une option `bus`, ou de `setVolume`, `setMuted` ou `getVolume` du service `audio`. Le son ne joue pas, ou l'appel ne change rien.

Déclarez le bus dans `createAudioPlugin({ buses })`. `master` existe toujours.

### AUDIO:ASSET_NOT_LOADED {#audio-asset-not-loaded}

`play()` a reçu un `AssetRef` et le service `assets` n'est pas installé, ou ne détient pas l'asset. Le son ne joue pas.

Enregistrez la ref avec `useAsset(ref)` dans la factory de la scène, pour que le préchargement de scène la charge, ou passez un `AudioBuffer`.

### AUDIO:FEATURE_DISABLED {#audio-feature-disabled}

`useSound()` a reçu `followTimeScale` alors que la fonctionnalité de build `audioTimeScale` est désactivée. En dev seulement : l'appel lève l'erreur. Les clés `followTimeScale` des options de `createAudioPlugin` sont alors des erreurs de config.

Posez `features.audioTimeScale = true` dans `gwen.config.ts`, ou retirez `features.audioTimeScale: false`.
