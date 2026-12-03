// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { runtimeOf } from "../src/runtime.js";
import { FakeContext } from "./support/fake-audio.js";
import { flush, openAudio, releaseEngines } from "./support/audio.js";

afterEach(releaseEngines);

/** Sets `document.hidden` and fires `visibilitychange`. The `afterEach` below deletes the stub. */
function setHidden(hidden: boolean): void {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  document.dispatchEvent(new Event("visibilitychange"));
}

afterEach(() => {
  Reflect.deleteProperty(document, "hidden");
});

describe("tab visibility", () => {
  it("document.hidden suspends and visible resumes when pauseOnHidden", async () => {
    const context = new FakeContext("running");
    const { audio } = await openAudio({ context: () => context });
    setHidden(true);
    await flush();
    expect([audio.state, context.suspendCalls]).toEqual(["suspended", 1]);
    setHidden(false);
    await flush();
    expect([audio.state, context.resumeCalls, context.state]).toEqual(["running", 1, "running"]);
  });

  it("pauseOnHidden false changes nothing while the default suspends", async () => {
    const on = new FakeContext("running");
    const off = new FakeContext("running");
    await openAudio({ context: () => on });
    const { audio } = await openAudio({ context: () => off, pauseOnHidden: false });
    setHidden(true);
    await flush();
    setHidden(false);
    await flush();
    expect([on.suspendCalls, on.resumeCalls]).toEqual([1, 1]);
    expect([audio.state, off.suspendCalls, off.resumeCalls]).toEqual(["running", 0, 0]);
  });

  it("a tab hidden while locked leaves the state locked and the context alone, unlike a running one", async () => {
    const locked = new FakeContext("suspended");
    const running = new FakeContext("running");
    const { audio } = await openAudio({ context: () => locked });
    await openAudio({ context: () => running });
    setHidden(true);
    setHidden(false);
    await flush();
    expect([audio.state, locked.suspendCalls, locked.resumeCalls]).toEqual(["locked", 0, 0]);
    expect(running.suspendCalls).toBe(1);
  });

  it("a job queued while locked is not replayed when the tab becomes visible again", async () => {
    const context = new FakeContext("suspended");
    const { audio } = await openAudio({ context: () => context });
    const ran: string[] = [];
    runtimeOf(audio)?.whenReady(() => ran.push("job"));
    setHidden(true);
    setHidden(false);
    await flush();
    expect(ran).toEqual([]);
    document.dispatchEvent(new Event("pointerdown"));
    await flush();
    expect(ran).toEqual(["job"]);
  });

  it("a job given while the tab is hidden and the context suspended runs at once", async () => {
    const context = new FakeContext("running");
    const { audio } = await openAudio({ context: () => context });
    setHidden(true);
    await flush();
    const ran: string[] = [];
    runtimeOf(audio)?.whenReady(() => ran.push("job"));
    expect(ran).toEqual(["job"]);
  });
});
