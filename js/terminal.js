/* MERIDIAN-26 — the page: typing, output, history keys, Tab, boot animation, saving.
   SECURITY: everything is printed with textContent. This file never uses innerHTML,
   so text like <script>alert(1)</script> is shown as characters and never runs. */
(function () {
  "use strict";
  const { Shell } = window.Meridian;
  const STORE = "meridian26";
  const BOOTED = "meridian26-booted";
  const MAX_SCREEN_LINES = 3000; // older lines are removed so the page stays fast

  const $output = document.getElementById("output");
  const $screen = document.getElementById("screen");
  const $form = document.getElementById("input-line");
  const $input = document.getElementById("cmd");
  const $user = document.querySelector(".prompt__user");
  const $cwd = document.querySelector(".prompt__cwd");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- saving (wrapped: storage can be blocked or full) ---------- */
  function load() {
    try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch (e) { return {}; }
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(shell)); } catch (e) { /* the game still works, it just won't remember */ }
  }

  let shell;
  try { shell = new Shell(load()); } catch (e) { shell = new Shell(); } // broken save → fresh hotel

  /* ---------- printing ---------- */
  function lineEl(line) {
    const div = document.createElement("div");
    div.className = "line" + (line.cls ? " " + line.cls : "");
    if (line.parts) {
      // parts are joined with two spaces, unless the line says otherwise (help rows, the calendar)
      const sep = line.cls === "help-row" ? "" : line.sep !== undefined ? line.sep : "  ";
      line.parts.forEach((p, i) => {
        if (i && sep) div.appendChild(document.createTextNode(sep));
        const span = document.createElement("span");
        if (p.cls) span.className = p.cls;
        span.textContent = p.text;        // text, never HTML
        div.appendChild(span);
      });
    } else {
      div.textContent = line.text || " "; // keep empty lines visible
    }
    return div;
  }
  function print(line) {
    $output.appendChild(lineEl(line));
    trimScreen();
    scrollDown();
  }
  function trimScreen() {
    while ($output.childElementCount > MAX_SCREEN_LINES) $output.firstElementChild.remove();
  }
  function scrollDown() { $screen.scrollTop = $screen.scrollHeight; }

  function echoCommand(text) {
    const div = document.createElement("div");
    div.className = "line cmd-echo";
    const p = document.createElement("span");
    p.className = "prompt";
    p.textContent = `${$user.textContent}:${$cwd.textContent}$ `;
    const c = document.createElement("span");
    c.textContent = text.length > 300 ? text.slice(0, 300) + ` … (${text.length.toLocaleString("en")} characters)` : text;
    div.append(p, c);
    $output.appendChild(div);
    trimScreen();
  }

  const wait = (ms) => new Promise((r) => setTimeout(r, reduceMotion ? 0 : ms));
  let busy = false;
  let skip = false;

  async function printSlow(lines, delay) {
    busy = true;
    skip = false;
    for (const l of lines) {
      print(l);
      if (!skip) await wait(delay);
    }
    busy = false;
  }

  function updatePrompt() {
    const p = shell.prompt();
    $user.textContent = p.user;
    $cwd.textContent = p.cwd;
  }

  function applyTheme(name) {
    document.documentElement.dataset.theme = name;
    document.querySelectorAll("[data-theme-btn]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.themeBtn === name));
  }
  // crt on|off: CSS turns the flicker and stripes off with [data-crt="off"]
  function applyCrt() { document.documentElement.dataset.crt = shell.state.crt === false ? "off" : "on"; }

  /* ---------- effects: matrix and rain on a <canvas> over the screen ----------
     The command only returns { effect: { name, ms, hint, fallback } }; drawing is here.
     Any key or click stops it. With prefers-reduced-motion: one line of text instead. */
  let stopEffect = null;
  const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  function runEffect(effect) {
    if (stopEffect) stopEffect();
    if (reduceMotion) { print({ text: effect.fallback, cls: "dim" }); return; }
    print({ text: effect.hint, cls: "dim" });
    const rect = $screen.getBoundingClientRect();
    const canvas = document.createElement("canvas");
    canvas.className = "effect";
    canvas.setAttribute("aria-hidden", "true");
    Object.assign(canvas.style, { left: rect.left + "px", top: rect.top + "px", width: rect.width + "px", height: rect.height + "px" });
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    document.body.appendChild(canvas);
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    const colors = { bg: cssVar("--bg"), fg: cssVar("--fg"), accent: cssVar("--accent") };
    const draw = (effect.name === "matrix" ? matrixPainter : rainPainter)(ctx, rect.width, rect.height, colors);

    let raf = 0;
    const start = performance.now();
    const frame = (t) => {
      if (t - start > effect.ms) { stop(); return; }
      draw(t);
      raf = requestAnimationFrame(frame);
    };
    // capture phase: the key that stops the effect is not typed and does not run anything
    const onKey = (e) => { e.preventDefault(); e.stopPropagation(); stop(); };
    const onPointer = () => stop();
    function stop() {
      cancelAnimationFrame(raf);
      canvas.remove();
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPointer, true);
      stopEffect = null;
      $input.focus({ preventScroll: true });
    }
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPointer, true);
    stopEffect = stop;
    raf = requestAnimationFrame(frame);
  }

  function matrixPainter(ctx, w, h, c) {
    const size = 16;
    const glyphs = "MERIDIAN1926ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿ0123456789#$%";
    const drops = Array.from({ length: Math.ceil(w / size) }, () => -Math.floor(Math.random() * 40));
    let last = 0;
    ctx.font = `${size}px "IBM Plex Mono", monospace`;
    return (t) => {
      if (t - last < 50) return;        // about 20 frames a second is enough for falling letters
      last = t;
      ctx.globalAlpha = 0.14;           // paint the background lightly: old letters fade into trails
      ctx.fillStyle = c.bg;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
      drops.forEach((y, i) => {
        if (y >= 0) {
          ctx.fillStyle = Math.random() < 0.1 ? c.accent : c.fg;
          ctx.fillText(glyphs[Math.floor(Math.random() * glyphs.length)], i * size, y * size);
        }
        drops[i] = y * size > h && Math.random() > 0.96 ? 0 : y + 1;
      });
    };
  }

  function rainPainter(ctx, w, h, c) {
    const drops = Array.from({ length: Math.round(w / 7) }, () => ({ x: Math.random() * w, y: Math.random() * h, len: 8 + Math.random() * 16, v: 6 + Math.random() * 8 }));
    let last = 0;
    return (t) => {
      const step = last ? Math.min((t - last) / 16, 3) : 1; // same speed on 60 Hz and 120 Hz screens
      last = t;
      ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = 0.18;           // a little "wet glass" over the text
      ctx.fillStyle = c.bg;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 0.7;
      ctx.strokeStyle = c.fg;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (const d of drops) {
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - d.len * 0.25, d.y + d.len);
        d.y += d.v * step;
        d.x -= d.v * 0.25 * step;
        if (d.y > h) { d.y = -d.len; d.x = Math.random() * (w + 40); }
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    };
  }

  /* ---------- sound on: typewriter clicks made with the Web Audio API (no sound files) ---------- */
  let audio = null;
  let noise = null;
  function typeSound(kind) {
    if (!shell.state.sound) return;
    try {
      if (!audio) {
        audio = new (window.AudioContext || window.webkitAudioContext)();
        // 30 ms of fading white noise = one key hitting the paper
        noise = audio.createBuffer(1, Math.floor(audio.sampleRate * 0.03), audio.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
      }
      if (audio.state === "suspended") audio.resume();
      const t = audio.currentTime;
      const gain = audio.createGain();
      gain.connect(audio.destination);
      if (kind === "bell") {             // Enter: the little bell at the end of the line
        const osc = audio.createOscillator();
        osc.type = "sine";
        osc.frequency.value = 1760;
        gain.gain.setValueAtTime(0.12, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
        osc.connect(gain);
        osc.start(t);
        osc.stop(t + 0.6);
      } else {
        const src = audio.createBufferSource();
        src.buffer = noise;
        const filter = audio.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = 1800 + Math.random() * 1600; // every key sounds a bit different
        gain.gain.value = 0.5;
        src.connect(filter);
        filter.connect(gain);
        src.start(t);
      }
    } catch (e) { /* no audio on this device: typing still works */ }
  }

  /* ---------- running a command ---------- */
  async function submit(text) {
    echoCommand(text);
    const result = shell.run(text);
    historyIndex = shell.history.items.length;
    draft = "";
    if (result.clear) $output.textContent = "";
    if (result.theme) applyTheme(result.theme);
    applyCrt();
    updatePrompt();
    save();
    if (result.slow) await printSlow(result.lines, result.slow);
    else result.lines.forEach(print);
    scrollDown();
    if (result.effect) runEffect(result.effect);
  }

  $form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (busy) { skip = true; return; }
    const text = $input.value;
    $input.value = "";
    submit(text);
  });

  /* ---------- keys: history, Tab, Ctrl+L, Ctrl+C ---------- */
  let historyIndex = shell.history.items.length;
  let draft = "";

  function setInput(value) {
    $input.value = value;
    requestAnimationFrame(() => $input.setSelectionRange(value.length, value.length));
  }

  $input.addEventListener("keydown", (e) => {
    const items = shell.history.items;
    if (e.key === "ArrowUp") {
      e.preventDefault();
      if (!items.length) return;
      if (historyIndex === items.length) draft = $input.value; // keep what was half typed
      historyIndex = Math.max(0, historyIndex - 1);
      setInput(items[historyIndex]);
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      if (historyIndex >= items.length) return;
      historyIndex += 1;
      setInput(historyIndex === items.length ? draft : items[historyIndex]);
    } else if (e.key === "Tab") {
      e.preventDefault();
      const { line, options } = shell.complete($input.value);
      setInput(line);
      if (options.length > 1) {
        echoCommand($input.value);
        print({ parts: options.map((o) => ({ text: o, cls: o.endsWith("/") ? "dir" : "" })) });
      }
    } else if (e.key.toLowerCase() === "l" && e.ctrlKey) {
      e.preventDefault();
      $output.textContent = "";
    } else if (e.key.toLowerCase() === "c" && e.ctrlKey && !window.getSelection().toString()) {
      e.preventDefault();
      echoCommand($input.value + "^C");
      $input.value = "";
      historyIndex = items.length;
    }
  });

  // sound on: a click for every typed key, a bell for Enter
  $input.addEventListener("keydown", (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey) return;
    if (e.key === "Enter") typeSound("bell");
    else if (e.key.length === 1 || e.key === "Backspace") typeSound("key");
  });

  // Click anywhere on the screen to type (but let people select and copy text)
  $screen.addEventListener("mouseup", () => {
    if (!window.getSelection().toString()) $input.focus({ preventScroll: true });
  });

  document.querySelectorAll("[data-theme-btn]").forEach((b) => b.addEventListener("click", () => {
    submit("theme " + b.dataset.themeBtn);
    $input.focus();
  }));

  /* ---------- Commands panel ----------
     The list is built from HELP / HELP_GROUPS in commands.js, so it always matches
     the help command. Built with createElement + textContent only (no innerHTML). */
  const { HELP, HELP_GROUPS } = window.Meridian;
  const PANEL_KEY = "meridian26-panel";
  const $panel = document.getElementById("cmd-panel");
  const $panelList = document.getElementById("cmd-panel-list");
  const $panelToggle = document.getElementById("panel-toggle");
  const $panelClose = document.getElementById("panel-close");
  const phone = window.matchMedia("(max-width: 700px)");

  function buildPanel() {
    HELP_GROUPS.forEach((group) => {
      const section = document.createElement("section");
      section.className = "cmd-panel__group";
      const h = document.createElement("h3");
      h.textContent = group.title;
      const ul = document.createElement("ul");
      group.names.forEach((name) => {
        const [usage, desc] = HELP[name];
        const li = document.createElement("li");
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "cmd-panel__cmd";
        btn.dataset.cmd = name;
        // a space after the name when the command takes arguments, ready to type them
        btn.dataset.insert = usage.length > name.length ? name + " " : name;
        btn.title = "Click: type " + name + " · Double-click: run it";
        const u = document.createElement("span");
        u.className = "cmd-panel__usage";
        u.textContent = usage;
        const d = document.createElement("span");
        d.className = "cmd-panel__desc";
        d.textContent = desc;
        btn.append(u, d);
        li.appendChild(btn);
        ul.appendChild(li);
      });
      section.append(h, ul);
      $panelList.appendChild(section);
    });
  }

  function setPanel(open, { focus = false } = {}) {
    $panel.hidden = !open;
    $panelToggle.setAttribute("aria-expanded", String(open));
    try { localStorage.setItem(PANEL_KEY, open ? "1" : "0"); } catch (e) { /* only the choice is not remembered */ }
    if (open && focus) $panel.querySelector(".cmd-panel__cmd").focus();
  }

  buildPanel();
  let panelOpen = false;
  try { panelOpen = localStorage.getItem(PANEL_KEY) === "1"; } catch (e) { /* ignore */ }
  setPanel(panelOpen);

  $panelToggle.addEventListener("click", () => setPanel($panel.hidden, { focus: true }));
  $panelClose.addEventListener("click", () => { setPanel(false); $panelToggle.focus(); });

  // Click (or Enter on the focused button): put the command in the input line, do not run it
  $panelList.addEventListener("click", (e) => {
    const btn = e.target.closest(".cmd-panel__cmd");
    if (!btn) return;
    setInput(btn.dataset.insert);
    historyIndex = shell.history.items.length;
    if (phone.matches) setPanel(false); // on a phone the drawer covers the input line
    $input.focus({ preventScroll: true });
  });

  // Double-click: run the command right away (not during the boot animation or slow output)
  $panelList.addEventListener("dblclick", (e) => {
    const btn = e.target.closest(".cmd-panel__cmd");
    if (!btn || busy || $form.hidden) return;
    $input.value = "";
    submit(btn.dataset.cmd);
    $input.focus({ preventScroll: true });
  });

  // Escape closes the panel; if the focus was inside it, it goes back to the Commands button
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || $panel.hidden) return;
    const inside = $panel.contains(document.activeElement);
    setPanel(false);
    if (inside) $panelToggle.focus();
  });

  /* ---------- boot ---------- */
  const LOGO = [
    "  ╔╦╗ ╔═╗ ╦═╗ ╦ ╔╦╗ ╦ ╔═╗ ╔╗╔     ╔═╗ ╔═╗",
    "  ║║║ ║╣  ╠╦╝ ║  ║║ ║ ╠═╣ ║║║ ─── ╔═╝ ╠═╗",
    "  ╩ ╩ ╚═╝ ╩╚═ ╩ ═╩╝ ╩ ╩ ╩ ╝╚╝     ╚═╝ ╚═╝",
    "  the booking computer of the Grand Meridian Hotel, est. 1899",
  ];

  async function boot() {
    applyTheme(shell.state.theme);
    applyCrt();
    updatePrompt();
    $form.hidden = true;
    let seen = false;
    try { seen = localStorage.getItem(BOOTED) === "1"; } catch (e) { /* ignore */ }
    const fast = seen || reduceMotion;
    const stop = () => { skip = true; };
    document.addEventListener("keydown", stop, { once: true });
    $screen.addEventListener("click", stop, { once: true });

    if (!fast) {
      await printSlow([
        { text: "GRAND MERIDIAN HOTEL · RECEPTION SYSTEM", cls: "dim" },
        { text: "BIOS v1.26 (c) 1986 Meridian Business Machines", cls: "dim" },
        { text: "" },
      ], 220);
      const mem = lineEl({ text: "Memory test: 0K", cls: "dim" });
      $output.appendChild(mem);
      for (let k = 0; k <= 640 && !skip; k += 32) { mem.textContent = `Memory test: ${k}K`; await wait(35); }
      mem.textContent = "Memory test: 640K OK";
      await printSlow([
        { text: "Loading guest ledger ......... OK", cls: "dim" },
        { text: "Loading room keys ............ 1 missing", cls: "err" },
        { text: "Checking night porter ........ ON DUTY", cls: "dim" },
        { text: "" },
      ], 260);
    }
    await printSlow(LOGO.map((t) => ({ text: t, cls: "art logo" })), fast ? 0 : 90);
    const n = shell.history.items.length;
    [
      { text: "" },
      { text: seen ? "Welcome back, guest. The porter remembers you." : "Good evening, guest. You are the first visitor in a hundred years.", cls: "accent" },
      { text: "Type help to see the commands, or quest to begin. Try: cat readme.txt" },
      n ? { text: `(${n} commands in your history: press ↑ to see them)`, cls: "dim" } : null,
      { text: "" },
    ].filter(Boolean).forEach(print);
    document.removeEventListener("keydown", stop);
    try { localStorage.setItem(BOOTED, "1"); } catch (e) { /* ignore */ }
    $form.hidden = false;
    $input.focus();
  }

  boot();
})();
