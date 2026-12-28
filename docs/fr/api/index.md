# API

`@gwenjs/audio` joue des sons par des bus sur un contexte Web Audio par moteur. Il panote les sons en 2D et les positionne en 3D depuis la caméra de l'auditeur.

```ts
import { createAudioPlugin, useSound } from "@gwenjs/audio";
```

`./module` exporte `default`, la déclaration de module, et le type `AudioOptions`. Ses options se règlent sous la clé `audio` de `gwen.config.ts` : il installe le plugin et importe `useSound` automatiquement.

## createAudioPlugin

```ts
createAudioPlugin(options?: AudioOptions): GwenPlugin
```

Fournit le service `audio`. Il lit quatre services s'ils sont installés : `assets`, `cameraManager`, `screenService` et `viewportManager`. Aucun n'est requis. Une option du mauvais type rejette `engine.use` avec `CORE:PLUGIN_OPTIONS_INVALID`. Arrêter le moteur, ou `unuse`, arrête tous les sons et ferme le contexte.

## AudioOptions

| Option | Défaut | Rôle |
|---|---|---|
| `masterVolume` | `1` | Volume du bus `master`, de 0 à 1. |
| `buses` | `{}` | Bus nommés, chacun `{ volume?, muted?, ignorePause?, followTimeScale? }`. Chaque bus alimente `master`. `master` n'est pas un nom valide ici. `ignorePause` vaut `true` par défaut pour les bus nommés exactement `music` et `ui`, sinon `false`. |
| `followTimeScale` | `false` | Valeur par défaut de `followTimeScale` pour chaque son. Le réglage du bus et celui du son l'emportent. |
| `pauseOnHidden` | `true` | Suspend le contexte quand l'onglet est caché, et le reprend quand il est visible. |
| `spatial` | `true` | Valeur par défaut de `spatial` pour un son joué dans un acteur. `false` retire aussi le code spatial (panner, listener, écouteur `engine:render`) du build ; un appel `useSound` qui passe `spatial: true` ou `position` fait alors échouer le build avec `VITE:FEATURE_OFF`. |
| `listenerViewport` | `"main"` | Le viewport dont la caméra est l'auditeur. |
| `context` | aucun | Une fonction qui renvoie le contexte. Une prise pour les tests ou l'hôte : une fonction ne peut pas venir de `gwen.config.ts`. |

## AudioService

`engine.inject("audio")` renvoie le service.

| Membre | Comportement |
|---|---|
| `state` | Un `AudioState`. |
| `setVolume(bus, value)` | Règle le volume d'un bus, borné à 0..1. |
| `setMuted(bus, muted)` | Coupe ou rétablit un bus. |
| `getVolume(bus)` | Le volume d'un bus. |

Un bus non déclaré signale `AUDIO:BUS_UNKNOWN` et ne change rien. `getVolume` renvoie `1`.

## AudioProvides

`{ audio: AudioService }`, fusionné dans `GwenProvides` : `engine.inject("audio")` est typé.

## AudioState

`"locked" | "running" | "suspended" | "unavailable"`. Un navigateur démarre le contexte en `"locked"` jusqu'au premier `pointerdown`, `keydown` ou `touchend`. Un son joué avant attend, puis démarre dans l'ordre. Un onglet caché suspend un contexte actif quand `pauseOnHidden` est réglé.

## useSound

```ts
useSound(source: SoundSource, options?: SoundOptions): SoundHandle
```

Valide dans un acteur, dans un système, dans la factory d'une scène, et dans `onEnter` et `onExit`. Si le plugin audio n'est pas installé, il renvoie un handle qui ne fait rien.

- **Acteur :** le son panote en 2D depuis le transform de l'acteur. Il s'arrête quand l'acteur est despawné.
- **Système :** le son n'est pas spatial, sauf si vous réglez `spatial: true` et donnez `position`. Il s'arrête quand le système est retiré.
- **Scène :** un son créé dans la factory de la scène ou dans `onEnter` s'arrête quand on quitte la scène. Pendant qu'une scène `keepAlive` dort, les sons de sa factory se figent (vitesse de lecture 0, gain 0) et reprennent sur le même nœud au réveil. Un son créé dans `onEnter` s'arrête quand la scène s'endort.

  Un acteur spawné dans `onEnter` appartient à la scène, pas à l'entrée : il dort et se réveille avec une scène `keepAlive`, et son son aussi. `onEnter` s'exécute de nouveau à chaque réveil avec `fresh: false`. Spawnez un acteur de musique seulement à la première entrée, sinon chaque réveil ajoute une boucle :

  ```ts
  const music = useActor(Music);
  onEnter((_params, info) => { if (info?.fresh) music.spawn(); });
  ```
- **Ailleurs :** il joue jusqu'à `stop()` ou jusqu'à l'arrêt du plugin.

## SoundOptions

