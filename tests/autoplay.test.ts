// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from "vitest";
import { runtimeOf } from "../src/runtime.js";
import { FakeContext } from "./support/fake-audio.js";
import { flush, openAudio, releaseEngines } from "./support/audio.js";

afterEach(releaseEngines);

function gesture(type: string): void {
  document.dispatchEvent(new Event(type));
}

describe("autoplay unlock", () => {
  it("a job queued before unlock runs after the first pointerdown, once resume() has resolved", async () => {
    const context = new FakeContext("suspended", "defer");
    const { audio } = await openAudio({ context: () => context });
    const ran: string[] = [];
    runtimeOf(audio)?.whenReady(() => ran.push(`job:${audio.state}`));
    expect(ran).toEqual([]);
    expect(audio.state).toBe("locked");
    gesture("pointerdown");
    expect(context.resumeCalls).toBe(1);
    await flush();
    expect(ran).toEqual([]);
    expect(audio.state).toBe("locked");
    context.settle();
    await flush();
    expect(ran).toEqual(["job:running"]);
    expect(audio.state).toBe("running");
  });

  it("keydown and touchend unlock like pointerdown", async () => {
    for (const type of ["keydown", "touchend"]) {
      const context = new FakeContext("suspended");
      const { audio } = await openAudio({ context: () => context });
      gesture(type);
      await flush();
      expect([type, audio.state]).toEqual([type, "running"]);
    }
  });

  it("a rejected resume keeps the queue and the locked state, and the next gesture retries", async () => {
    const context = new FakeContext("suspended", "reject");
    const { audio, errors } = await openAudio({ context: () => context });
    const ran: string[] = [];
    runtimeOf(audio)?.whenReady(() => ran.push("job"));
    gesture("pointerdown");
    await flush();
    expect([audio.state, ran, context.resumeCalls]).toEqual(["locked", [], 1]);
    context.mode = "resolve";
    gesture("keydown");
    await flush();
    expect([audio.state, ran, context.resumeCalls]).toEqual(["running", ["job"], 2]);
    expect(errors).toEqual([]);
  });

  it("two gestures while resume is pending resume once and run each job once", async () => {
    const context = new FakeContext("suspended", "defer");
    const { audio } = await openAudio({ context: () => context });
    const ran: string[] = [];
    runtimeOf(audio)?.whenReady(() => ran.push("job"));
    gesture("pointerdown");
    gesture("keydown");
    expect(context.resumeCalls).toBe(1);
    context.settle();
    await flush();
    expect(ran).toEqual(["job"]);
  });

  it("jobs queued before unlock run in order, and after unlock a job runs at once", async () => {
    const context = new FakeContext("suspended");
    const { audio } = await openAudio({ context: () => context });
    const runtime = runtimeOf(audio);
    const ran: string[] = [];
    runtime?.whenReady(() => ran.push("a"));
    runtime?.whenReady(() => ran.push("b"));
    gesture("pointerdown");
    await flush();
    runtime?.whenReady(() => ran.push("c"));
    expect(ran).toEqual(["a", "b", "c"]);
    gesture("pointerdown");
    await flush();
    expect(context.resumeCalls).toBe(1);
  });

  it("a running context runs a job at once, needs no gesture and exposes its context and bus nodes", async () => {
    const context = new FakeContext("running");
    const { audio } = await openAudio({ context: () => context });
    const runtime = runtimeOf(audio);
    const ran: string[] = [];
    runtime?.whenReady(() => ran.push("job"));
    expect(ran).toEqual(["job"]);
    gesture("pointerdown");
    expect(context.resumeCalls).toBe(0);
    expect(runtime?.context).toBe(context);
    expect(runtime?.busNode("master")).toBe(context.gains[0]);
  });
});
