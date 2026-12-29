(() => {
  "use strict";

  // ===================== CONFIG & STORAGE =====================
  const LB_KEY = "escape60_retro_lb_v1";
  const DIFFICULTIES = {
    easy:   { label: "EASY",   size: 17, time: 60, keys: 2, boosters: 2, shields: 1, heals: 1, enemies: 1, safeDist: 6, hitTimePenalty: 3, hitScorePenalty: 135, chaserInterval: 0.31, patrolInterval: 0.40, fog: false, ping: false, randomExit: false },
    medium: { label: "MEDIUM", size: 19, time: 70, keys: 3, boosters: 2, shields: 1, heals: 1, enemies: 2, safeDist: 6, hitTimePenalty: 4, hitScorePenalty: 135, chaserInterval: 0.24, patrolInterval: 0.33, fog: false, ping: false, randomExit: false },
    tough:  { label: "TOUGH",  size: 21, time: 80, keys: 4, boosters: 2, shields: 1, heals: 1, enemies: 3, safeDist: 7, hitTimePenalty: 5, hitScorePenalty: 135, chaserInterval: 0.21, patrolInterval: 0.28, fog: true,  ping: true,  randomExit: true  }
  };
  const MAX_HP = 100;
  const WALL_DMG = 5;
  const GUARDIAN_DMG = 30;
  const HEAL_AMOUNT = 35;
  const ORG_EMOJIS = ["🚀", "👾", "🤖", "⚡", "🏆", "🔥", "🛸", "💎", "😎", "🎮"];

  // Custom 16x16-style pixel runners (drawn on canvas — zero OS emojis!)
  const RUNNERS = [
    { id: "neon",    name: "NEON ORB",  primary: "#22f3ff", secondary: "#2d7dff", eye: "#04101c" },
    { id: "bot",     name: "PIXEL BOT", primary: "#34f5a1", secondary: "#1a6e54", eye: "#ffd447" },
    { id: "ufo",     name: "STAR UFO",  primary: "#c084fc", secondary: "#22f3ff", eye: "#070b14" },
    { id: "smile",   name: "ARCADE",    primary: "#ffd447", secondary: "#f59e0b", eye: "#1b1400" },
    { id: "bball",   name: "HOOP BALL", primary: "#ff7838", secondary: "#7c2d12", eye: "#1b0d07" },
    { id: "striker", name: "STRIKER",   primary: "#f1f5f9", secondary: "#1e293b", eye: "#0f172a" },
    { id: "gem",     name: "CYBER GEM", primary: "#ff4f9a", secondary: "#a855f7", eye: "#fff5f9" }
  ];

  // ===================== SOUND SYNTH (Web Audio — Compressor + Noise + Dynamic Music) =====================
  class RetroAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.noiseBuf = null;
      this.enabled = true;
    }
    ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.78;
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 12;
        comp.ratio.value = 6;
        this.master.connect(comp);
        comp.connect(this.ctx.destination);
        // Cached 0.5s white noise buffer for thuds, hits, shield breaks, hi-hats
        const len = Math.floor(this.ctx.sampleRate * 0.5);
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      if (this.ctx && this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    }
    toneAt(freq, dur, type = "square", vol = 0.06, startOffset = 0, slideTo = null, filterHz = 0) {
      if (!this.enabled) return;
      this.ensure();
      if (!this.ctx || !this.master) return;
      const t0 = this.ctx.currentTime + startOffset;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(35, slideTo), t0 + dur);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(vol, t0 + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      if (filterHz > 0) {
        const flt = this.ctx.createBiquadFilter();
        flt.type = "lowpass";
        flt.frequency.setValueAtTime(filterHz, t0);
        osc.connect(flt);
        flt.connect(gain);
      } else {
        osc.connect(gain);
      }
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    }
    noise(dur, vol = 0.07, filterHz = 1200, filterType = "bandpass", startOffset = 0) {
      if (!this.enabled) return;
      this.ensure();
      if (!this.ctx || !this.noiseBuf || !this.master) return;
      const t0 = this.ctx.currentTime + startOffset;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const flt = this.ctx.createBiquadFilter();
      flt.type = filterType;
      flt.frequency.setValueAtTime(filterHz, t0);
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      src.connect(flt);
      flt.connect(gain);
      gain.connect(this.master);
      src.start(t0);
      src.stop(t0 + dur + 0.02);
    }
    step(speedMode = 0) {
      const f = speedMode > 0 ? 460 : speedMode < 0 ? 210 : 320;
      this.toneAt(f, 0.042, "square", 0.03, 0, speedMode > 0 ? 590 : f + 35, 1800);
    }
    bump() {
      this.noise(0.06, 0.11, 260, "lowpass");
      this.toneAt(125, 0.09, "sawtooth", 0.065, 0, 52, 600);
    }
    key() {
      this.toneAt(587, 0.08, "square", 0.065, 0);
      this.toneAt(880, 0.16, "square", 0.07, 0.065);
      this.toneAt(1760, 0.18, "sine", 0.035, 0.07);
    }
    unlock() {
      [523, 659, 784, 1046].forEach((f, i) => this.toneAt(f, i === 3 ? 0.28 : 0.10, "square", 0.06, i * 0.065));
      this.toneAt(1568, 0.30, "sine", 0.035, 0.20);
    }
    ping() { this.toneAt(740, 0.24, "sine", 0.035, 0, 960); }
    tick() { this.toneAt(980, 0.04, "square", 0.03, 0, 720); }
    boost() {
      [440, 554, 659, 880, 1174].forEach((f, i) => this.toneAt(f, 0.09, "triangle", 0.07, i * 0.042, f * 1.15));
    }
    hit() {
      this.noise(0.15, 0.14, 900, "bandpass");
      this.toneAt(200, 0.14, "sawtooth", 0.08, 0, 72);
      this.toneAt(115, 0.18, "sawtooth", 0.07, 0.05, 48);
    }
    shield() {
      this.toneAt(520, 0.10, "sine", 0.07, 0, 780);
      this.toneAt(780, 0.14, "triangle", 0.06, 0.05, 1040);
    }
    shieldBreak() {
      this.noise(0.12, 0.10, 2600, "highpass");
      this.toneAt(820, 0.11, "triangle", 0.08, 0, 240);
    }
    heal() {
      [523, 659, 784, 988].forEach((f, i) => this.toneAt(f, 0.22, "sine", 0.05, i * 0.035));
    }
    respawn() {
      [392, 330, 262, 196].forEach((f, i) => this.toneAt(f, 0.12, "square", 0.06, i * 0.06));
      this.noise(0.12, 0.07, 500, "lowpass", 0.18);
    }
    musicBeat(step, intense, critical = false) {
      if (!this.enabled) return;
      const bass = intense ? [147, 175, 196, 220, 147, 220, 196, 175] : [110, 131, 147, 131];
      const f = bass[step % bass.length];
      this.toneAt(f, intense ? 0.09 : 0.16, "triangle", intense ? 0.036 : 0.024, 0, null, intense ? 1600 : 800);
      if (step % 2 === 1) this.noise(0.028, intense ? 0.024 : 0.015, 6500, "highpass");
      if (intense && step % 4 === 0) this.toneAt(110, 0.09, "sine", 0.06, 0, 42);
      if (intense && step % 2 === 1) this.toneAt(f * 2, 0.055, "square", 0.016, 0, null, 2000);
      if (critical && step % 4 === 0) {
        this.toneAt(58, 0.09, "sine", 0.08, 0, 38);
        this.toneAt(58, 0.08, "sine", 0.06, 0.13, 38);
      }
    }
    win() {
      [523, 659, 784, 1046, 1318].forEach((f, i) => this.toneAt(f, i === 4 ? 0.34 : 0.13, "square", 0.065, i * 0.08));
      this.toneAt(1046, 0.35, "sine", 0.04, 0.32);
    }
    lose() {
      [330, 294, 247, 196].forEach((f, i) => this.toneAt(f, 0.18, "sawtooth", 0.06, i * 0.11, f - 24, 900));
    }
  }
  const sfx = new RetroAudio();

  // ===================== PIXEL SPRITE DRAWER =====================
  function drawRunnerSprite(ctx, runnerId, x, y, size, bob = 0, facing = 1) {
    const r = RUNNERS.find(i => i.id === runnerId) || RUNNERS[0];
    const p = size / 12;
    const px = (gx, gy, w, h, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(x + gx * p), Math.round(y + (gy + bob) * p), Math.ceil(w * p), Math.ceil(h * p));
    };

    // Ground contact shadow
    ctx.fillStyle = "rgba(0,0,0,0.42)";
    ctx.beginPath();
    ctx.ellipse(x + size / 2, y + size * 0.9, size * 0.36, size * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();

    if (runnerId === "bot") {
      px(5, 0, 2, 2, "#ffd447"); // antenna
      px(2, 2, 8, 6, r.primary);
      px(3, 3, 6, 4, "#08121f");
      px(facing >= 0 ? 4 : 3, 4, 2, 2, r.eye);
      px(facing >= 0 ? 7 : 6, 4, 2, 2, r.eye);
      px(3, 8, 6, 3, r.secondary);
      px(3, 11, 2, 1, r.primary);
      px(7, 11, 2, 1, r.primary);
    } else if (runnerId === "ufo") {
      px(4, 2, 4, 3, r.secondary);
      px(5, 3, 2, 1, "#fff");
      px(1, 5, 10, 3, r.primary);
      px(2, 8, 8, 1, "#7e22ce");
      px(2, 6, 2, 1, "#ffd447");
      px(5, 6, 2, 1, "#ffd447");
      px(8, 6, 2, 1, "#ffd447");
    } else if (runnerId === "gem") {
      px(5, 1, 2, 2, "#fff");
      px(3, 3, 6, 2, r.primary);
      px(1, 5, 10, 3, r.primary);
      px(3, 8, 6, 2, r.secondary);
      px(5, 10, 2, 1, r.secondary);
      px(4, 5, 2, 2, "#fff");
    } else if (runnerId === "bball") {
      px(3, 1, 6, 10, r.primary);
      px(1, 3, 10, 6, r.primary);
      px(2, 2, 8, 8, r.primary);
      px(5, 1, 2, 10, r.secondary);
      px(1, 5, 10, 1, r.secondary);
    } else if (runnerId === "striker") {
      px(3, 1, 6, 10, r.primary);
      px(1, 3, 10, 6, r.primary);
      px(2, 2, 8, 8, r.primary);
      px(4, 4, 4, 4, r.secondary);
      px(2, 3, 2, 2, r.secondary);
      px(8, 7, 2, 2, r.secondary);
    } else if (runnerId === "smile") {
      px(3, 1, 6, 10, r.primary);
      px(1, 3, 10, 6, r.primary);
      px(2, 2, 8, 8, r.primary);
      px(3, 4, 6, 2, "#070b14"); // retro sunglasses
      px(4, 8, 4, 1, r.eye);
    } else {
      // neon orb
      px(3, 1, 6, 10, r.secondary);
      px(1, 3, 10, 6, r.secondary);
      px(2, 2, 8, 8, r.primary);
      px(3, 3, 3, 2, "#e8feff");
      px(facing >= 0 ? 6 : 4, 6, 2, 2, r.eye);
    }
  }

  function drawPixelKey(ctx, x, y, size, bob = 0) {
    const p = size / 10;
    const px = (gx, gy, w, h, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(x + gx * p), Math.round(y + (gy + bob) * p), Math.ceil(w * p), Math.ceil(h * p));
    };
    ctx.fillStyle = "rgba(255, 212, 71, 0.25)";
    ctx.beginPath();
    ctx.arc(x + size / 2, y + size / 2 + bob * p, size * 0.48, 0, Math.PI * 2);
    ctx.fill();

    px(2, 2, 4, 4, "#ffd447");
    px(3, 3, 2, 2, "#0b1120");
    px(6, 4, 3, 2, "#ffd447");
    px(7, 6, 1, 2, "#f59e0b");
    px(8, 6, 1, 1, "#f59e0b");
    px(2, 2, 2, 1, "#fff6b3");
  }

  // ===================== MAZE GENERATOR (Recursive Backtracker) =====================
  function generateMaze(size) {
    // size is odd
    const grid = Array.from({ length: size }, () => Array(size).fill(1));
    const dirs = [[0, -2], [2, 0], [0, 2], [-2, 0]];
    const shuffle = arr => {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    };
    function carve(cx, cy) {
      grid[cy][cx] = 0;
      for (const [dx, dy] of shuffle([...dirs])) {
        const nx = cx + dx, ny = cy + dy;
        if (nx > 0 && nx < size - 1 && ny > 0 && ny < size - 1 && grid[ny][nx] === 1) {
          grid[cy + dy / 2][cx + dx / 2] = 0;
          carve(nx, ny);
        }
      }
    }
    carve(1, 1);
    // Extra loops for multiple route combinations
    const loops = Math.floor(size * 0.85);
    for (let i = 0; i < loops; i++) {
      const rx = 2 + Math.floor(Math.random() * (size - 4));
      const ry = 2 + Math.floor(Math.random() * (size - 4));
      if (grid[ry][rx] === 1) {
        const horiz = grid[ry][rx - 1] === 0 && grid[ry][rx + 1] === 0;
        const vert  = grid[ry - 1][rx] === 0 && grid[ry + 1][rx] === 0;
        if (horiz || vert) grid[ry][rx] = 0;
      }
    }
    return grid;
  }

  function randomOpenCell(grid, excludeSet, minDistFrom = null, minDist = 0) {
    const open = [];
    for (let y = 1; y < grid.length - 1; y++) {
      for (let x = 1; x < grid.length - 1; x++) {
        if (grid[y][x] === 0 && !excludeSet.has(`${x},${y}`)) {
          if (minDistFrom) {
            const d = Math.abs(x - minDistFrom.x) + Math.abs(y - minDistFrom.y);
            if (d < minDist) continue;
          }
          open.push({ x, y });
        }
      }
    }
    if (!open.length && minDist > 0) return randomOpenCell(grid, excludeSet, null, 0);
    return open[Math.floor(Math.random() * open.length)] || { x: 1, y: 1 };
  }

  // BFS next step toward target for active chaser guardian
  function bfsNextStep(grid, sx, sy, tx, ty) {
    if (sx === tx && sy === ty) return null;
    const n = grid.length;
    const q = [[sx, sy]];
    const seen = new Set([`${sx},${sy}`]);
    const parent = new Map();
    const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
    while (q.length) {
      const [cx, cy] = q.shift();
      if (cx === tx && cy === ty) break;
      for (const [dx, dy] of dirs) {
        const nx = cx + dx, ny = cy + dy;
        const key = `${nx},${ny}`;
        if (nx > 0 && nx < n - 1 && ny > 0 && ny < n - 1 && grid[ny][nx] === 0 && !seen.has(key)) {
          seen.add(key);
          parent.set(key, [cx, cy]);
          q.push([nx, ny]);
        }
      }
    }
    const tKey = `${tx},${ty}`;
    if (!parent.has(tKey)) return null;
    let cur = [tx, ty];
    let prev = parent.get(tKey);
    while (prev && !(prev[0] === sx && prev[1] === sy)) {
      cur = prev;
      prev = parent.get(`${cur[0]},${cur[1]}`);
    }
    return [cur[0] - sx, cur[1] - sy];
  }

  // ===================== STATE =====================
  const state = {
    view: "home",
    runner: "neon",
    nickname: "RUNNER",
    diff: "easy",
    runCount: 0,
    lbFilter: "all",
    paused: false,
    active: false,
    // Game entities
    grid: [],
    size: 15,
    player: { x: 1, y: 1, rx: 1, ry: 1, facing: 1 },
    exit: { x: 13, y: 13 },
    keys: [],
    boosters: [],
    shields: [],
    heals: [],
    enemies: [],
    hasShield: false,
    hp: MAX_HP,
    wallDmgCooldown: 0,
    hitPenaltyScore: 0,
    invulnTimer: 0,
    speedBuffTimer: 0,
    speedDebuffTimer: 0,
    musicTimer: 0,
    musicStep: 0,
    keysCollected: 0,
    moves: 0,
    timeLeft: 60,
    totalElapsed: 0,
    lastSecondInt: 60,
    trail: [], // breadcrumb footprints
    particles: [],
    popups: [],
    pings: [],
    pingTimer: 0,
    shake: 0,
    // Input buffering
    moveCooldown: 0,
    inputBuffer: null,
    heldDir: null
  };

  // ===================== DOM REFS =====================
  const $ = id => document.getElementById(id);
  const views = {
    home: $("view-home"),
    setup: $("view-setup"),
    play: $("view-play"),
    result: $("view-result"),
    leaderboard: $("view-leaderboard")
  };
  const canvas = $("game-canvas");
  const ctx = canvas.getContext("2d");
  const heroCanvas = $("hero-canvas");
  const hctx = heroCanvas.getContext("2d");

  let toastTimer = null;
  function showToast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 1800);
  }

  // ===================== NAVIGATION & HASH ROUTING =====================
  function setView(name, updateHash = true) {
    state.view = name;
    Object.entries(views).forEach(([k, el]) => el.classList.toggle("active", k === name));
    if (name !== "play") {
      state.active = false;
      state.paused = false;
      $("pause-overlay").classList.add("hidden");
      $("btn-pause").textContent = "⏸ PAUSE";
      $("vignette").classList.remove("danger");
    }
    if (name === "leaderboard") renderLeaderboard();
    setFlipped(false); // home always opens on its front side
    if (updateHash) {
      const targetHash = `#${name}`;
      if (location.hash !== targetHash) history.pushState(null, "", targetHash);
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  // ===================== HOME PAGE FLIP =====================
  function setFlipped(flipped) {
    $("flip-card").classList.toggle("flipped", flipped);
    $("flip-front").inert = flipped;   // hidden side can't be clicked or tabbed to
    $("flip-back").inert = !flipped;
  }
  const isFlipped = () => $("flip-card").classList.contains("flipped");

  // Clicking empty space on the home page flips it; buttons and links work as usual
  views.home.addEventListener("click", e => {
    if (e.target.closest("a, button")) return;
    setFlipped(!isFlipped());
  });
  $("btn-flip").addEventListener("click", () => setFlipped(true));
  $("btn-flip-back").addEventListener("click", () => setFlipped(false));

  window.addEventListener("hashchange", () => {
    const h = (location.hash || "#home").slice(1);
    if (h === "leaderboard" || h === "setup" || h === "home") {
      setView(h, false);
    } else if (h === "play" && state.grid.length) {
      setView("play", false);
    } else {
      setView("home", false);
    }
  });

  // ===================== AUDIO & CRT SYNC =====================
  function syncAudioUI() {
    $("btn-sound").setAttribute("aria-pressed", String(sfx.enabled));
    $("sound-icon").textContent = sfx.enabled ? "♪" : "✕";
    $("btn-setup-sound").setAttribute("aria-pressed", String(sfx.enabled));
    $("btn-setup-sound").textContent = sfx.enabled ? "SFX: ON" : "SFX: OFF";
  }
  function toggleSound() {
    sfx.enabled = !sfx.enabled;
    syncAudioUI();
    showToast(sfx.enabled ? "Sound enabled" : "Sound muted");
    if (sfx.enabled) sfx.step();
  }
  $("btn-sound").addEventListener("click", toggleSound);
  $("btn-setup-sound").addEventListener("click", toggleSound);

  $("btn-crt").addEventListener("click", () => {
    const on = document.body.classList.toggle("crt-on");
    $("btn-crt").setAttribute("aria-pressed", String(on));
    showToast(on ? "CRT Scanlines ON" : "CRT Scanlines OFF");
  });

  // ===================== HOME / MODAL / SETUP =====================
  $("brand-home").addEventListener("click", e => {
    e.preventDefault();
    if (state.view === "home") setFlipped(!isFlipped()); // already home: flip it
    else setView("home");
  });
  $("btn-play-home").addEventListener("click", () => setView("setup"));
  $("btn-lb-play").addEventListener("click", () => setView("setup"));
  $("btn-change-setup").addEventListener("click", () => setView("setup"));

  const modalHow = $("modal-how");
  $("btn-how-home").addEventListener("click", () => modalHow.classList.remove("hidden"));
  $("btn-close-how").addEventListener("click", () => modalHow.classList.add("hidden"));
  $("modal-how-bg").addEventListener("click", () => modalHow.classList.add("hidden"));
  $("btn-how-play").addEventListener("click", () => {
    modalHow.classList.add("hidden");
    setView("setup");
  });

  // Build runner cards with pixel canvases
  function buildRunnerGrid() {
    const grid = $("runner-grid");
    grid.innerHTML = "";
    RUNNERS.forEach(r => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "runner-card" + (state.runner === r.id ? " selected" : "");
      const c = document.createElement("canvas");
      c.width = 48; c.height = 48;
      drawRunnerSprite(c.getContext("2d"), r.id, 4, 4, 40, 0, 1);
      const sp = document.createElement("span");
      sp.textContent = r.name;
      btn.append(c, sp);
      btn.addEventListener("click", () => {
        state.runner = r.id;
        document.querySelectorAll(".runner-card").forEach(el => el.classList.remove("selected"));
        btn.classList.add("selected");
        sfx.step();
      });
      grid.appendChild(btn);
    });
  }
  buildRunnerGrid();

  document.querySelectorAll(".diff-card").forEach(card => {
    card.addEventListener("click", () => {
      state.diff = card.dataset.diff;
      document.querySelectorAll(".diff-card").forEach(el => el.classList.remove("selected"));
      card.classList.add("selected");
      sfx.step();
    });
  });

  $("btn-start-run").addEventListener("click", () => {
    const raw = $("nickname").value.trim() || "PIXEL_RUNNER";
    const hint = $("nickname-hint");
    if (!/^[A-Za-z0-9_-]{3,16}$/.test(raw)) {
      hint.textContent = "Use 3–16 letters, numbers, _ or - (no spaces).";
      hint.classList.add("err");
      sfx.bump();
      return;
    }
    hint.textContent = "3–16 chars: letters, numbers, _ or -";
    hint.classList.remove("err");
    state.nickname = raw.toUpperCase();
    startRun();
  });

  // ===================== START & END RUN =====================
  function startRun() {
    const cfg = DIFFICULTIES[state.diff];
    state.runCount += 1;
    state.size = cfg.size;
    state.grid = generateMaze(cfg.size);
    state.player = { x: 1, y: 1, rx: 1, ry: 1, facing: 1 };
    if (cfg.randomExit) {
      state.exit = randomOpenCell(state.grid, new Set(["1,1"]), { x: 1, y: 1 }, Math.floor(cfg.size * 0.65));
    } else {
      state.exit = { x: cfg.size - 2, y: cfg.size - 2 };
    }
    const used = new Set(["1,1", `${state.exit.x},${state.exit.y}`]);
    state.keys = [];
    for (let i = 0; i < cfg.keys; i++) {
      const cell = randomOpenCell(state.grid, used, { x: 1, y: 1 }, 6);
      used.add(`${cell.x},${cell.y}`);
      state.keys.push({ ...cell, collected: false });
    }
    state.boosters = [];
    for (let i = 0; i < cfg.boosters; i++) {
      const cell = randomOpenCell(state.grid, used, { x: 1, y: 1 }, 3);
      used.add(`${cell.x},${cell.y}`);
      state.boosters.push({ ...cell, collected: false });
    }
    state.shields = [];
    for (let i = 0; i < cfg.shields; i++) {
      const cell = randomOpenCell(state.grid, used, { x: 1, y: 1 }, 4);
      used.add(`${cell.x},${cell.y}`);
      state.shields.push({ ...cell, collected: false });
    }
    state.heals = [];
    for (let i = 0; i < cfg.heals; i++) {
      const cell = randomOpenCell(state.grid, used, { x: 1, y: 1 }, 4);
      used.add(`${cell.x},${cell.y}`);
      state.heals.push({ ...cell, collected: false });
    }
    state.enemies = [];
    for (let i = 0; i < cfg.enemies; i++) {
      const cell = randomOpenCell(state.grid, used, { x: 1, y: 1 }, cfg.safeDist);
      used.add(`${cell.x},${cell.y}`);
      const isChaser = i === 0;
      state.enemies.push({
        ...cell,
        rx: cell.x,
        ry: cell.y,
        dir: [1, 0],
        moveTimer: 0.45 + Math.random() * 0.25,
        interval: isChaser ? cfg.chaserInterval : cfg.patrolInterval,
        role: isChaser ? "chaser" : "patrol",
        mode: isChaser ? "alert" : "patrol",
        active: true,
        cooldown: 0
      });
    }
    state.hasShield = false;
    state.hp = MAX_HP;
    state.wallDmgCooldown = 0;
    state.hitPenaltyScore = 0;
    state.invulnTimer = 0;
    state.speedBuffTimer = 0;
    state.speedDebuffTimer = 0;
    state.musicTimer = 0;
    state.musicStep = 0;
    state.keysCollected = 0;
    state.moves = 0;
    state.timeLeft = cfg.time;
    state.totalElapsed = 0;
    state.lastSecondInt = cfg.time;
    state.trail = [{ x: 1, y: 1, age: 0 }];
    state.particles = [];
    state.popups = [];
    state.pings = [];
    state.pingTimer = 0.6;
    state.shake = 0;
    state.moveCooldown = 0;
    state.inputBuffer = null;
    state.heldDir = null;
    state.paused = false;
    state.active = true;
    $("pause-overlay").classList.add("hidden");
    $("btn-pause").textContent = "⏸ PAUSE";

    // Update HUD
    $("hud-diff").textContent = cfg.label;
    $("hud-name").textContent = state.nickname;
    $("hud-run-id").textContent = `RUN #${String(state.runCount).padStart(3, "0")}`;
    $("legend-ping").classList.toggle("hidden", !cfg.ping);
    $("side-objective").textContent = cfg.fog
      ? `Tough mode! Find ${cfg.keys} keys in low light (${cfg.time}.0s). The gate stays hidden until all keys are collected.`
      : `Collect ${cfg.keys} golden key${cfg.keys > 1 ? "s" : ""} to spawn the exit portal before ${cfg.time}.0s runs out!`;

    const hc = $("hud-avatar").getContext("2d");
    hc.clearRect(0, 0, 32, 32);
    drawRunnerSprite(hc, state.runner, 2, 2, 28, 0, 1);

    updateHUD();
    setView("play");
    sfx.ensure();
  }

  function updateHUD() {
    const cfg = DIFFICULTIES[state.diff];
    const tEl = $("hud-time");
    tEl.textContent = `${Math.max(0, state.timeLeft).toFixed(1)}s`;
    const isLow = state.timeLeft <= 10.0;
    const isWarn = !isLow && state.timeLeft <= 20.0;
    tEl.className = "hud-value " + (isLow ? "time-low" : isWarn ? "time-warn" : "time-ok");
    $("vignette").classList.toggle("danger", state.active && !state.paused && isLow);

    $("hud-moves").textContent = String(state.moves).padStart(3, "0");
    $("hud-keys").textContent = `${state.keysCollected}/${cfg.keys}`;

    const hpFill = $("hud-hp-fill");
    const hpPct = Math.max(0, Math.min(100, (state.hp / MAX_HP) * 100));
    hpFill.style.width = `${hpPct}%`;
    hpFill.className = "hp-fill" + (hpPct <= 35 ? " low" : hpPct <= 65 ? " warn" : "");
    $("hud-hp-text").textContent = String(Math.max(0, Math.round(state.hp)));

    $("hud-shield-status").classList.toggle("hidden", !state.hasShield);

    const speedPill = $("hud-speed-status");
    if (state.speedBuffTimer > 0) {
      speedPill.textContent = `BOOST ${state.speedBuffTimer.toFixed(1)}s`;
      speedPill.className = "speed-pill boost";
    } else if (state.speedDebuffTimer > 0) {
      speedPill.textContent = `SLOW ${state.speedDebuffTimer.toFixed(1)}s`;
      speedPill.className = "speed-pill slow";
    } else {
      speedPill.className = "speed-pill hidden";
    }

    const exitPill = $("hud-exit-status");
    if (state.keysCollected >= cfg.keys) {
      exitPill.textContent = "EXIT OPEN";
      exitPill.className = "exit-pill open";
      $("side-objective").textContent = "Exit portal is OPEN! Escape before time runs out!";
    } else {
      exitPill.textContent = "GATE HIDDEN";
      exitPill.className = "exit-pill locked";
    }
  }

  function finishRun(won) {
    state.active = false;
    $("vignette").classList.remove("danger");
    const cfg = DIFFICULTIES[state.diff];
    const timeTaken = Math.max(0.1, state.totalElapsed);
    const score = won
      ? Math.max(0, Math.round(1000 + Math.max(0, state.timeLeft) * 20 - state.moves * 3 - state.hitPenaltyScore + (state.diff === "tough" ? 400 : state.diff === "medium" ? 200 : 0)))
      : 0;

    $("result-badge").textContent = `${cfg.label} · ${won ? "ESCAPED" : "TIME EXPIRED"}`;
    $("result-title").innerHTML = won ? 'ESCAPED<span class="accent-cyan">!</span>' : 'TIME IS UP<span class="accent-gold">.</span>';
    $("result-sub").textContent = won
      ? "Portal reached! Your run was saved to the local leaderboard."
      : "Only successful escapes qualify for the leaderboard.";
    $("res-time").textContent = won ? `${timeTaken.toFixed(1)}s` : `${cfg.time.toFixed(1)}s`;
    $("res-moves").textContent = String(state.moves).padStart(3, "0");
    $("res-score").textContent = won ? String(score) : "—";

    const rs = $("result-sprite").getContext("2d");
    rs.clearRect(0, 0, 64, 64);
    drawRunnerSprite(rs, state.runner, 8, 8, 48, 0, 1);

    if (won) {
      sfx.win();
      saveLeaderboardEntry({
        player: state.nickname,
        mode: state.diff,
        time: Number(timeTaken.toFixed(1)),
        moves: state.moves,
        score
      });
    } else {
      sfx.lose();
    }
    setView("result");
  }

  $("btn-play-again").addEventListener("click", () => startRun());

  // Pause & Quit confirmation
  function togglePause() {
    if (!state.active) return;
    state.paused = !state.paused;
    state.heldDir = null;
    state.inputBuffer = null;
    $("pause-overlay").classList.toggle("hidden", !state.paused);
    $("btn-pause").textContent = state.paused ? "▶ RESUME" : "⏸ PAUSE";
  }
  window.addEventListener("blur", () => { state.heldDir = null; state.inputBuffer = null; });
  document.addEventListener("visibilitychange", () => { if (document.hidden) { state.heldDir = null; state.inputBuffer = null; } });
  $("btn-pause").addEventListener("click", togglePause);
  $("btn-resume").addEventListener("click", togglePause);
  $("btn-quit").addEventListener("click", () => {
    state.active = false;
    state.paused = false;
    $("pause-overlay").classList.add("hidden");
    $("btn-pause").textContent = "⏸ PAUSE";
    setView("home");
  });
  $("btn-quit-confirm").addEventListener("click", () => {
    state.active = false;
    state.paused = false;
    $("pause-overlay").classList.add("hidden");
    setView("home");
  });

  // ===================== PARTICLES & POPUPS =====================
  function spawnBurst(gx, gy, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = 1.2 + Math.random() * 2.6;
      state.particles.push({
        gx: gx + 0.5, gy: gy + 0.5,
        vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd,
        life: 0.45 + Math.random() * 0.25,
        maxLife: 0.7,
        color,
        size: 3 + Math.random() * 3
      });
    }
  }
  function spawnPopup(gx, gy, text, color) {
    state.popups.push({ gx: gx + 0.5, gy: gy + 0.2, text, color, life: 1.0 });
  }

  // ===================== MOVEMENT & INPUT BUFFERING =====================
  const DIRS = {
    up:    [0, -1],
    down:  [0,  1],
    left:  [-1, 0],
    right: [1,  0]
  };

  function respawnPlayer() {
    const cfg = DIFFICULTIES[state.diff];
    state.hp = MAX_HP;
    state.invulnTimer = 2.0;
    state.speedDebuffTimer = 0;
    state.wallDmgCooldown = 0;
    state.player.x = 1;
    state.player.y = 1;
    state.player.rx = 1;
    state.player.ry = 1;
    state.heldDir = null;
    state.inputBuffer = null;
    // Push any guardian too close to start back to a safe tile
    const exclude = new Set(["1,1", `${state.exit.x},${state.exit.y}`]);
    for (const en of state.enemies) {
      const dist = Math.abs(en.x - 1) + Math.abs(en.y - 1);
      if (dist < 5) {
        const safe = randomOpenCell(state.grid, exclude, { x: 1, y: 1 }, Math.max(5, cfg.safeDist - 1));
        en.x = safe.x; en.y = safe.y; en.rx = safe.x; en.ry = safe.y;
        en.cooldown = 1.6;
        exclude.add(`${safe.x},${safe.y}`);
      }
    }
    spawnBurst(1, 1, "#ffd447", 22);
    spawnPopup(1, 1, "RESPAWN!", "#ffd447");
    sfx.respawn();
  }

  function applyGuardianHit(en) {
    if (state.invulnTimer > 0) return;
    en.cooldown = 1.6;
    state.invulnTimer = 1.2;

    // Shield blocks 1 full hit with zero penalty!
    if (state.hasShield) {
      state.hasShield = false;
      state.shake = 0.14;
      spawnBurst(state.player.x, state.player.y, "#34f5a1", 18);
      spawnPopup(state.player.x, state.player.y, "BLOCKED!", "#34f5a1");
      sfx.shieldBreak();
      updateHUD();
      return;
    }

    const cfg = DIFFICULTIES[state.diff];
    state.hp = Math.max(0, state.hp - GUARDIAN_DMG);
    state.timeLeft = Math.max(0, state.timeLeft - cfg.hitTimePenalty);
    state.hitPenaltyScore += cfg.hitScorePenalty;
    state.speedDebuffTimer = 2.4;
    state.speedBuffTimer = 0;
    state.shake = 0.24;
    spawnBurst(state.player.x, state.player.y, "#ff4f6d", 16);

    if (state.hp <= 0) {
      respawnPlayer();
    } else {
      spawnPopup(state.player.x, state.player.y, `-${GUARDIAN_DMG}HP`, "#ff4f6d");
      sfx.hit();
    }
    updateHUD();
  }

  function attemptMove(dirName) {
    if (!state.active || state.paused) return false;
    const d = DIRS[dirName];
    if (!d) return false;
    const [dx, dy] = d;
    if (dx !== 0) state.player.facing = dx;

    const nx = state.player.x + dx;
    const ny = state.player.y + dy;
    if (ny < 0 || ny >= state.size || nx < 0 || nx >= state.size || state.grid[ny][nx] === 1) {
      state.shake = 0.14;
      spawnBurst(state.player.x + dx * 0.35, state.player.y + dy * 0.35, "#ff4f6d", 5);
      sfx.bump();
      if (state.wallDmgCooldown <= 0) {
        state.wallDmgCooldown = 0.28;
        state.hp = Math.max(0, state.hp - WALL_DMG);
        spawnPopup(state.player.x, state.player.y, `-${WALL_DMG}HP`, "#ff9f43");
        if (state.hp <= 0) {
          respawnPlayer();
        }
        updateHUD();
      }
      state.moveCooldown = 0.045;
      return false;
    }

    state.player.x = nx;
    state.player.y = ny;
    state.moves += 1;
    state.trail.push({ x: nx, y: ny, age: 0 });
    if (state.trail.length > 26) state.trail.shift();
    const speedMode = state.speedBuffTimer > 0 ? 1 : state.speedDebuffTimer > 0 ? -1 : 0;
    state.moveCooldown = speedMode > 0 ? 0.068 : speedMode < 0 ? 0.195 : 0.115;
    if (speedMode > 0) spawnBurst(nx, ny, "#38bdf8", 4);
    sfx.step(speedMode);

    // Check booster pickup (+speed for 4s)
    for (const b of state.boosters) {
      if (!b.collected && b.x === nx && b.y === ny) {
        b.collected = true;
        state.speedBuffTimer = 4.0;
        state.speedDebuffTimer = 0;
        spawnBurst(nx, ny, "#38bdf8", 16);
        spawnPopup(nx, ny, "SPEED UP!", "#38bdf8");
        sfx.boost();
      }
    }

    // Check shield booster pickup (blocks 1 hit)
    for (const sh of state.shields) {
      if (!sh.collected && sh.x === nx && sh.y === ny) {
        sh.collected = true;
        state.hasShield = true;
        spawnBurst(nx, ny, "#34f5a1", 16);
        spawnPopup(nx, ny, "SHIELD!", "#34f5a1");
        sfx.shield();
      }
    }

    // Check heal booster pickup (+35 HP)
    for (const hl of state.heals) {
      if (!hl.collected && hl.x === nx && hl.y === ny) {
        hl.collected = true;
        state.hp = Math.min(MAX_HP, state.hp + HEAL_AMOUNT);
        spawnBurst(nx, ny, "#ff6b9d", 16);
        spawnPopup(nx, ny, `+${HEAL_AMOUNT}HP`, "#ff6b9d");
        sfx.heal();
      }
    }

    // Check guardian/enemy hit
    for (const en of state.enemies) {
      if (en.active && en.cooldown <= 0 && en.x === nx && en.y === ny) {
        applyGuardianHit(en);
      }
    }

    // Check key pickup (no time increment — spawns hidden exit gate!)
    const cfg = DIFFICULTIES[state.diff];
    for (const k of state.keys) {
      if (!k.collected && k.x === nx && k.y === ny) {
        k.collected = true;
        state.keysCollected += 1;
        spawnBurst(nx, ny, "#ffd447", 18);
        spawnPopup(nx, ny, "KEY!", "#ffd447");
        if (state.keysCollected >= cfg.keys) {
          spawnBurst(state.exit.x, state.exit.y, "#34f5a1", 26);
          spawnPopup(state.exit.x, state.exit.y, "GATE!", "#34f5a1");
          sfx.unlock();
        } else {
          sfx.key();
        }
      }
    }

    // Check exit
    if (nx === state.exit.x && ny === state.exit.y && state.keysCollected >= cfg.keys) {
      spawnBurst(nx, ny, "#22f3ff", 24);
      updateHUD();
      finishRun(true);
      return true;
    }

    updateHUD();
    return true;
  }

  function queueDir(dirName) {
    if (!state.active || state.paused) return;
    if (state.moveCooldown <= 0) {
      attemptMove(dirName);
    } else {
      state.inputBuffer = dirName;
    }
  }

  const KEY_MAP = {
    ArrowUp: "up", w: "up", W: "up",
    ArrowDown: "down", s: "down", S: "down",
    ArrowLeft: "left", a: "left", A: "left",
    ArrowRight: "right", d: "right", D: "right"
  };

  window.addEventListener("keydown", e => {
    if (e.key === "Escape") {
      if (!modalOrg.classList.contains("hidden")) {
        e.preventDefault();
        modalOrg.classList.add("hidden");
        return;
      }
      if (!modalHow.classList.contains("hidden")) {
        e.preventDefault();
        modalHow.classList.add("hidden");
        return;
      }
      if (state.active) { e.preventDefault(); togglePause(); }
      return;
    }
    if (e.key === "p" || e.key === "P") {
      if (state.active) { e.preventDefault(); togglePause(); }
      return;
    }
    const dir = KEY_MAP[e.key];
    if (dir && state.active) {
      e.preventDefault();
      state.heldDir = dir;
      if (!e.repeat) queueDir(dir);
    }
  });
  window.addEventListener("keyup", e => {
    if (KEY_MAP[e.key] === state.heldDir) state.heldDir = null;
  });

  document.querySelectorAll(".dpad-btn").forEach(btn => {
    const d = btn.dataset.dir;
    btn.addEventListener("pointerdown", e => {
      e.preventDefault();
      state.heldDir = d;
      queueDir(d);
    });
    btn.addEventListener("pointerup", () => { if (state.heldDir === d) state.heldDir = null; });
    btn.addEventListener("pointerleave", () => { if (state.heldDir === d) state.heldDir = null; });
  });

  // ===================== 2.5D RENDERER =====================
  function renderMaze(targetCtx, w, h, grid, player, exit, keys, trail, particles, popups, pings, t, opts = {}) {
    const n = grid.length;
    const tile = Math.floor(Math.min(w, h) / n);
    const ox = Math.floor((w - tile * n) / 2);
    const oy = Math.floor((h - tile * n) / 2);
    const depth = Math.max(4, Math.round(tile * 0.28));

    targetCtx.fillStyle = "#060912";
    targetCtx.fillRect(0, 0, w, h);

    // Subtle floor tiles
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (grid[y][x] === 0) {
          const sx = ox + x * tile;
          const sy = oy + y * tile;
          targetCtx.fillStyle = (x + y) % 2 === 0 ? "#0e172a" : "#111c33";
          targetCtx.fillRect(sx, sy, tile, tile);
          // Corner pixel dot for retro floor texture
          targetCtx.fillStyle = "rgba(34,243,255,0.06)";
          targetCtx.fillRect(sx + 2, sy + 2, 2, 2);
          // Cast shadow from wall above
          if (y > 0 && grid[y - 1][x] === 1) {
            targetCtx.fillStyle = "rgba(0, 0, 0, 0.38)";
            targetCtx.fillRect(sx, sy, tile, Math.ceil(depth * 0.85));
          }
        }
      }
    }

    // Breadcrumb footprints
    for (let i = 0; i < trail.length; i++) {
      const tr = trail[i];
      const alpha = Math.max(0.05, ((i + 1) / trail.length) * 0.32);
      targetCtx.fillStyle = `rgba(34, 243, 255, ${alpha.toFixed(2)})`;
      const cx = ox + tr.x * tile + tile / 2;
      const cy = oy + tr.y * tile + tile / 2;
      targetCtx.fillRect(cx - 2, cy - 2, 4, 4);
    }

    // Exit portal (hidden until all keys are collected!)
    const ex = ox + exit.x * tile;
    const ey = oy + exit.y * tile;
    const allOpen = opts.exitOpen;
    if (allOpen) {
      const cx = ex + tile / 2, cy = ey + tile / 2;
      const pulse = 0.85 + Math.sin(t * 7) * 0.15;
      const grad = targetCtx.createRadialGradient(cx, cy, 2, cx, cy, tile * 0.55 * pulse);
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(0.35, "#34f5a1");
      grad.addColorStop(0.75, "#22f3ff");
      grad.addColorStop(1, "rgba(34,243,255,0)");
      targetCtx.fillStyle = grad;
      targetCtx.fillRect(ex - 2, ey - 2, tile + 4, tile + 4);
      targetCtx.strokeStyle = "#fff";
      targetCtx.lineWidth = 2;
      targetCtx.beginPath();
      targetCtx.arc(cx, cy, tile * 0.28, t * 4, t * 4 + Math.PI * 1.4);
      targetCtx.stroke();
    }

    // Power Boosters (minimal cyan/gold lightning diamond)
    for (const b of (opts.boosters || [])) {
      if (b.collected) continue;
      const bx = ox + b.x * tile + tile / 2;
      const by = oy + b.y * tile + tile / 2 + Math.sin(t * 7) * 2;
      targetCtx.fillStyle = "rgba(56, 189, 248, 0.24)";
      targetCtx.beginPath();
      targetCtx.arc(bx, by, tile * 0.38, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.fillStyle = "#38bdf8";
      targetCtx.beginPath();
      targetCtx.moveTo(bx, by - tile * 0.26);
      targetCtx.lineTo(bx + tile * 0.22, by);
      targetCtx.lineTo(bx, by + tile * 0.26);
      targetCtx.lineTo(bx - tile * 0.22, by);
      targetCtx.closePath();
      targetCtx.fill();
      targetCtx.fillStyle = "#fff";
      targetCtx.fillRect(bx - 2, by - 3, 4, 6);
    }

    // Shield Boosters (emerald protective hex/circle)
    for (const sh of (opts.shields || [])) {
      if (sh.collected) continue;
      const sx2 = ox + sh.x * tile + tile / 2;
      const sy2 = oy + sh.y * tile + tile / 2 + Math.sin(t * 6 + 1) * 1.8;
      targetCtx.fillStyle = "rgba(52, 245, 161, 0.22)";
      targetCtx.beginPath();
      targetCtx.arc(sx2, sy2, tile * 0.36, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.strokeStyle = "#34f5a1";
      targetCtx.lineWidth = 2.5;
      targetCtx.beginPath();
      targetCtx.arc(sx2, sy2, tile * 0.24, 0, Math.PI * 2);
      targetCtx.stroke();
      targetCtx.fillStyle = "#eafff5";
      targetCtx.fillRect(sx2 - 2, sy2 - 4, 4, 8);
      targetCtx.fillRect(sx2 - 4, sy2 - 2, 8, 4);
    }

    // Heal Boosters (pink/gold pixel heart)
    for (const hl of (opts.heals || [])) {
      if (hl.collected) continue;
      const hx = ox + hl.x * tile + tile / 2;
      const hy = oy + hl.y * tile + tile / 2 + Math.sin(t * 6.5 + 2) * 1.8;
      targetCtx.fillStyle = "rgba(255, 107, 157, 0.24)";
      targetCtx.beginPath();
      targetCtx.arc(hx, hy, tile * 0.34, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.fillStyle = "#ff6b9d";
      const s = Math.max(3, Math.round(tile * 0.14));
      targetCtx.fillRect(hx - s * 1.4, hy - s * 0.9, s * 1.2, s * 1.1);
      targetCtx.fillRect(hx + s * 0.2, hy - s * 0.9, s * 1.2, s * 1.1);
      targetCtx.fillRect(hx - s * 1.1, hy, s * 2.2, s * 0.9);
      targetCtx.fillRect(hx - s * 0.5, hy + s * 0.8, s, s * 0.7);
    }

    // Guardians / Enemies (minimal pulsing coral pixel invader, smoothly interpolated)
    for (const en of (opts.enemies || [])) {
      if (!en.active) continue;
      const gx = en.rx !== undefined ? en.rx : en.x;
      const gy = en.ry !== undefined ? en.ry : en.y;
      const ex2 = ox + gx * tile + tile * 0.16;
      const ey2 = oy + gy * tile + tile * 0.16 + Math.sin(t * 6 + en.x) * 1.8;
      const es = tile * 0.68;
      const alertGlow = en.mode === "alert" ? "rgba(255, 190, 60, 0.36)" : "rgba(255, 79, 109, 0.24)";
      targetCtx.fillStyle = alertGlow;
      targetCtx.fillRect(ex2 - 3, ey2 - 3, es + 6, es + 6);
      targetCtx.fillStyle = en.cooldown > 0 ? "#ff99ab" : "#ff4f6d";
      targetCtx.fillRect(ex2, ey2, es, es * 0.8);
      targetCtx.fillStyle = "#060912";
      targetCtx.fillRect(ex2 + es * 0.2, ey2 + es * 0.25, es * 0.18, es * 0.18);
      targetCtx.fillRect(ex2 + es * 0.62, ey2 + es * 0.25, es * 0.18, es * 0.18);
      targetCtx.fillStyle = "#ffd447";
      targetCtx.fillRect(ex2 + es * 0.25, ey2 + es * 0.56, es * 0.5, es * 0.1);
    }

    // Keys
    const keyBob = Math.sin(t * 5) * 0.7;
    for (const k of keys) {
      if (!k.collected) {
        drawPixelKey(targetCtx, ox + k.x * tile + tile * 0.12, oy + k.y * tile + tile * 0.12, tile * 0.76, keyBob);
      }
    }

    // 2.5D Extruded Walls (drawn row by row so depth layers properly)
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (grid[y][x] !== 1) continue;
        const sx = ox + x * tile;
        const sy = oy + y * tile;
        const exposedSouth = y + 1 >= n || grid[y + 1][x] === 0;

        // Top beveled cap
        targetCtx.fillStyle = "#1f345d";
        targetCtx.fillRect(sx, sy - (exposedSouth ? 0 : 0), tile, tile);

        // Inner pixel bevel / circuit highlight
        targetCtx.fillStyle = "#29467a";
        targetCtx.fillRect(sx + 2, sy + 2, tile - 4, tile - (exposedSouth ? depth + 4 : 4));
        targetCtx.fillStyle = "rgba(34, 243, 255, 0.18)";
        targetCtx.fillRect(sx + 2, sy + 2, tile - 4, 2);

        // Front extruded face when south side is open
        if (exposedSouth) {
          targetCtx.fillStyle = "#0e1a33";
          targetCtx.fillRect(sx, sy + tile - depth, tile, depth);
          targetCtx.fillStyle = "#182b52";
          targetCtx.fillRect(sx + 2, sy + tile - depth + 1, tile - 4, Math.max(1, depth - 3));
        }
      }
    }

    // Player sprite (flashes during invulnerability, emerald halo when shielded)
    const bob = Math.sin(t * 8) * 0.45;
    const blinkHide = (opts.invulnTimer || 0) > 0 && Math.floor(t * 16) % 2 === 0;
    if (!blinkHide) {
      drawRunnerSprite(
        targetCtx,
        opts.runnerId || state.runner,
        ox + player.rx * tile + tile * 0.08,
        oy + player.ry * tile + tile * 0.04,
        tile * 0.84,
        bob,
        player.facing || 1
      );
    }
    if (opts.hasShield) {
      targetCtx.strokeStyle = "rgba(52, 245, 161, 0.85)";
      targetCtx.lineWidth = 2.5;
      targetCtx.beginPath();
      targetCtx.arc(ox + (player.rx + 0.5) * tile, oy + (player.ry + 0.5) * tile, tile * 0.48, 0, Math.PI * 2);
      targetCtx.stroke();
    }

    // Fog-of-war in Tough mode (dims keys & exit too until close!)
    if (opts.fog) {
      const px = ox + (player.rx + 0.5) * tile;
      const py = oy + (player.ry + 0.5) * tile;
      const radius = tile * 3.6;
      const fogGrad = targetCtx.createRadialGradient(px, py, radius * 0.35, px, py, radius);
      fogGrad.addColorStop(0, "rgba(6, 9, 18, 0)");
      fogGrad.addColorStop(0.7, "rgba(6, 9, 18, 0.68)");
      fogGrad.addColorStop(1, "rgba(6, 9, 18, 0.94)");
      targetCtx.fillStyle = fogGrad;
      targetCtx.fillRect(0, 0, w, h);
    }

    // Sonar Exit Ping rings (ONLY after all keys are collected so zero telegraphing!)
    if (allOpen) {
      for (const pg of pings) {
        const cx = ox + (exit.x + 0.5) * tile;
        const cy = oy + (exit.y + 0.5) * tile;
        targetCtx.strokeStyle = `rgba(168, 85, 247, ${pg.alpha.toFixed(2)})`;
        targetCtx.lineWidth = 3;
        targetCtx.beginPath();
        targetCtx.arc(cx, cy, pg.r * tile, 0, Math.PI * 2);
        targetCtx.stroke();
      }
    }

    // Particles
    for (const pt of particles) {
      const a = Math.max(0, pt.life / pt.maxLife);
      targetCtx.globalAlpha = a;
      targetCtx.fillStyle = pt.color;
      targetCtx.fillRect(ox + pt.gx * tile - pt.size / 2, oy + pt.gy * tile - pt.size / 2, pt.size, pt.size);
    }
    targetCtx.globalAlpha = 1;

    // Floating popups (+8s!, EXIT OPEN!)
    targetCtx.font = `bold ${Math.max(11, Math.round(tile * 0.38))}px "Press Start 2P", monospace`;
    targetCtx.textAlign = "center";
    for (const pop of popups) {
      targetCtx.globalAlpha = Math.max(0, pop.life);
      targetCtx.fillStyle = "#04070f";
      targetCtx.fillText(pop.text, ox + pop.gx * tile + 1, oy + pop.gy * tile + 1);
      targetCtx.fillStyle = pop.color;
      targetCtx.fillText(pop.text, ox + pop.gx * tile, oy + pop.gy * tile);
    }
    targetCtx.globalAlpha = 1;
  }

  // ===================== HERO PREVIEW =====================
  const heroGrid = [
    [1,1,1,1,1,1,1,1,1,1,1],
    [1,0,0,0,1,0,0,0,0,0,1],
    [1,0,1,0,1,0,1,1,1,0,1],
    [1,0,1,0,0,0,0,0,1,0,1],
    [1,0,1,1,1,1,1,0,1,0,1],
    [1,0,0,0,0,0,1,0,0,0,1],
    [1,1,1,0,1,0,1,1,1,0,1],
    [1,0,0,0,1,0,0,0,0,0,1],
    [1,1,1,1,1,1,1,1,1,1,1]
  ];
  const heroPath = [{x:1,y:1},{x:1,y:2},{x:1,y:3},{x:1,y:4},{x:1,y:5},{x:2,y:5},{x:3,y:5},{x:4,y:5},{x:5,y:5},{x:5,y:4},{x:5,y:3},{x:6,y:3},{x:7,y:3},{x:7,y:4},{x:7,y:5},{x:8,y:5},{x:9,y:5},{x:9,y:6},{x:9,y:7}];

  // ===================== LEADERBOARD =====================
  function loadLB() {
    try { return JSON.parse(localStorage.getItem(LB_KEY) || "[]"); }
    catch { return []; }
  }
  function saveLeaderboardEntry(entry) {
    const list = loadLB();
    list.push(entry);
    list.sort((a, b) => b.score - a.score || a.time - b.time);
    localStorage.setItem(LB_KEY, JSON.stringify(list.slice(0, 30)));
  }
  function renderLeaderboard() {
    const body = $("lb-body");
    const all = loadLB();
    const list = all.filter(e => state.lbFilter === "all" || e.mode === state.lbFilter).slice(0, 10);
    $("btn-reset-lb").disabled = all.length === 0;
    if (!list.length) {
      body.innerHTML = '<tr><td colspan="6" class="lb-empty">NO ESCAPES RECORDED YET — BE THE FIRST!</td></tr>';
      return;
    }
    body.innerHTML = list.map((e, i) => `
      <tr>
        <td>#${i + 1}</td>
        <td><strong>${e.emoji ? e.emoji + " " : ""}${e.player}</strong></td>
        <td>${e.mode.toUpperCase()}</td>
        <td>${e.time.toFixed(1)}s</td>
        <td>${String(e.moves).padStart(3, "0")}</td>
        <td class="accent-gold"><strong>${e.score}</strong></td>
      </tr>
    `).join("");
  }
  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      state.lbFilter = btn.dataset.filter;
      document.querySelectorAll(".tab-btn").forEach(el => el.classList.remove("active"));
      btn.classList.add("active");
      renderLeaderboard();
    });
  });
  $("btn-reset-lb").addEventListener("click", () => {
    localStorage.removeItem(LB_KEY);
    renderLeaderboard();
    showToast("Leaderboard cleared");
  });

  // ===================== ORGANIZER MODAL (PIXEL MODE, PIN: 0000) =====================
  const modalOrg = $("modal-org");
  let orgEmoji = ORG_EMOJIS[0];
  function buildOrgEmojis() {
    const g = $("org-emoji-grid");
    g.innerHTML = "";
    ORG_EMOJIS.forEach(em => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "emoji-btn" + (em === orgEmoji ? " selected" : "");
      b.textContent = em;
      b.addEventListener("click", () => {
        orgEmoji = em;
        g.querySelectorAll(".emoji-btn").forEach(el => el.classList.remove("selected"));
        b.classList.add("selected");
      });
      g.appendChild(b);
    });
  }
  buildOrgEmojis();

  $("btn-org-mode").addEventListener("click", () => {
    $("org-pin-step").classList.remove("hidden");
    $("org-form-step").classList.add("hidden");
    $("org-pin").value = "";
    $("org-pin-err").textContent = "";
    modalOrg.classList.remove("hidden");
  });
  $("btn-close-org").addEventListener("click", () => modalOrg.classList.add("hidden"));
  $("modal-org-bg").addEventListener("click", () => modalOrg.classList.add("hidden"));
  $("btn-org-unlock").addEventListener("click", unlockOrg);
  $("org-pin").addEventListener("keydown", e => { if (e.key === "Enter") unlockOrg(); });
  function unlockOrg() {
    if ($("org-pin").value === "0000") {
      $("org-pin-step").classList.add("hidden");
      $("org-form-step").classList.remove("hidden");
      sfx.unlock();
    } else {
      $("org-pin-err").textContent = "Wrong PIN.";
      $("org-pin-err").classList.add("err");
      sfx.bump();
    }
  }
  $("btn-org-add").addEventListener("click", () => {
    const name = ($("org-name").value.trim() || "VIP_RUNNER").toUpperCase();
    saveLeaderboardEntry({
      player: name,
      emoji: orgEmoji,
      mode: $("org-mode").value,
      time: Number($("org-time").value) || 25.0,
      moves: Math.max(1, parseInt($("org-moves").value, 10) || 40),
      score: Math.max(0, parseInt($("org-score").value, 10) || 1000)
    });
    modalOrg.classList.add("hidden");
    renderLeaderboard();
    showToast(`Added ${orgEmoji} ${name}`);
  });

  // ===================== MAIN LOOP =====================
  let lastTs = performance.now();
  function frame(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;
    const t = ts / 1000;

    // Animated home preview
    if (state.view === "home") {
      const idx = Math.floor(t * 2.2) % heroPath.length;
      const cur = heroPath[idx];
      const nxt = heroPath[(idx + 1) % heroPath.length];
      const f = (t * 2.2) % 1;
      const hp = { rx: cur.x + (nxt.x - cur.x) * f, ry: cur.y + (nxt.y - cur.y) * f, facing: nxt.x >= cur.x ? 1 : -1 };
      renderMaze(
        hctx, heroCanvas.width, heroCanvas.height,
        heroGrid, hp, { x: 9, y: 7 }, [{ x: 5, y: 3, collected: false }],
        heroPath.slice(Math.max(0, idx - 6), idx + 1), [], [], [], t,
        { exitOpen: idx > 11, runnerId: "neon" }
      );
    }

    // Active game update & render
    if (state.view === "play" && state.grid.length) {
      if (state.active && !state.paused) {
        state.timeLeft -= dt;
        state.totalElapsed += dt;
        // Update speed buff/debuff, invuln frames & guardian patrol/chase AI
        if (state.speedBuffTimer > 0) state.speedBuffTimer = Math.max(0, state.speedBuffTimer - dt);
        if (state.speedDebuffTimer > 0) state.speedDebuffTimer = Math.max(0, state.speedDebuffTimer - dt);
        if (state.invulnTimer > 0) state.invulnTimer = Math.max(0, state.invulnTimer - dt);
        if (state.wallDmgCooldown > 0) state.wallDmgCooldown = Math.max(0, state.wallDmgCooldown - dt);
        const intense = state.timeLeft <= 20.0;
        const allDirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
        for (const en of state.enemies) {
          if (en.cooldown > 0) en.cooldown = Math.max(0, en.cooldown - dt);
          en.rx += (en.x - en.rx) * Math.min(1, dt * 14);
          en.ry += (en.y - en.ry) * Math.min(1, dt * 14);
          en.moveTimer -= dt;
          if (en.moveTimer <= 0 && en.active) {
            let pick = null;
            if (en.role === "chaser") {
              en.mode = "alert";
              pick = bfsNextStep(state.grid, en.x, en.y, state.player.x, state.player.y);
            } else {
              en.mode = "patrol";
            }
            if (!pick) {
              const options = allDirs.filter(([dx, dy]) => {
                const nx = en.x + dx, ny = en.y + dy;
                return ny > 0 && ny < state.size - 1 && nx > 0 && nx < state.size - 1 && state.grid[ny][nx] === 0;
              });
              if (options.length) {
                pick = options.find(([dx, dy]) => dx === en.dir[0] && dy === en.dir[1]);
                if (!pick) {
                  const noRev = options.filter(([dx, dy]) => !(dx === -en.dir[0] && dy === -en.dir[1]));
                  const pool = noRev.length ? noRev : options;
                  pick = pool[Math.floor(Math.random() * pool.length)];
                }
              }
            }
            if (pick) {
              en.dir = pick;
              en.x += pick[0];
              en.y += pick[1];
            }
            en.moveTimer = en.interval * (intense ? 0.92 : 1);

            // Check collision when guardian steps onto player
            if (en.cooldown <= 0 && en.x === state.player.x && en.y === state.player.y) {
              applyGuardianHit(en);
            }
          }
        }
        // Background music loop (intensifies at last 20s, heartbeat at last 10s!)
        const critical = state.timeLeft <= 10.0;
        state.musicTimer -= dt;
        if (state.musicTimer <= 0) {
          sfx.musicBeat(state.musicStep++, intense, critical);
          state.musicTimer = critical ? 0.18 : intense ? 0.2 : 0.42;
        }
        if (state.timeLeft <= 10 && Math.floor(state.timeLeft) < state.lastSecondInt) {
          state.lastSecondInt = Math.floor(state.timeLeft);
          if (state.timeLeft > 0) sfx.tick();
        }
        if (state.timeLeft <= 0) {
          state.timeLeft = 0;
          updateHUD();
          finishRun(false);
        }

        // Smooth visual interpolation of player (faster when boosted, heavier when slowed)
        const lerpRate = state.speedBuffTimer > 0 ? 28 : state.speedDebuffTimer > 0 ? 12 : 18;
        const lerp = Math.min(1, dt * lerpRate);
        state.player.rx += (state.player.x - state.player.rx) * lerp;
        state.player.ry += (state.player.y - state.player.ry) * lerp;

        // Cooldown & buffered / held movement
        if (state.moveCooldown > 0) {
          state.moveCooldown -= dt;
        } else if (state.inputBuffer) {
          const next = state.inputBuffer;
          state.inputBuffer = null;
          attemptMove(next);
        } else if (state.heldDir) {
          attemptMove(state.heldDir);
        }

        // Tough mode sonar exit ping (only after all keys are collected!)
        if (DIFFICULTIES[state.diff].ping && state.keysCollected >= DIFFICULTIES[state.diff].keys) {
          state.pingTimer -= dt;
          if (state.pingTimer <= 0) {
            state.pings.push({ r: 0.4, alpha: 0.9 });
            state.pingTimer = 3.2;
            sfx.ping();
          }
        }
        for (let i = state.pings.length - 1; i >= 0; i--) {
          state.pings[i].r += dt * 4.5;
          state.pings[i].alpha -= dt * 0.42;
          if (state.pings[i].alpha <= 0) state.pings.splice(i, 1);
        }

        // Particles & popups
        for (let i = state.particles.length - 1; i >= 0; i--) {
          const p = state.particles[i];
          p.gx += p.vx * dt;
          p.gy += p.vy * dt;
          p.life -= dt;
          if (p.life <= 0) state.particles.splice(i, 1);
        }
        for (let i = state.popups.length - 1; i >= 0; i--) {
          const pop = state.popups[i];
          pop.gy -= dt * 1.1;
          pop.life -= dt * 0.9;
          if (pop.life <= 0) state.popups.splice(i, 1);
        }
        if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
        updateHUD();
      }

      const cfg = DIFFICULTIES[state.diff];
      ctx.save();
      if (state.shake > 0) {
        const mag = state.shake * 28;
        ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
      }
      renderMaze(
        ctx, canvas.width, canvas.height,
        state.grid, state.player, state.exit, state.keys,
        state.trail, state.particles, state.popups, state.pings, t,
        {
          exitOpen: state.keysCollected >= cfg.keys,
          fog: cfg.fog,
          runnerId: state.runner,
          boosters: state.boosters,
          shields: state.shields,
          heals: state.heals,
          hasShield: state.hasShield,
          invulnTimer: state.invulnTimer,
          enemies: state.enemies
        }
      );
      ctx.restore();
    }

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Initial route
  syncAudioUI();
  const initialHash = (location.hash || "#home").slice(1);
  setView(["home", "setup", "leaderboard"].includes(initialHash) ? initialHash : "home", false);
})();
