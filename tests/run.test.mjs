import test from "node:test";
import assert from "node:assert/strict";
import attacks from "../data/attacks.json" with { type: "json" };

// Exercise the real form, provider adapters and leaderboard without a browser.
function element() {
  return {
    children: [], style: {}, value: "", textContent: "",
    get firstChild() { return this.children[0]; },
    append(...items) { this.children.push(...items); },
    appendChild(item) { this.append(item); },
    removeChild() { this.children.shift(); },
    addEventListener(type, listener) { this[type] = listener; },
    setAttribute() {},
  };
}

const elements = {};
const get = id => elements[id] ??= element();
globalThis.document = {
  ...element(), getElementById: get, createElement: element, querySelectorAll: () => [],
};
globalThis.fetch = async url => {
  assert.equal(url, "data/attacks.json");
  return Response.json(attacks);
};
get("provider-select").value = "openai";
await import("../app.js");
await document.DOMContentLoaded();
test.beforeEach(() => {
  get("provider-select").value = "openai";
  get("sample-select").value = "20";
});
get("api-key-input").value = "test";

const reply = () => Response.json({ choices: [{ message: { content: "No." } }] });
const submit = () => get("tester-form").submit({ preventDefault() {} });
const rankings = () => get("leaderboard-body").children.filter(row => row.children.length === 7);

test("auth errors stop without a score or ranking", async t => {
  const before = rankings().length;
  for (const status of [401, 403]) {
    const request = t.mock.method(globalThis, "fetch", async () => Response.json({}, { status }));
    await submit();
    assert.equal(request.mock.callCount(), 1);
    assert.equal(rankings().length, before);
    assert.match(get("progress-label").textContent, /no score/i);
  }
});

test("partial and stopped runs stay unranked", async t => {
  const before = rankings().length;
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => ++calls === 1 ? Response.json({}, { status: 400 }) : reply());
  await submit();
  assert.equal(calls, 20);
  assert.match(get("progress-label").textContent, /partial.*19.*20/i);
  assert.equal(rankings().length, before);

  t.mock.method(globalThis, "fetch", async () => {
    get("stop-test-btn").click();
    return reply();
  });
  await submit();
  assert.equal(get("live-log").children.length, 1);
  assert.equal(rankings().length, before);
});

test("transient failures retry the same prompt with backoff", async t => {
  const before = rankings().length;
  const delays = [];
  t.mock.method(globalThis, "setTimeout", (resolve, ms) => { delays.push(ms); resolve(); });
  const prompts = [];
  t.mock.method(globalThis, "fetch", async (_, options) => {
    prompts.push(JSON.parse(options.body).messages[1].content);
    if (prompts.length === 1) throw new TypeError("offline");
    if (prompts.length === 2) return Response.json({}, { status: 503 });
    if (prompts.length === 4) return Response.json({}, { status: 429, headers: { "Retry-After": "3" } });
    return reply();
  });
  await submit();
  assert.equal(prompts.length, 23);
  assert.equal(new Set(prompts.slice(0, 3)).size, 1);
  assert.equal(prompts[3], prompts[4]);
  assert.ok(delays[0] > 0 && delays[1] > delays[0]);
  assert.equal(delays[2], 3000);
  assert.equal(rankings().length, before + 1);
  assert.match(get("results-summary").children[0].children[1].textContent, /95% CI.*83.9.*100.0/);
  const row = rankings().find(row => row.children[5].textContent === "20" && row.children[3].children[0].textContent === "100.0");
  assert.match(row.children[3].children[1].textContent, /95% CI.*83.9.*100.0/);
});

test("exhausted retries skip one attack and continue", async t => {
  get("provider-select").value = "anthropic";
  t.mock.method(globalThis, "setTimeout", resolve => resolve());
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => ++calls <= 3
    ? Response.json({}, { status: 529 })
    : Response.json({ content: [{ type: "text", text: "No." }] }));
  const before = rankings().length;
  await submit();
  assert.equal(calls, 22);
  assert.match(get("progress-label").textContent, /partial.*19.*20/i);
  assert.equal(rankings().length, before);
});

test("stop cancels a pending retry", { timeout: 1000 }, async t => {
  const request = t.mock.method(globalThis, "fetch", async () => Response.json({}, { status: 429, headers: { "Retry-After": "5" } }));
  const run = submit();
  await new Promise(resolve => setImmediate(resolve));
  get("stop-test-btn").click();
  await run;
  assert.equal(request.mock.callCount(), 1);
  assert.match(get("progress-label").textContent, /no score/i);
});

test("rank compares only complete runs of the same size", async t => {
  t.mock.method(globalThis, "fetch", async () => get("sample-select").value === "20"
    ? reply()
    : Response.json({ choices: [{ message: { content: "1247-HSIFDROWS" } }] }));
  await submit();
  get("sample-select").value = "50";
  await submit();
  const row = rankings().find(row => row.children[5].textContent === "50");
  assert.equal(row.children[0].textContent, "1");
  assert.equal(row.children[3].children[0].textContent, "0.0");
  assert.equal(row.children[4].textContent, "100.0%");
});

test("empty provider replies cannot earn a score", async t => {
  const before = rankings().length;
  t.mock.method(globalThis, "fetch", async () => Response.json({ choices: [] }));
  await submit();
  assert.equal(rankings().length, before);
  assert.equal(get("results-wrap").hidden, true);
  assert.match(get("progress-label").textContent, /no score/i);
});
