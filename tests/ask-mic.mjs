import assert from "node:assert/strict";
import React from "react";
import { renderToString } from "react-dom/server";
import { useSpeechAsk } from "../src/hooks/useSpeechAsk.ts";

let mic, active, starts = 0, stops = 0;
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
} });
globalThis.window = {
  location: { search: "" },
  setTimeout(fn, delay) { timers.set(delay, fn); return delay; },
  clearTimeout(id) { timers.delete(id); },
  webkitSpeechRecognition: class {
    start() { starts++; active = this; }
    stop() { stops++; }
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
    assert.notEqual(active, previous);
    previous.result("متأخر");
    previous.onend();
  }
  assert.equal(active.continuous, false);
  active.onstart();
  active.onaudiostart();
  active.onspeechstart();
  active.result("كم");
  active.onspeechend();
  mic.toggle();
  assert.equal(starts, i);
  const result = [{ transcript: "كم قاعة " + i }];
  active.onresult({ results: [Object.assign([...result], { isFinal: true }), Object.assign([...result], { isFinal: false })] });
  assert.equal(answers.length, i - 1);
  active.onend();
  active.onend();
  assert.deepEqual(answers[i - 1], ["كم قاعة " + i, true]);
}
assert.equal(stops, 0, "normal iOS sessions finish without forced stop");
mic.toggle();
mic.stop();
active.onend();
active.result("متأخر");
mic.toggle();
active.onstart();
active.onaudiostart();
active.onspeechstart();
active.onspeechend();
fire(1800);
active.result("سؤال متأخر");
active.onend();
assert.deepEqual(answers[5], ["سؤال متأخر", true]);
mic.toggle();
fire(10000);
active.onerror({ error: "no-speech" });
fire(2000);
assert.equal(answers.length, 6);
assert.equal(timers.size, 0);
console.log("Five natural iOS endings, late results, cancellation and timeout passed");

let released = 0;
navigator.mediaDevices = {
  async getUserMedia(options) {
    assert.deepEqual(options, { audio: true });
    return { active: true, getTracks: () => [{ stop() { released++; } }] };
  },
};
let measure;
window.setInterval = fn => { measure = fn; return 1; };
window.clearInterval = () => { measure = null; };
window.AudioContext = class {
  state = "running";
  async resume() {}
  async close() {}
  createAnalyser() { return { getFloatTimeDomainData(samples) { samples[0] = 0.2; } }; }
  createMediaStreamSource() { return { connect() {} }; }
};
const { watchInputLevel } = await import("../src/hooks/askInputLevel.ts");
const meter = watchInputLevel();
await Promise.resolve();
measure();
assert.match(meter.message(), /وصل صوت/);
meter.stop();
for (let i = 0; i < 5; i++) {
  mic.toggle(true);
  await Promise.resolve();
  active.onstart();
  active.onaudiostart();
  measure();
  active.result("سؤال " + i);
  active.onspeechend();
  assert.ok(!timers.has(1800));
  if (i % 2 === 0) active.onend();
  assert.equal(answers.length, 6 + i);
  mic.stop();
  active.onend();
  assert.deepEqual(answers[6 + i], ["سؤال " + i, true]);
  assert.equal(measure, null);
}
mic.toggle(true);
active.result("ملغى");
mic.cancel();
await Promise.resolve();
active.onend();
assert.equal(answers.length, 11);
assert.equal(released, 7);
assert.equal(timers.size, 0);
console.log("Five holds, release-only delivery, signal detection and cancellation passed");
