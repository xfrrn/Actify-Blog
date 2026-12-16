import assert from "node:assert/strict";
import { test } from "node:test";
import { whenNearCode } from "../src/components/blog/nearby-code.ts";

test("fast scroll skips transient blocks, resumes and releases the shared observer", (t) => {
  const listeners = new Set(), observers = [], started = [];
  let now = 0;
  t.mock.method(performance, "now", () => now);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  globalThis.window = {
    scrollY: 0,
    addEventListener: (_, fn) => listeners.add(fn),
    removeEventListener: (_, fn) => listeners.delete(fn),
  };
  globalThis.IntersectionObserver = class {
    nodes = new Set();
    constructor(callback) {
      this.callback = callback;
      observers.push(this);
    }
    observe(node) { this.nodes.add(node); }
    unobserve(node) { this.nodes.delete(node); }
    disconnect() { this.nodes.clear(); }
    cross(target, isIntersecting = true) {
      this.callback([{ target, isIntersecting }], this);
    }
  };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.IntersectionObserver;
  });
  const move = (y) => {
    now += 16;
    window.scrollY = y;
    for (const fn of listeners) fn({ timeStamp: now });
  };
  const watch = (key) => whenNearCode(key, () => started.push(key));
  watch("first");
  watch("middle");
  watch("last");
  const cancel = watch("cancel");
  assert.equal(observers.length, 1);
  assert.equal(listeners.size, 1);
  const [observer] = observers;
  observer.cross("first");
  move(10);
  move(600);
  observer.cross("middle");
  observer.cross("cancel");
  cancel();
  observer.cross("middle", false);
  observer.cross("last");
  assert.deepEqual(started, ["first"]);
  now += 110;
  t.mock.timers.tick(110);
  assert.deepEqual(started, ["first", "last"]);
  observer.cross("middle");
  assert.deepEqual(started, ["first", "last", "middle"]);
  assert.equal(listeners.size, 0);
  assert.equal(observer.nodes.size, 0);

  const leave = watch("navigated-away");
  move(700);
  move(1500);
  observers[1].cross("navigated-away");
  leave();
  now += 110;
  t.mock.timers.tick(110);
  assert.equal(listeners.size, 0);
  assert.equal(started.length, 3);
  delete globalThis.IntersectionObserver;
  watch("fallback");
  assert.equal(started.at(-1), "fallback");
});
