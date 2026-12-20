import assert from "node:assert/strict";
import React from "react";
import { renderToString } from "react-dom/server";
import { useSpeechAsk } from "../src/hooks/useSpeechAsk.ts";

let mic, active, starts = 0, releases = 0;
const answers = [];
const timers = new Map();
function fire(delay) {
  const fn = timers.get(delay);
  assert.ok(fn, "missing timer " + delay);
  timers.delete(delay);
  fn();
}
Object.defineProperty(globalThis, "navigator", { configurable: true, value: {
  userAgent: "iPhone",
  mediaDevices: {
    async getUserMedia(options) {
      assert.deepEqual(options, { audio: true });
      return { getTracks: () => [{ stop() { releases++; } }] };
    },
  },
} });
globalThis.window = {
  location: { search: "" },
  setTimeout(fn, delay) { timers.set(delay, fn); return delay; },
  clearTimeout(id) { timers.delete(id); },
  webkitSpeechRecognition: class {
    start() { starts++; active = this; }
    stop() {}
    abort() {}
    result(transcript) { this.onresult({ results: [[{ transcript }]] }); }
  },
};
function Probe() {
  mic = useSpeechAsk((...args) => answers.push(args));
  return null;
}
renderToString(React.createElement(Probe));
assert.ok(mic.supported);
for (let i = 1; i <= 5; i++) {
  const previous = active;
  mic.toggle();
  if (previous) {
    await Promise.resolve();
    assert.equal(releases, i - 1);
    assert.equal(starts, i - 1);
    fire(150);
    previous.result("متأخر");
    previous.onend();
  }
  active.result("كم");
  fire(1800);
  mic.toggle();
  assert.equal(starts, i);
  active.result("كم قاعة " + i);
  assert.equal(answers.length, i - 1);
  active.onend();
  active.onend();
  assert.deepEqual(answers[i - 1], ["كم قاعة " + i, true]);
}
mic.toggle();
mic.stop();
await Promise.resolve();
assert.equal(releases, 5);
assert.equal(starts, 5);
assert.equal(answers.length, 5);
assert.equal(timers.size, 0);
console.log("Five iOS speech sessions and cancellation passed");
