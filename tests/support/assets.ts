import { definePlugin } from "@gwenjs/kit/plugin";
import type { AssetKind, AssetRef, AssetsService, AssetValue } from "@gwenjs/schema";

/** The `assets` contract with a decoded buffer per key. `get` throws on a ref that was not loaded. */
export class FakeAssets implements AssetsService {
  gets = 0;
  private readonly loaded = new Map<string, AudioBuffer>();
  load(ref: AssetRef<"audio">, buffer: AudioBuffer): void {
    this.loaded.set(ref.key, buffer);
  }
  has(ref: AssetRef): boolean {
    return this.loaded.has(ref.key);
  }
  get<K extends AssetKind>(ref: AssetRef<K>): AssetValue<K> {
    this.gets += 1;
    const value = this.loaded.get(ref.key);
    if (value === undefined) throw new Error(`not loaded: ${ref.key}`);
    return value as AssetValue<K>;
  }
}

export function audioRef(key: string): AssetRef<"audio"> {
  return { kind: "audio", key, url: `/${key}.ogg` };
}

/** A local plugin that provides the `assets` contract. */
export function assetsHost(assets: FakeAssets) {
  return definePlugin({ provides: ["assets"] }, () => ({
    name: "test-assets-host",
    setup(engine) {
      engine.provide("assets", assets);
    },
  }))();
}
