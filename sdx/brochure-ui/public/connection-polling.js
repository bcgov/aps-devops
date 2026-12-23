(function () {
  const org = new URL(location.href).searchParams.get("org");
  if (!org) return;
  const endpoint = "/api/connections/provisioning?" +
    new URLSearchParams({ org });
  const active = new Map();
  let interval;
  let request;

  function stop(card) {
    clearTimeout(active.get(card));
    active.delete(card);
    if (!active.size) {
      clearInterval(interval);
      request?.abort();
    }
  }

  function start(card, indicator) {
    const spinner = indicator.querySelector("[data-polling-active]");
    const timeout = indicator.querySelector("[data-polling-timeout]");
    const resume = indicator.querySelector("[data-polling-resume]");
    spinner.hidden = false;
    timeout.hidden = resume.hidden = true;
    if (!active.size) interval = setInterval(check, 2000);
    active.set(
      card,
      setTimeout(() => {
        stop(card);
        spinner.hidden = true;
        timeout.hidden = resume.hidden = false;
      }, 15000),
    );
  }

  async function check() {
    if (request || !active.size) return;
    // Snapshot the timers so a late response cannot update a restarted row.
    const watched = [...active];
    request = new AbortController();
    const deadline = setTimeout(() => request.abort(), 5000);
    try {
      const options = { cache: "no-store", signal: request.signal };
      const response = await fetch(endpoint, options);
      if (!response.ok) return;
      const { busy } = await response.json();
      if (!Array.isArray(busy)) return;
      const pending = new Set(busy.map((key) => JSON.stringify(key)));
      const finished = watched.filter(([card]) =>
        !pending.has(card.dataset.connectionKey)
      );
      if (!finished.length) return;

      // Use the server-rendered actions and readiness rules for both console views.
      const page = await fetch(location.href, options);
      if (!page.ok || page.redirected) return;
      const doc = new DOMParser().parseFromString(
        await page.text(),
        "text/html",
      );
      if (!doc.querySelector('#connection-results[data-loaded="true"]')) return;
      const cards = new Map(
        Array.from(
          doc.querySelectorAll("[data-connection-key]"),
          (card) => [card.dataset.connectionKey, card],
        ),
      );
      for (const [card, timer] of finished) {
        if (active.get(card) !== timer || card.querySelector("dialog[open]")) {
          continue;
        }
        const next = cards.get(card.dataset.connectionKey);
        if (next?.querySelector("[data-provisioning-connection]")) continue;
        stop(card);
        const group = card.closest("[data-connection-client]");
        if (next) {
          if (card.querySelector(":scope > details[open]")) {
            next.querySelector(":scope > details")?.setAttribute("open", "");
          }
          card.replaceWith(next);
          next.dispatchEvent(
            new Event("connection-refreshed", { bubbles: true }),
          );
        } else {
          // A completed revoke can remove the connection entirely.
          card.remove();
          if (!group.querySelector("[data-connection-key]")) group.remove();
          document.querySelector("[data-connection-count]").textContent =
            doc.querySelector("[data-connection-count]").textContent;
        }
        const updatedGroup = Array.from(
          doc.querySelectorAll("[data-connection-client]"),
        )
          .find((item) =>
            item.dataset.connectionClient === group.dataset.connectionClient
          );
        if (updatedGroup) {
          group.querySelector("summary").replaceWith(
            updatedGroup.querySelector("summary").cloneNode(true),
          );
        }
      }
    } catch {
      // Transient failures consume the same 15-second window as pending responses.
    } finally {
      clearTimeout(deadline);
      request = undefined;
    }
  }

  for (
    const indicator of document.querySelectorAll(
      "[data-provisioning-connection]",
    )
  ) {
    const card = indicator.closest("[data-connection-key]");
    indicator.querySelector("[data-polling-resume]").addEventListener(
      "click",
      () => {
        start(card, indicator);
        check();
      },
    );
    start(card, indicator);
  }
})();
