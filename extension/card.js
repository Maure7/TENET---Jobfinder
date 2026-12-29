/* TENET — card flutuante. Fica num Shadow DOM: o visual do site não muda o dele, nem o contrário. */
(function (root) {
  "use strict";

  const ACCENT = {
    purple: ["#a78bfa", "#6d28d9", "#fff", "#c4b1ff", "#6d28d9"],
    red: ["#ff5a6e", "#c81e4a", "#fff", "#ff9aa6", "#c81e4a"],
    blue: ["#5ea8ff", "#1d4ed8", "#fff", "#93c4ff", "#1d4ed8"],
    lime: ["#d4f53c", "#5fa30f", "#18210a", "#c5ec2e", "#4a7f08"],
  };

  const CSS = `
:host{all:initial}
*{box-sizing:border-box;margin:0;font-family:inherit}
.card{--r:24px;position:fixed;z-index:2147483647;width:344px;max-width:calc(100vw - 16px);max-height:calc(100vh - 16px);display:flex;flex-direction:column;overflow:hidden;
  font:14px/1.45 Figtree,system-ui,sans-serif;color:var(--fg);background:var(--bg);border:1px solid var(--line);box-shadow:0 22px 48px -20px rgb(0 0 0/.55)}
.g2,.card{border-radius:var(--r)}
@supports (corner-shape:squircle){.g2,.card{corner-shape:squircle;border-radius:calc(var(--r)*1.7)}}
.dark{--bg:#1b1826;--fg:#eeeaf6;--muted:#b0aac1;--line:rgb(255 255 255/.13);--soft:rgb(255 255 255/.07);--hover:rgb(255 255 255/.13);--warn:#fbbf24;--ok:#4ade80}
.light{--bg:#fbfaff;--fg:#1b1826;--muted:#5f5a70;--line:rgb(27 24 38/.13);--soft:rgb(27 24 38/.05);--hover:rgb(27 24 38/.1);--warn:#a14a07;--ok:#15803d}
header{display:flex;align-items:center;gap:11px;padding:13px 12px 13px 15px;background:linear-gradient(135deg,var(--a1),var(--a2));color:var(--afg);cursor:grab;touch-action:none;user-select:none}
.drag header{cursor:grabbing}
.cat{flex:none;width:58px;height:52px;margin:-8px 0 -8px -6px}
.cat svg{width:58px;height:58px;overflow:visible}
.cat g{transform-box:fill-box;transform-origin:50% 100%;animation:cf 3.2s ease-in-out infinite}
.busy .cat g{animation:cr .62s linear infinite}
header:hover .cat svg{animation:cs .72s cubic-bezier(.3,.7,.3,1)}
@keyframes cf{50%{transform:translateY(-22px)}}
@keyframes cr{0%,100%{transform:translate(-10px,0) rotate(-4deg)}25%{transform:translate(0,-34px) rotate(-1deg)}50%{transform:translate(10px,0) rotate(4deg)}75%{transform:translate(0,-14px) rotate(1deg)}}
@keyframes cs{12%{transform:translateY(1px) scale(1.07,.9)}34%{transform:translateY(-6px) scale(.95,1.08)}42%{transform:translateY(-6px) rotate(-6deg)}50%{transform:translateY(-6px) rotate(6deg)}80%{transform:translateY(1px) scale(1.06,.92)}}
.who{flex:1;min-width:0}
.who b,.who span{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.who b{font-weight:700;font-size:15px;line-height:1.25}
.who span{font-size:13px;opacity:.92}
button{all:unset;box-sizing:border-box;cursor:pointer;font-family:inherit}
button:focus-visible{outline:2px solid var(--at);outline-offset:2px}
header button:focus-visible{outline-color:currentColor}
button svg{width:17px;height:17px;flex:none}
.ic{--r:10px;flex:none;width:30px;height:30px;display:grid;place-items:center}
header .ic:hover{background:rgb(0 0 0/.18)}
.step{height:4px;background:var(--soft)}
.step i{display:block;height:100%;background:var(--at)}
.body{padding:14px 15px 4px;overflow:auto;display:flex;flex-direction:column;gap:13px;scrollbar-width:thin}
.msg{display:flex;gap:9px;align-items:flex-start}
.msg svg{width:19px;height:19px;flex:none;margin-top:1px;color:var(--at)}
.msg.done svg{color:var(--ok)}.msg.warn svg{color:var(--warn)}
.spin{animation:s 1s linear infinite}@keyframes s{to{transform:rotate(1turn)}}
h3{font-size:13px;font-weight:600;color:var(--muted);margin-bottom:6px}
ul{list-style:none;padding:0;display:flex;flex-direction:column;gap:5px}
li{--r:12px;display:flex;align-items:center;background:var(--soft);padding-right:4px}
li .go{flex:1;min-width:0;padding:8px 6px 8px 11px}
li .go span{font-size:13.5px;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
li:hover{background:var(--hover)}
li .ic:hover{color:var(--at)}
li.miss{box-shadow:inset 0 0 0 1px color-mix(in oklab,var(--warn) 45%,transparent)}
footer{padding:11px 15px 15px;display:flex;flex-direction:column;gap:8px}
.row{display:flex;gap:8px}
.b{--r:13px;flex:1;min-height:40px;padding:0 11px;display:flex;align-items:center;justify-content:center;gap:7px;font-weight:600;font-size:14px;white-space:nowrap;background:var(--soft);border:1px solid var(--line)}
.b:hover{background:var(--hover)}
.b.p{background:linear-gradient(135deg,var(--a1),var(--a2));color:var(--afg);border-color:transparent}
.b.p:hover{filter:brightness(1.08)}
.b,li{transition:transform .2s cubic-bezier(.2,.8,.3,1),background .16s}
.b:hover{transform:translateY(-2px)}.b:active{transform:none}
.b:hover svg,.ic:hover svg{animation:pop .45s ease-in-out}@keyframes pop{40%{transform:scale(.75)}70%{transform:scale(1.22)}}
.b.t{min-height:34px;font-size:13px;background:none;border-color:transparent;color:var(--muted)}
.b.t:hover{color:var(--fg);background:var(--soft)}
.b[disabled],.ic[disabled]{opacity:.5;pointer-events:none}
.b.s{min-height:46px;font-size:15px}
.go small{display:block;margin-top:2px;font-size:12.5px;line-height:1.35;color:var(--muted)}
.min{width:auto;max-width:270px}
.min .body,.min footer,.min .step{display:none}
@media (prefers-reduced-motion:reduce){*,.cat g,header:hover .cat svg{animation:none!important;transition:none!important}}`;

  const ICON = {
    wand: "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 16v4M17 18h4",
    check: "M20 6 9 17l-5-5",
    redo: "M3 12a9 9 0 0 1 15.5-6.2L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.5 6.2L3 16M3 21v-5h5",
    min: "M5 12h14",
    max: "M7 14l5-5 5 5",
    x: "M18 6 6 18M6 6l12 12",
    alert: "M12 8v5M12 16.5v.1M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18",
  };

  const NS = "http://www.w3.org/2000/svg";
  function svg(attrs, d) {
    const s = document.createElementNS(NS, "svg");
    for (const k in attrs) s.setAttribute(k, attrs[k]);
    s.setAttribute("aria-hidden", "true");
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d);
    s.appendChild(p);
    return s;
  }
  const icon = (name, spin) => svg({ viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": 2, "stroke-linecap": "round", "stroke-linejoin": "round", class: spin ? "spin" : "" }, ICON[name]);
  function cat() {
    const s = svg({ viewBox: root.TenetCat.viewBox, fill: "currentColor" }, root.TenetCat.body);
    s.firstChild.setAttribute("transform", root.TenetCat.transform);
    s.firstChild.setAttribute("fill-rule", "evenodd");
    const g = document.createElementNS(NS, "g");
    g.append(s.firstChild);
    s.append(g);
    return s;
  }

  function el(tag, cls, ...kids) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    n.append(...kids.filter((k) => k != null));
    return n;
  }
  function button(cls, tip, run, ...kids) {
    const b = el("button", cls, ...kids);
    b.type = "button";
    b.title = tip;
    if (!b.textContent) b.setAttribute("aria-label", tip);
    b.addEventListener("click", run);
    return b;
  }

  let host, card, state;
  let hidden = false;
  let ui = { min: false, pos: null };
  let theme = {};

  /** Mantém o card inteiro na tela. pos = distância até a direita e a base, para acompanhar a janela. */
  function clamp(pos, size, view, gap = 8) {
    const fit = (v, s, w) => Math.min(Math.max(v, gap), Math.max(gap, w - s - gap));
    return { right: fit(pos.right, size.w, view.w), bottom: fit(pos.bottom, size.h, view.h) };
  }
  function place() {
    if (!card) return;
    const r = card.getBoundingClientRect();
    const p = clamp(ui.pos || { right: 16, bottom: 16 }, { w: r.width, h: r.height }, { w: innerWidth, h: innerHeight });
    card.style.right = p.right + "px";
    card.style.bottom = p.bottom + "px";
  }
  const save = () => chrome.storage.local.set({ card: ui });

  function paint() {
    if (!card) return;
    const light = theme.mode === "light";
    const [a1, a2, afg, onDark, onLight] = ACCENT[theme.accent] || ACCENT.purple;
    card.classList.toggle("light", light);
    card.classList.toggle("dark", !light);
    for (const [k, v] of [["--a1", a1], ["--a2", a2], ["--afg", afg], ["--at", light ? onLight : onDark]]) card.style.setProperty(k, v);
  }

  function mount() {
    host = document.createElement("div");
    host.id = "tenet-card";
    const shadow = host.attachShadow({ mode: "open" });
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(CSS);
    shadow.adoptedStyleSheets = [sheet];
    card = el("section", "card");
    card.setAttribute("aria-label", "TENET");
    shadow.appendChild(card);
    // Teclas e cliques no card não chegam aos atalhos do site.
    for (const t of ["keydown", "keyup", "pointerdown", "mousedown", "click", "focusin"]) host.addEventListener(t, (e) => e.stopPropagation());
    document.documentElement.appendChild(host);
    addEventListener("resize", place);
    paint();
  }

  function draggable(header) {
    header.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || e.target.closest("button")) return;
      const r = card.getBoundingClientRect();
      const from = { x: e.clientX, y: e.clientY, right: innerWidth - r.right, bottom: innerHeight - r.bottom };
      header.setPointerCapture(e.pointerId);
      card.classList.add("drag");
      const move = (m) => {
        ui.pos = clamp({ right: from.right - (m.clientX - from.x), bottom: from.bottom - (m.clientY - from.y) }, { w: r.width, h: r.height }, { w: innerWidth, h: innerHeight });
        place();
      };
      const end = () => {
        card.classList.remove("drag");
        header.removeEventListener("pointermove", move);
        save();
        if (pending) render(state);
      };
      header.addEventListener("pointermove", move);
      header.addEventListener("lostpointercapture", end, { once: true });
    });
  }

  function list(title, items, cls) {
    if (!items.length) return null;
    const ul = el("ul");
    for (const it of items) {
      const li = el("li", "g2 " + cls, button("go", "Ir até esta pergunta", it.go, el("span", "", it.label), it.note ? el("small", "", it.note) : null));
      if (it.redo) {
        const b = button("ic g2", "Escrever outra versão", it.redo, icon("redo", it.working));
        b.disabled = state.busy;
        li.append(b);
      }
      ul.append(li);
    }
    return el("div", "", el("h3", "", title), ul);
  }

  let pending = false;
  function render(s) {
    state = s;
    if (hidden) return;
    if (!card) mount();
    // Redesenhar no meio do arraste soltaria o card da mão.
    pending = card.classList.contains("drag");
    if (pending) return;
    const scroll = card.querySelector(".body")?.scrollTop || 0;
    card.classList.toggle("min", ui.min);
    card.classList.toggle("busy", !!s.busy);

    const header = el(
      "header", "",
      el("div", "cat", cat()),
      el("div", "who", el("b", "", s.title), el("span", "", s.step ? `Vaga ${s.step.pos} de ${s.step.total}, ${s.subtitle}` : s.subtitle)),
      button("ic g2", ui.min ? "Abrir o card" : "Recolher o card", () => { ui.min = !ui.min; save(); render(state); }, icon(ui.min ? "max" : "min")),
      button("ic g2", "Fechar o card nesta página", () => { hidden = true; host.remove(); }, icon("x")),
    );
    header.title = "Arraste para mudar de lugar";
    draggable(header);

    const step = s.step ? el("div", "step", el("i")) : null;
    if (step) step.firstChild.style.width = `${(100 * s.step.pos) / s.step.total}%`;
    const msg = el("div", "msg " + s.tone, icon(s.busy ? "redo" : s.tone === "warn" ? "alert" : s.tone === "done" ? "check" : "wand", s.busy), el("p", "", s.text));
    msg.setAttribute("role", "status");
    const row = (items, cls) =>
      items.length ? el("div", "row", ...items.map((a) => {
        const b = button(`b g2 ${a.primary ? "p" : ""} ${cls}`, a.tip, a.run, a.icon ? icon(a.icon) : null, a.label);
        b.disabled = !!s.busy;
        return b;
      })) : null;
    const actions = [row(s.smart || [], "s"), row(s.main, ""), row(s.more, "t")].filter(Boolean);
    const body = el("div", "body", msg, list("Falta você responder", s.missing, "miss"), list("Feito pela IA, confira", s.review, ""));
    card.replaceChildren(...[header, step, body, el("footer", "", ...actions)].filter(Boolean));
    body.scrollTop = scroll;
    place();
  }

  if (typeof chrome !== "undefined" && chrome.storage) {
    chrome.storage.local.get(["card", "theme"]).then((v) => {
      ui = { ...ui, ...(v.card || {}) };
      theme = v.theme || {};
      paint();
      if (state) render(state);
    });
    chrome.storage.onChanged.addListener((c) => {
      if (c.theme) {
        theme = c.theme.newValue || {};
        paint();
      }
    });
  }

  root.TenetCard = { render, clamp, show: () => { if (hidden) { hidden = false; card = null; } } };
  if (typeof module !== "undefined" && module.exports) module.exports = root.TenetCard;
})(globalThis);
