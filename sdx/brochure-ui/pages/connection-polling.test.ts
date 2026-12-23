import { strict as assert } from "node:assert";
import { runInNewContext } from "node:vm";

const script = await Deno.readTextFile(
  new URL("../public/connection-polling.js", import.meta.url),
);

Deno.test("polling pauses after 15 seconds and resumes only the selected connection", async () => {
  function row(service: string) {
    const card = {
      dataset: { connectionKey: JSON.stringify(["", "APP", service]) },
    };
    const spinner = { hidden: false };
    const timeout = { hidden: true };
    let click: () => void;
    const resume = {
      hidden: true,
      addEventListener: (_: string, fn: () => void) => click = fn,
    };
    const elements = new Map([
      ["[data-polling-active]", spinner],
      ["[data-polling-timeout]", timeout],
      ["[data-polling-resume]", resume],
    ]);
    return {
      closest: () => card,
      querySelector: (selector: string) => elements.get(selector),
      spinner,
      timeout,
      resume,
      click: () => click(),
    };
  }
  const first = row("a");
  const second = row("b");
  const deadlines = new Set<() => void>();
  let polling = false;
  let requests = 0;
  runInNewContext(script, {
    URL,
    URLSearchParams,
    AbortController,
    location: { href: "https://example.org/connections?org=member" },
    document: { querySelectorAll: () => [first, second] },
    setInterval: () => polling = true,
    clearInterval: () => polling = false,
    setTimeout: (fn: () => void, ms: number) => {
      if (ms === 15000) deadlines.add(fn);
      return fn;
    },
    clearTimeout: (fn: () => void) => deadlines.delete(fn),
    fetch: () => {
      requests++;
      return Promise.resolve({ ok: false });
    },
  });
  assert.equal(deadlines.size, 2);
  for (const expire of deadlines) expire();
  assert.equal(polling, false);
  for (const item of [first, second]) {
    assert(item.spinner.hidden && !item.timeout.hidden && !item.resume.hidden);
  }
  first.click();
  await Promise.resolve();
  assert.equal(requests, 1);
  assert.equal(polling, true);
  assert.equal(deadlines.size, 1);
  assert(!first.spinner.hidden && first.timeout.hidden && first.resume.hidden);
  assert(
    second.spinner.hidden && !second.timeout.hidden && !second.resume.hidden,
  );
  for (const expire of deadlines) expire();
  assert.equal(polling, false);
  assert(!first.resume.hidden);
});
