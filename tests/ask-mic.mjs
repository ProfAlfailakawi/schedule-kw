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
} });
let frames = 0;
globalThis.document = {
  createElement(tag) {
    assert.equal(tag, "iframe");
    const id = ++frames;
    return {
      contentWindow: { webkitSpeechRecognition: class extends window.webkitSpeechRecognition {
        context = id;
      } },
      remove() { releases++; },
    };
  },
  body: { appendChild(frame) { assert.ok(frame.hidden); } },
};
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
    assert.equal(active.context, i - 1);
    assert.equal(releases, i - 2);
    previous.result("متأخر");
    previous.onend();
  }
  active.onstart();
  active.result("كم");
  fire(1800);
  mic.toggle();
  assert.equal(starts, i);
  const result = [{ transcript: "كم قاعة " + i }];
  active.onresult({ results: [Object.assign([...result], { isFinal: true }), Object.assign([...result], { isFinal: false })] });
  assert.equal(answers.length, i - 1);
  active.onend();
  active.onend();
  assert.deepEqual(answers[i - 1], ["كم قاعة " + i, true]);
}
mic.toggle();
mic.stop();
active.onend();
assert.equal(releases, 5);
active.result("متأخر");
mic.toggle();
fire(10000);
active.onerror({ error: "no-speech" });
fire(2000);
assert.equal(releases, 6);
mic.toggle();
active.onerror({ error: "service-not-allowed" });
active.onend();
mic.toggle();
assert.equal(active.context, undefined);
active.onend();
assert.equal(releases, 7);
assert.equal(answers.length, 5);
assert.equal(timers.size, 0);
console.log("Five iOS sessions, duplicate results, cancellation, timeout and frame fallback passed");
