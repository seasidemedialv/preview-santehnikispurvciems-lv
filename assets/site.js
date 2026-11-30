/* santehnikispurvciems.lv - phone menu (owner rule 12), services panel, form rail height, jump to the form, phone action,
   floor picker, lead route. No dependencies, no tracking. */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const root = document.documentElement;
  const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* header height (anchors, sticky rail) and the rail height: a card taller than the screen sticks by its bottom */
  const head = $(".site-head"), rail = $(".rail");
  if ("ResizeObserver" in window) {
    if (head) new ResizeObserver(() => { if (!root.classList.contains("nav-open")) root.style.setProperty("--head-h", `${head.offsetHeight}px`); }).observe(head);
    if (rail) new ResizeObserver(() => root.style.setProperty("--form-h", `${rail.offsetHeight}px`)).observe(rail);
  }

  /* phone menu: dims and blurs the page, stops it scrolling behind */
  const toggle = $(".burger"), nav = $("#nav"), backdrop = $(".nav-backdrop");
  if (toggle && nav) {
    const setOpen = (open) => {
      root.classList.toggle("nav-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? toggle.dataset.close : toggle.dataset.open);
    };
    toggle.addEventListener("click", () => setOpen(!root.classList.contains("nav-open")));
    nav.addEventListener("click", (e) => { if (e.target.closest("a")) setOpen(false); });
    if (backdrop) backdrop.addEventListener("click", () => setOpen(false));
    addEventListener("keydown", (e) => { if (e.key === "Escape" && root.classList.contains("nav-open")) { setOpen(false); toggle.focus(); } });
    matchMedia("(min-width: 70.01rem)").addEventListener("change", (m) => { if (m.matches) setOpen(false); });
  }

  /* the services panel closes with Escape and opens again on the next visit */
  $$(".has-sub").forEach((li) => {
    li.addEventListener("keydown", (e) => { if (e.key === "Escape") { $("a", li).focus(); li.classList.add("is-shut"); } });
    li.addEventListener("mouseleave", () => li.classList.remove("is-shut"));
    li.addEventListener("focusout", (e) => { if (!li.contains(e.relatedTarget)) li.classList.remove("is-shut"); });
  });

  /* the phone action steps aside while a lead form or the head's own button is on screen */
  const sticky = $(".mcta"), zones = $$("[data-form-zone], .hero .actions");
  if (sticky && zones.length && "IntersectionObserver" in window) {
    const seen = new Set();
    let focused = false;
    const update = () => sticky.classList.toggle("is-away", focused || seen.size > 0);
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => (en.isIntersecting ? seen.add(en.target) : seen.delete(en.target)));
      update();
    });
    zones.forEach((z) => io.observe(z));
    zones.forEach((z) => {
      z.addEventListener("focusin", () => { focused = true; update(); });
      z.addEventListener("focusout", () => { setTimeout(() => { focused = zones.some((x) => x.contains(document.activeElement)); update(); }, 0); });
    });
  }

  /* jump to the form and focus its first field */
  $$("[data-to-form]").forEach((a) => a.addEventListener("click", (e) => {
    const zone = $("#forma");
    if (!zone) return;
    e.preventDefault();
    zone.scrollIntoView({ behavior: still() ? "auto" : "smooth", block: "start" });
    const first = $$("input:not([type=hidden]), select, textarea", zone).find((el) => el.tabIndex !== -1 && el.offsetParent !== null);
    setTimeout(() => first && first.focus({ preventScroll: true }), 450);
  }));

  /* floor picker: who is above and below; the button writes one line into the form's description */
  const pick = $(".pick");
  if (pick) {
    const d = pick.dataset, floors = $(".floors", pick), done = $(".readout__done", pick);
    const val = (n) => Number($(`input[name="${n}"]:checked`, pick).value);
    const say = (side, n) => (n === 0 ? d[`${side}None`] : n === 1 ? d[`${side}One`] : d[`${side}Many`].replace("{n}", n));
    const draw = () => {
      const h = val("house");
      floors.classList.toggle("is-five", h === 5);
      if (val("floor") > h) $(`#f${h}`, pick).checked = true;
      const f = val("floor");
      $(".readout__num", pick).textContent = f;
      $(".readout__above", pick).textContent = say("above", h - f);
      $(".readout__below", pick).textContent = say("below", f - 1);
      done.textContent = "";
    };
    $$('input[name="house"], input[name="floor"]', pick).forEach((r) => r.addEventListener("change", draw));
    $("[data-write]", pick).addEventListener("click", () => {
      const field = document.getElementById("description");
      if (!field) return;
      const line = `${d.key}: ${d.value.replace("{f}", val("floor")).replace("{h}", val("house"))}`;
      const rest = field.value.split("\n").filter((l) => l && l.indexOf(`${d.key}:`) !== 0);
      field.value = [line, ...rest].join("\n");
      done.textContent = d.done.replace("{t}", line);
    });
    draw();
  }
})();

/* Lead route (owner rule 6; kit submit sequence). The inline form script builds the owner's ORIGINAL payload and calls
   window.leadSend(data, proxy, webhook): the site's own Pages Function first (/api/forma/pieteikums saves the lead in KV and
   forwards it to Activepieces with retries), twice, 1.5 s apart; then the original webhook directly as the last resort; after
   a direct success a fire-and-forget {action:"direct_ok"} tells the proxy. Resolves true only when one leg answered 2xx. */
window.leadSend = async (data, proxy, webhook) => {
  const post = (url, body, ms) => {
    const c = new AbortController(), timer = setTimeout(() => c.abort(), ms);
    return fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: c.signal })
      .catch(() => ({ ok: false }))                                             // network error counts as a failed attempt
      .finally(() => clearTimeout(timer));
  };
  const id = (window.crypto && typeof crypto.randomUUID === "function") ? crypto.randomUUID()
    : Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12) + Math.random().toString(36).slice(2, 12);
  const pause = () => new Promise((r) => setTimeout(r, 1500));
  let res = { ok: false };
  if (proxy) {
    res = await post(proxy, { ...data, client_id: id, attempt: "proxy-1" }, 35000);
    if (!res.ok) { await pause(); res = await post(proxy, { ...data, client_id: id, attempt: "proxy-2" }, 35000); }
  }
  if (!res.ok && webhook) {
    if (proxy) await pause();
    res = await post(webhook, { ...data, via: "direct-fallback", record_id: id }, 20000);
    if (res.ok && proxy) post(proxy, { action: "direct_ok", id }, 8000);
  }
  return !!res.ok;
};