| Option | Défaut | Rôle |
|---|---|---|
| `bus` | `"master"` | Le bus sur lequel jouer. |
| `volume` | `1` | De 0 à 1. |
| `loop` | `false` | Un son en boucle qui joue déjà ou attend ignore `play()`. |
| `spatial` | le `spatial` du plugin dans un acteur (`true`), sinon `false` | Panoter ou positionner le son. Demande la fonctionnalité de build `audioSpatial` : active quand le jeu lie `useSound` avec la valeur par défaut du module `spatial: true` ; désactivée quand il ne le lie jamais. `audio({ spatial: false })` dans `modules` la retire ; un appel qui passe `spatial: true` ou `position` fait alors échouer le build avec `VITE:FEATURE_OFF`, son fichier et sa ligne. `features: { audioSpatial: false }` échoue de même pour toute liaison de `useSound`, sauf si `audio({ spatial: false })` est aussi posé. Désactivée, `spatial` et `position` sont ignorés. |
| `position` | le transform de l'acteur | Une fonction qui renvoie `{ x, y, z }` en unités monde. |
| `maxDistance` | aucun | En 2D, le gain décroît linéairement de 1 à l'auditeur jusqu'à 0 à cette distance. En 3D, c'est la limite du `PannerNode`. |
| `ignorePause` | le réglage du bus ; `true` dans une scène overlay modale | `false` : le son se fige sur `engine:pause` (menu pause, onglet caché, `holdSimulation`) et reprend sur le même nœud à `engine:resume`. `true` : il continue de jouer. |
| `followTimeScale` | le réglage du bus, sinon celui du plugin, sinon `false` ; `false` dans une scène overlay modale | `true` : la vitesse de lecture suit `engine.time.timeScale` (`max(0, timeScale)`), mise à jour à `engine:timescale` seulement. Un son figé reste à 0. Demande la fonctionnalité de build `audioTimeScale` : un appel `useSound` qui pose l'option, ou la clé sous `audio` dans `gwen.config.ts`, l'active. Désactivée, l'option lève `AUDIO:FEATURE_DISABLED` en dev. |

Avec une caméra 2D (orthographique), le pan va de -1 à 1 sur la demi-largeur du viewport. Il reste à 0 sans `screenService`. Avec une caméra 3D (perspective), un panner positionne le son. Sans caméra active, l'auditeur est à l'origine. L'auditeur est relu à chaque `engine:render`.

## SoundPosition

`{ x: number; y: number; z: number }`, en unités monde. Ce que renvoie l'option `position`.

## SoundHandle

| Membre | Comportement |
|---|---|
| `play()` | Démarre une nouvelle source. Ne fait rien, et ne lève rien, en headless. |
| `stop()` | Arrête toutes les sources de ce handle. |
| `setVolume(volume)` | Règle le volume de ce handle, borné à 0..1. |
| `playing` | `true` tant qu'une source joue. |

Un `bus` inconnu ou un `AssetRef` non chargé signale un avertissement et ne joue rien. Voir les [erreurs](./errors.md).

## SoundSource

`AssetRef<"audio"> | AudioBuffer`. Une ref est lue par le service `assets` quand `play()` s'exécute : enregistrez-la d'abord avec `useAsset(ref)` dans la factory de la scène. Un buffer n'a besoin d'aucun service.

## Headless

Sans `AudioContext` (Node, tests), `state` vaut `"unavailable"`. Les bus gardent leur volume, `play()` ne démarre rien et rien n'est levé. Pour lancer en headless une scène qui utilise des refs audio, donnez au plugin assets un loader factice : voir la [recette audio headless](https://gwenjs.github.io/assets/api/#headless-audio).

Les navigateurs dont `AudioListener` n'a pas de champs `AudioParam` (Safari ancien) ne sont pas pris en charge.

## AudioErrorCodes

`{ BUS_UNKNOWN: "AUDIO:BUS_UNKNOWN", ASSET_NOT_LOADED: "AUDIO:ASSET_NOT_LOADED" }`. Les deux sont signalés sur `engine.errors` au niveau `warning`. Aucun n'est levé.

## AudioErrorCode

L'union des valeurs de `AudioErrorCodes`.

## GwenAudioError

L'erreur derrière un avertissement. Elle étend `GwenError` : elle a `code`, `composable`, `cause` et `docsUrl`. Le `docsUrl` pointe vers les [erreurs](./errors.md).

## Types Web Audio

Le plugin ne lit et n'écrit que ces sous-ensembles structurels des classes Web Audio. Un faux qui implémente `AudioContextLike` peut remplacer le contexte, par l'option `context`.

### AudioContextLike

`state`, `currentTime`, `destination`, `listener`, `resume`, `suspend`, `close`, et les quatre fabriques `createGain`, `createBufferSource`, `createStereoPanner`, `createPanner`.

### AudioParamLike

`{ value: number }`.

### BufferSourceLike

`buffer`, `loop`, `onended`, `connect`, `disconnect`, `start`, `stop`.

### GainNodeLike

`gain`, `connect`, `disconnect`.

### ListenerLike

Les neuf champs `AudioParam` d'`AudioListener` : position, avant et haut, chacun en X, Y et Z.

### PannerLike

`distanceModel`, `refDistance`, `maxDistance`, `rolloffFactor`, `positionX`, `positionY`, `positionZ`, `connect`, `disconnect`.

### StereoPannerLike

`pan`, `connect`, `disconnect`.
