# Changelog

## 1.0.0 (2026-12-20)


### ⚠ BREAKING CHANGES

* **module:** a top-level audio section in gwen.config.ts no longer type-checks; pass the options to audio(...) in modules.

### Features

* add buses, the audio service and options validation ([8ad5d32](https://github.com/gwenjs/audio/commit/8ad5d32db392eab15909c33bdb6328bb0acf9b44))
* add the autoplay unlock, the visibility rule and the listener teardown ([abb0d40](https://github.com/gwenjs/audio/commit/abb0d4097c773659701983608bed4bd1e8757e07))
* **audio:** pan and position sounds from the listener camera ([e4e1682](https://github.com/gwenjs/audio/commit/e4e16827a22614a4e67cc5eb54a1365ca7929551))
* **audio:** play sounds from actors, systems and onEnter ([8e29adc](https://github.com/gwenjs/audio/commit/8e29adce8f82ae4a102ad72bf640787db54af142))
* declare the public surface (inert) ([0e736c0](https://github.com/gwenjs/audio/commit/0e736c0951b06fbea69941fd6ad0b6b657faf638))
* declare the runtime seam for the unlock queue (inert) ([966b6b2](https://github.com/gwenjs/audio/commit/966b6b2bfd3efc904959bbe596cdbe6c928cec51))
* **module:** module options are an imported value ([0116285](https://github.com/gwenjs/audio/commit/0116285993644b2de71a73aaf92e408703831614))
* **pause:** freeze sounds on engine pause, keep the music and ui buses playing ([20e912e](https://github.com/gwenjs/audio/commit/20e912efdf8881fb7d66113c377b067a47dc58a9))
* **scene:** a scene owns its sounds and freezes them while it sleeps ([31bf9d3](https://github.com/gwenjs/audio/commit/31bf9d345b96d70ed2af8871559e0ebf4e672a0b))
* **spatial:** audioSpatial from the module options, off: true under spatial false ([#49](https://github.com/gwenjs/audio/issues/49)) ([1cb4efc](https://github.com/gwenjs/audio/commit/1cb4efcfd9e1dff0352e7bd30c61a30176de866c))
* **spatial:** panning and the listener behind the module flag audioSpatial, on from the module default spatial ([d81ee48](https://github.com/gwenjs/audio/commit/d81ee486ccddf81c40eea790fa1f4cf56915f87a))
* **time-scale:** followTimeScale per sound, bus and plugin behind the module flag audioTimeScale ([f371e0c](https://github.com/gwenjs/audio/commit/f371e0c269304052b176b933e7b6e263ce4d29d5))
* type the gain node and the interrupted context state ([d35dc34](https://github.com/gwenjs/audio/commit/d35dc3481dfb80effea2a6880b1ea4ae05be0a1c))
