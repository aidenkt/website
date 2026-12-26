// Aiden's calendar window. Only for the owner, signed in with his KT Account: the clock opens and closes it.
// Nothing private is in this file; the calendar comes from KT Accounts, which answers his session alone.
(function () {
  const DAY = "https://accounts.aidenkt.com/api/me/day";
  const newTab = location.search === "?start";
  const colors = { Personal: "#15DD7D", College: "#FDB515", Social: "#FF7CC0", Productivity: "#7DB4FF", Extracurricular: "#FF9A5C", due: "#FFFFFF" };
  let panel, data = null, failed = false, loadedAt = 0, today, picked, shown;

  const el = (tag, cls, text) => {
    const x = document.createElement(tag);
    if (cls) x.className = cls;
    if (text != null) x.textContent = text;
    return x;
  };
  const button = (cls, text, label, click) => {
    const b = el("button", cls, text);
    b.type = "button";
    if (label) b.setAttribute("aria-label", label);
    b.addEventListener("click", click);
    return b;
  };

  // Days are plain "2026-12-25" text and times are Pacific wall times, so no step depends on this device's zone.
  const stamp = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Los_Angeles", dateStyle: "short", timeStyle: "short" });
  const nowText = () => stamp.format(window.testTime ? new Date(window.testTime) : new Date()).replace(" ", "T");
  const utc = day => new Date(day + "T00:00Z");
  const plus = (day, n) => new Date(utc(day).getTime() + n * 86400000).toISOString().slice(0, 10);
  const say = (day, options) => utc(day).toLocaleDateString("en-US", { timeZone: "UTC", ...options });
  const time = t => {
    const [h, m] = t.split(":").map(Number);
    return `${h % 12 || 12}${m ? ":" + String(m).padStart(2, "0") : ""} ${h < 12 ? "am" : "pm"}`;
  };
  const monthStart = (day, n = 0) => {
    const [y, m] = day.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10);
  };

  function on(day) {
    const events = (data?.events || []).filter(e => {
      const last = e.e.slice(0, 10);
      // Something that ends at midnight isn't on the next day.
      return e.s.slice(0, 10) <= day && (last > day || (last === day && !(e.e.endsWith("T00:00") && e.s < e.e)));
    });
    const due = (data?.due || []).filter(d => d.d === day).map(d => ({ t: `${d.course} ${d.t}`, c: "due", due: d.time || "" }));
    const order = e => (e.s && e.s.length > 10 && e.s.slice(0, 10) === day ? e.s.slice(11) : "");
    return [...events.sort((a, b) => order(a).localeCompare(order(b))), ...due];
  }

  function when(e, day) {
    if (e.c === "due") return e.due ? `Due ${time(e.due)}` : "Due";
    if (e.s.length === 10) return "All day";
    const starts = e.s.slice(0, 10) === day, ends = e.e.slice(0, 10) === day;
    if (starts && (ends || e.e.endsWith("T00:00"))) return e.s === e.e ? time(e.s.slice(11)) : `${time(e.s.slice(11))} to ${time(e.e.slice(11))}`;
    return starts ? `From ${time(e.s.slice(11))}` : ends ? `Until ${time(e.e.slice(11))}` : "All day";
  }

  function row(e, day) {
    const li = el("li", e.s && e.s.length > 10 && e.e <= nowText() ? "past" : "");
    li.style.setProperty("--dot", colors[e.c] || "#fff");
    li.append(el("strong", "", e.t), el("span", "", [when(e, day), e.maybe && "maybe", e.at].filter(Boolean).join(" · ")));
    return li;
  }

  function dayBlock(day, items) {
    const box = el("section");
    const name = day === today ? "Today" : day === plus(today, 1) ? "Tomorrow" : say(day, { weekday: "long" });
    const head = el("h3", "", name);
    head.append(el("span", "", say(day, { month: "short", day: "numeric" })));
    box.append(head);
    if (items.length) {
      const list = el("ul");
      items.forEach(e => list.append(row(e, day)));
      box.append(list);
    } else box.append(el("p", "", "Nothing planned."));
    return box;
  }

  function draw() {
    const focused = panel.contains(document.activeElement) ? document.activeElement.dataset.key : null;
    const grid = panel.querySelector(".grid"), agenda = panel.querySelector(".agenda");
    panel.querySelector(".month").textContent = say(shown, { month: "long", year: "numeric" });

    const first = plus(shown, -utc(shown).getUTCDay()), next = monthStart(shown, 1);
    const cells = [..."SMTWTFS"].map(d => el("span", "", d));
    for (let day = first; day < next || utc(day).getUTCDay(); day = plus(day, 1)) {
      const items = on(day);
      const cell = button("", String(+day.slice(8)), say(day, { weekday: "long", month: "long", day: "numeric" }) + (items.length ? `, ${items.length} planned` : ""), () => {
        picked = day;
        if (day.slice(0, 7) !== shown.slice(0, 7)) shown = monthStart(day);
        draw();
      });
      cell.dataset.key = day;
      cell.classList.toggle("other", day.slice(0, 7) !== shown.slice(0, 7));
      cell.classList.toggle("today", day === today);
      cell.setAttribute("aria-pressed", String(day === picked));
      const dots = el("i");
      [...new Set(items.map(e => colors[e.c] || "#fff"))].slice(0, 3).forEach(c => { const dot = el("b"); dot.style.background = c; dots.append(dot); });
      cell.append(dots);
      cells.push(cell);
    }
    grid.replaceChildren(...cells);

    if (!data) {
      agenda.replaceChildren(el("p", "", failed ? "Couldn’t load your calendar." : ""));
    } else {
      const blocks = [dayBlock(picked, on(picked))];
      // Today also shows what's next: the coming two weeks' first two days with something new on them.
      if (picked === today) {
        for (let n = 1; n <= 14 && blocks.length < 3; n++) {
          const day = plus(today, n), items = on(day).filter(e => e.c === "due" || e.s.slice(0, 10) === day);
          if (items.length) blocks.push(dayBlock(day, items));
        }
      }
      agenda.replaceChildren(...blocks);
    }
    if (focused) panel.querySelector(`[data-key="${focused}"]`)?.focus({ preventScroll: true });
  }

  async function load() {
    if (Date.now() - loadedAt < 60000) return;
    try {
      const r = await fetch(DAY, { credentials: "include", cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      data = await r.json();
      loadedAt = Date.now();
      failed = false;
    } catch { failed = true; }
    if (!panel.hidden) draw();
  }

  function remember(open) {
    if (newTab) try { localStorage.setItem("day-closed", open ? "" : "1"); } catch { /* private window */ }
  }

  function toggle(open) {
    showZone(false);
    if (open) {
      today = picked = nowText().slice(0, 10);
      shown = monthStart(today);
      draw();
      load();
    }
    panel.hidden = !open;
    document.body.classList.toggle("day-open", open);
    clockButton.setAttribute("aria-expanded", String(open));
  }

  function build() {
    // ph-no-capture: analytics and session recordings never see the calendar.
    panel = el("div", "ph-no-capture");
    panel.id = "day";
    panel.hidden = true;
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Calendar");
    const step = n => () => { shown = monthStart(shown, n); draw(); };
    const head = el("header");
    head.append(button("month", "", null, () => { picked = today; shown = monthStart(today); draw(); }), button("", "‹", "Previous month", step(-1)), button("", "›", "Next month", step(1)));
    head.firstChild.title = "Back to today";
    const foot = el("nav");
    for (const [name, href] of [["Google Calendar", "https://calendar.google.com/"], ["Ariana", "https://go.aidenkt.com/#ariana"]]) {
      const a = el("a", "", name);
      a.href = href;
      foot.append(a);
    }
    panel.append(head, el("div", "grid"), el("div", "agenda"), foot);
    document.querySelector(".overlay-container").append(panel);

    // Before the page's own click handler, which opens the time zone bubble.
    clockButton.addEventListener("click", e => {
      if (!panel) return;
      e.stopImmediatePropagation();
      toggle(panel.hidden);
      remember(!panel.hidden);
    }, true);
    document.addEventListener("keydown", e => {
      if (e.key !== "Escape" || !panel || panel.hidden) return;
      const inside = panel.contains(document.activeElement);
      toggle(false);
      remember(false);
      if (inside) clockButton.focus();
    });
    document.addEventListener("pointerdown", e => {
      if (!panel || panel.hidden || newTab || panel.contains(e.target) || clockArea.contains(e.target)) return;
      toggle(false);
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden || !panel || panel.hidden) return;
      if (nowText().slice(0, 10) !== today) toggle(true);
      else load();
    });
  }

  // The new tab page is only waves for everyone else; for him it also has the clock.
  function showClock() {
    document.body.classList.add("day-tab");
    document.querySelector(".overlay-container").hidden = false;
    document.documentElement.classList.remove("preparing");
    (function tick() {
      const now = new Date();
      clock.dateTime = now.toISOString();
      clock.textContent = pacific.format(now);
      setTimeout(tick, 60020 - now.getTime() % 60000);
    })();
  }

  function who(user) {
    if (user?.isOwner && !panel) {
      build();
      if (newTab) {
        showClock();
        let closed = false;
        try { closed = localStorage.getItem("day-closed") === "1"; } catch { /* private window */ }
        if (!closed) toggle(true);
      }
      load();
    } else if (!user?.isOwner && panel) location.reload(); // signed out: take the calendar off the page
  }
  document.addEventListener("ktaccounts:change", e => who(e.detail.user));
  if (window.ktAccounts?.user()) who(window.ktAccounts.user());
})();
