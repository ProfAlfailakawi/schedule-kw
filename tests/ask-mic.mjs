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
for (const [ua, expected] of [
  ["iPhone AppleWebKit/605 Version/18.0 Mobile/15 Safari/604.1", false],
  ["Macintosh AppleWebKit/605 Version/18.0 Safari/605.1.15", false],
  ["iPhone AppleWebKit/605 CriOS/131 Mobile/15 Safari/604.1", true],
  ["Macintosh AppleWebKit/537 Chrome/131 Safari/537.36", true],
]) {
  navigator.userAgent = ua;
  renderToString(React.createElement(Probe));
  assert.equal(mic.supported, expected, ua);
  if (!expected) mic.toggle();
}
assert.equal(starts, 0);
navigator.userAgent = "iPhone";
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

let extraRequests = 0;
navigator.mediaDevices = {
  async getUserMedia() { extraRequests++; throw new Error("Unexpected parallel microphone request"); },
};
for (let i = 0; i < 5; i++) {
  mic.toggle(true);
  await Promise.resolve();
  active.onstart();
  active.onaudiostart();
  active.result("سؤال " + i);
  active.onspeechend();
  assert.ok(!timers.has(1800));
  if (i % 2 === 0) active.onend();
  assert.equal(answers.length, 6 + i);
  mic.stop();
  active.onend();
  assert.deepEqual(answers[6 + i], ["سؤال " + i, true]);
}
mic.toggle(true);
active.result("ملغى");
mic.cancel();
await Promise.resolve();
active.onend();
assert.equal(answers.length, 11);
assert.equal(extraRequests, 0);
assert.equal(timers.size, 0);
console.log("Five holds, release-only delivery, exclusive recognition and cancellation passed");
