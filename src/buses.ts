import type { AudioContextLike, AudioOptions, GainNodeLike } from "./types.js";

/** The implicit bus every named bus feeds. */
const MASTER = "master";

interface Bus {
  volume: number;
  muted: boolean;
  node: GainNodeLike | undefined;
}

/** Volume and mute of the master bus and the declared buses. Gain nodes exist only with a context. */
export interface Buses {
  has(name: string): boolean;
  volume(name: string): number;
  setVolume(name: string, value: number): void;
  setMuted(name: string, muted: boolean): void;
  /** Gain node of a bus, or `undefined` when there is no context or the bus is unknown. */
  node(name: string): GainNodeLike | undefined;
  /** Disconnects every node. */
  dispose(): void;
}

export function createBuses(
  context: AudioContextLike | undefined,
  options: Readonly<AudioOptions>,
): Buses {
  const buses = new Map<string, Bus>();
  const apply = (bus: Bus): void => {
    if (bus.node !== undefined) bus.node.gain.value = bus.muted ? 0 : bus.volume;
  };
  const add = (name: string, volume: number, muted: boolean, target: unknown): void => {
    const node = context?.createGain();
    node?.connect(target);
    const bus: Bus = { volume, muted, node };
    apply(bus);
    buses.set(name, bus);
  };
  add(MASTER, options.masterVolume ?? 1, false, context?.destination);
  const master = buses.get(MASTER)?.node;
  for (const [name, declared] of Object.entries(options.buses ?? {})) {
    add(name, declared.volume ?? 1, declared.muted ?? false, master);
  }
  return {
    has: (name) => buses.has(name),
    volume: (name) => buses.get(name)?.volume ?? 1,
    setVolume(name, value) {
      const bus = buses.get(name);
      if (bus === undefined || !Number.isFinite(value)) return;
      bus.volume = Math.min(1, Math.max(0, value));
      apply(bus);
    },
    setMuted(name, muted) {
      const bus = buses.get(name);
      if (bus === undefined) return;
      bus.muted = muted;
      apply(bus);
    },
    node: (name) => buses.get(name)?.node,
    dispose() {
      for (const bus of buses.values()) bus.node?.disconnect();
    },
  };
}
